import { Injectable } from '@angular/core';
import {
  collection,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { auth, db, stripUndefined } from '../firebase/firebase';
import { OperationType, handleFirestoreError } from '../firebase/firestore-errors';
import {
  COLLECTIONS,
  auditLogDocRef,
  borrowRecordDocRef,
  mapBorrowRecord,
  readCountersInTx,
  writeCountersInTx,
} from '../firebase/firestore-mappers';
import { BorrowRecord } from '../models';

export interface CreateBorrowPayload {
  loanId: number;
  numberLoan: string;
  cif: string;
  namaCustomer?: string;
  slotKode?: string;
  borrowerName: string;
  borrowerUnit: string;
  purpose: string;
  dueDate: string; // ISO date string
  createdByName?: string;
}

export interface ReturnBorrowPayload {
  borrowId: number;
  returnNote?: string;
}

function currentActor() {
  const user = auth.currentUser;
  if (!user || !user.uid || !user.email) {
    throw new Error('Sesi pengguna tidak valid. Silakan login kembali.');
  }
  const email = user.email.trim().toLowerCase();
  return {
    uid: user.uid,
    email,
    name: (user.displayName?.trim() || email).slice(0, 120),
  };
}

export function isBorrowOverdue(record: BorrowRecord): boolean {
  if (record.status !== 'DIPINJAM') return false;
  const due = new Date(record.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const endOfDue = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 23, 59, 59, 999);
  return Date.now() > endOfDue.getTime();
}

@Injectable({ providedIn: 'root' })
export class BorrowService {
  async getAll(): Promise<BorrowRecord[]> {
    try {
      const q = query(collection(db, COLLECTIONS.borrowRecords), limit(500));
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => mapBorrowRecord(d.data() as Record<string, unknown>));
      return items.sort(
        (a, b) => new Date(b.borrowedAt).getTime() - new Date(a.borrowedAt).getTime(),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.borrowRecords);
    }
  }

  async getActive(): Promise<BorrowRecord[]> {
    try {
      const q = query(
        collection(db, COLLECTIONS.borrowRecords),
        where('status', '==', 'DIPINJAM'),
        limit(500),
      );
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => mapBorrowRecord(d.data() as Record<string, unknown>));
      return items.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.borrowRecords);
    }
  }

  async getByLoan(loanId: number): Promise<BorrowRecord[]> {
    try {
      const q = query(
        collection(db, COLLECTIONS.borrowRecords),
        where('loanId', '==', loanId),
        limit(100),
      );
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => mapBorrowRecord(d.data() as Record<string, unknown>));
      return items.sort(
        (a, b) => new Date(b.borrowedAt).getTime() - new Date(a.borrowedAt).getTime(),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.borrowRecords);
    }
  }

  async borrowLoan(payload: CreateBorrowPayload): Promise<BorrowRecord> {
    const borrowerName = payload.borrowerName.trim().slice(0, 160);
    const borrowerUnit = payload.borrowerUnit.trim().slice(0, 120);
    const purpose = payload.purpose.trim().slice(0, 500);
    const dueDate = payload.dueDate.trim().slice(0, 40);

    if (!borrowerName) throw new Error('Nama peminjam wajib diisi.');
    if (!borrowerUnit) throw new Error('Unit / bagian peminjam wajib diisi.');
    if (!purpose) throw new Error('Keperluan peminjaman wajib diisi.');
    if (!dueDate || Number.isNaN(new Date(dueDate).getTime())) {
      throw new Error('Tanggal jatuh tempo pengembalian tidak valid.');
    }

    const existing = await this.getByLoan(payload.loanId);
    if (existing.some((r) => r.status === 'DIPINJAM')) {
      throw new Error('Berkas ini sedang dalam status dipinjam.');
    }

    const actor = currentActor();
    const actorName = (payload.createdByName?.trim() || actor.name).slice(0, 120);

    try {
      return await runTransaction(db, async (tx) => {
        const counters = await readCountersInTx(tx);
        const borrowId = counters.nextBorrowId;
        const auditLogId = counters.nextAuditLogId;

        writeCountersInTx(tx, {
          ...counters,
          nextBorrowId: borrowId + 1,
          nextAuditLogId: auditLogId + 1,
        });

        const docData = stripUndefined({
          id: borrowId,
          loanId: payload.loanId,
          numberLoan: payload.numberLoan.trim().slice(0, 80),
          cif: payload.cif.trim().slice(0, 80),
          namaCustomer: payload.namaCustomer?.trim().slice(0, 160) || undefined,
          slotKode: payload.slotKode?.trim().slice(0, 80) || undefined,
          borrowerName,
          borrowerUnit,
          purpose,
          borrowedAt: serverTimestamp(),
          dueDate,
          status: 'DIPINJAM' as const,
          createdByUid: actor.uid,
          createdByEmail: actor.email,
          createdByName: actorName,
        });

        tx.set(borrowRecordDocRef(borrowId), docData);

        const dueText = new Intl.DateTimeFormat('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(new Date(dueDate));

        tx.set(
          auditLogDocRef(auditLogId),
          stripUndefined({
            id: auditLogId,
            action: 'PINJAM',
            loanId: payload.loanId,
            numberLoan: payload.numberLoan.trim().slice(0, 80),
            cif: payload.cif.trim().slice(0, 80),
            summary: `Berkas dipinjam oleh ${borrowerName} (${borrowerUnit}), jatuh tempo ${dueText}.`.slice(
              0,
              400,
            ),
            reason: purpose,
            actorUid: actor.uid,
            actorEmail: actor.email,
            actorName,
            createdAt: serverTimestamp(),
          }),
        );

        return {
          id: borrowId,
          loanId: payload.loanId,
          numberLoan: payload.numberLoan,
          cif: payload.cif,
          namaCustomer: payload.namaCustomer,
          slotKode: payload.slotKode,
          borrowerName,
          borrowerUnit,
          purpose,
          borrowedAt: new Date(),
          dueDate,
          status: 'DIPINJAM',
          createdByUid: actor.uid,
          createdByEmail: actor.email,
          createdByName: actorName,
        };
      });
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('wajib diisi') ||
          err.message.includes('tidak valid') ||
          err.message.includes('dipinjam'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.CREATE, COLLECTIONS.borrowRecords);
    }
  }

  async returnLoan(payload: ReturnBorrowPayload): Promise<void> {
    const actor = currentActor();
    const returnNote = payload.returnNote?.trim().slice(0, 500) || undefined;

    try {
      await runTransaction(db, async (tx) => {
        const ref = borrowRecordDocRef(payload.borrowId);
        const [counters, snap] = await Promise.all([readCountersInTx(tx), tx.get(ref)]);
        if (!snap.exists()) {
          throw new Error('Data peminjaman berkas tidak ditemukan.');
        }
        const record = mapBorrowRecord(snap.data() as Record<string, unknown>);
        if (record.status !== 'DIPINJAM') {
          throw new Error('Berkas ini sudah tercatat dikembalikan.');
        }

        const auditLogId = counters.nextAuditLogId;
        writeCountersInTx(tx, {
          ...counters,
          nextAuditLogId: auditLogId + 1,
        });

        tx.update(
          ref,
          stripUndefined({
            status: 'DIKEMBALIKAN',
            returnedAt: serverTimestamp(),
            returnedByEmail: actor.email,
            returnNote,
          }),
        );

        tx.set(
          auditLogDocRef(auditLogId),
          stripUndefined({
            id: auditLogId,
            action: 'KEMBALI',
            loanId: record.loanId,
            numberLoan: record.numberLoan,
            cif: record.cif,
            summary: `Berkas dikembalikan dari ${record.borrowerName} (${record.borrowerUnit})${record.slotKode ? ` ke slot ${record.slotKode}` : ''}.`.slice(
              0,
              400,
            ),
            reason: returnNote,
            actorUid: actor.uid,
            actorEmail: actor.email,
            actorName: actor.name,
            createdAt: serverTimestamp(),
          }),
        );
      });
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('tidak ditemukan') || err.message.includes('dikembalikan'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.borrowRecords}/${payload.borrowId}`);
    }
  }
}
