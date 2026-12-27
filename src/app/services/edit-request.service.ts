import { Injectable, inject, signal } from '@angular/core';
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
  editRequestDocRef,
  mapEditRequest,
  readCountersInTx,
  writeCountersInTx,
} from '../firebase/firestore-mappers';
import {
  EditChangeItem,
  EditJaminanSnapshot,
  EditLoanSnapshot,
  EditRequest,
  EditRequestType,
} from '../models';
import { AuthService } from './auth.service';

export interface SubmitEditForApprovalInput {
  loanId: number;
  requestedBy: string;
  requestedByName: string;
  before: EditLoanSnapshot;
  after: EditLoanSnapshot;
  reason?: string;
}

export interface SubmitActionForApprovalInput {
  requestType: Extract<EditRequestType, 'LUNAS' | 'HAPUS'>;
  loanId: number;
  cif: string;
  numberLoan: string;
  namaCustomer?: string;
  slotKode?: string;
  requestedByName: string;
  reason: string;
}

function formatRupiah(amount: number): string {
  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `Rp${amount}`;
  }
}

function formatDateId(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatJaminan(j: EditJaminanSnapshot): string {
  return `${j.jenis} · ${j.nama} · No. ${j.nomor} · ${formatDateId(j.tanggalSk)} · ${j.jenisBerkas}`;
}

export function computeLoanDiff(
  before: EditLoanSnapshot,
  after: EditLoanSnapshot,
): EditChangeItem[] {
  const changes: EditChangeItem[] = [];
  const pushIfChanged = (label: string, b: string, a: string) => {
    if (b !== a) {
      changes.push({ label, before: b || '-', after: a || '-' });
    }
  };

  pushIfChanged('CIF', before.cif.trim(), after.cif.trim());
  pushIfChanged('Nama Customer', before.namaCustomer.trim(), after.namaCustomer.trim());
  pushIfChanged('Nomor Pinjaman', before.numberLoan.trim(), after.numberLoan.trim());
  pushIfChanged('Nama Kreditur', before.namaKreditur.trim(), after.namaKreditur.trim());
  pushIfChanged(
    'Tanggal Perjanjian',
    formatDateId(before.tanggalPerjanjianKredit),
    formatDateId(after.tanggalPerjanjianKredit),
  );
  pushIfChanged(
    'Nomor Perjanjian',
    before.nomorPerjanjianKredit.trim(),
    after.nomorPerjanjianKredit.trim(),
  );
  pushIfChanged('Plafon', formatRupiah(before.plafon), formatRupiah(after.plafon));
  pushIfChanged('Lokasi Penyimpanan', before.slotKode ?? '-', after.slotKode ?? '-');

  const maxJaminan = Math.max(before.jaminan.length, after.jaminan.length);
  for (let i = 0; i < maxJaminan; i++) {
    const bj = before.jaminan[i];
    const aj = after.jaminan[i];
    const bText = bj ? formatJaminan(bj) : '(tidak ada)';
    const aText = aj ? formatJaminan(aj) : '(dihapus)';
    if (bText !== aText) {
      changes.push({
        label: `Dokumen Jaminan #${i + 1}`,
        before: bText,
        after: aText,
      });
    }
  }

  return changes;
}

@Injectable({ providedIn: 'root' })
export class EditRequestService {
  private readonly authSvc = inject(AuthService);
  readonly pendingCount = signal(0);

  async refreshPendingCount(): Promise<number> {
    if (!this.authSvc.isAdmin()) {
      this.pendingCount.set(0);
      return 0;
    }
    try {
      const q = query(
        collection(db, COLLECTIONS.editRequests),
        where('status', '==', 'PENDING'),
        limit(200),
      );
      const snap = await getDocs(q);
      this.pendingCount.set(snap.size);
      return snap.size;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.editRequests);
    }
  }

  async getAll(): Promise<EditRequest[]> {
    try {
      const uid = auth.currentUser?.uid;
      if (!uid) return [];
      const q = this.authSvc.isAdmin()
        ? query(collection(db, COLLECTIONS.editRequests), limit(500))
        : query(
            collection(db, COLLECTIONS.editRequests),
            where('requestedByUid', '==', uid),
            limit(200),
          );
      const snap = await getDocs(q);
      const all = snap.docs.map((d) => mapEditRequest(d.data() as Record<string, unknown>));
      return all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.editRequests);
    }
  }

  async getByUser(username: string): Promise<EditRequest[]> {
    const clean = username.trim().toLowerCase();
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    try {
      const q = this.authSvc.isAdmin()
        ? query(
            collection(db, COLLECTIONS.editRequests),
            where('requestedBy', '==', clean),
            limit(200),
          )
        : query(
            collection(db, COLLECTIONS.editRequests),
            where('requestedByUid', '==', uid),
            limit(200),
          );
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => mapEditRequest(d.data() as Record<string, unknown>))
        .filter((r) => r.requestedBy === clean || (!this.authSvc.isAdmin() && r.requestedByUid === uid));
      return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.editRequests);
    }
  }

  async getByLoan(loanId: number): Promise<EditRequest[]> {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    try {
      const q = this.authSvc.isAdmin()
        ? query(
            collection(db, COLLECTIONS.editRequests),
            where('loanId', '==', loanId),
            limit(100),
          )
        : query(
            collection(db, COLLECTIONS.editRequests),
            where('requestedByUid', '==', uid),
            where('loanId', '==', loanId),
            limit(100),
          );
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => mapEditRequest(d.data() as Record<string, unknown>));
      return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.editRequests);
    }
  }

  async getPendingForLoan(loanId: number): Promise<EditRequest | null> {
    const list = await this.getByLoan(loanId);
    return list.find((r) => r.status === 'PENDING') ?? null;
  }

  async getLatestForLoanAndUser(
    loanId: number,
    username: string,
  ): Promise<EditRequest | null> {
    const clean = username.trim().toLowerCase();
    const uid = auth.currentUser?.uid;
    const items = (await this.getByLoan(loanId)).filter(
      (r) => r.requestedBy === clean || (uid && r.requestedByUid === uid),
    );
    if (items.length === 0) return null;
    const pending = items.find((r) => r.status === 'PENDING');
    if (pending) return pending;
    return items[0];
  }

  async submitEditForApproval(input: SubmitEditForApprovalInput): Promise<EditRequest> {
    const uid = auth.currentUser?.uid;
    const email = auth.currentUser?.email?.trim().toLowerCase();
    if (!uid || !email) {
      throw new Error('Pengguna pengaju tidak valid.');
    }

    const changes = computeLoanDiff(input.before, input.after).slice(0, 50);
    if (changes.length === 0) {
      throw new Error('Tidak ada perubahan data yang terdeteksi.');
    }

    const existingForLoan = await this.getByLoan(input.loanId);
    if (existingForLoan.some((r) => r.status === 'PENDING')) {
      throw new Error(
        'Berkas ini masih memiliki perubahan yang menunggu persetujuan Admin.',
      );
    }

    const reason = (
      input.reason?.trim() ||
      input.after.reason?.trim() ||
      `Mengubah ${changes.map((c) => c.label).join(', ')}`
    ).slice(0, 500);

    let created: EditRequest;
    try {
      created = await runTransaction(db, async (tx) => {
        const counters = await readCountersInTx(tx);
        const id = counters.nextEditRequestId;
        writeCountersInTx(tx, { ...counters, nextEditRequestId: id + 1 });

        const record = stripUndefined({
          id,
          requestType: 'EDIT' as const,
          loanId: input.loanId,
          cif: input.before.cif.slice(0, 80),
          numberLoan: input.before.numberLoan.slice(0, 80),
          namaCustomer: input.before.namaCustomer?.slice(0, 160),
          requestedByUid: uid,
          requestedBy: email,
          requestedByName: (input.requestedByName.trim() || email).slice(0, 120),
          reason,
          status: 'PENDING' as const,
          beforeSnapshot: stripUndefined(input.before as unknown as Record<string, unknown>),
          afterPayload: stripUndefined(input.after as unknown as Record<string, unknown>),
          changes,
          createdAt: serverTimestamp(),
        });

        tx.set(editRequestDocRef(id), record);

        return {
          id,
          requestType: 'EDIT',
          loanId: input.loanId,
          cif: input.before.cif,
          numberLoan: input.before.numberLoan,
          namaCustomer: input.before.namaCustomer,
          requestedByUid: uid,
          requestedBy: email,
          requestedByName: (input.requestedByName.trim() || email).slice(0, 120),
          reason,
          status: 'PENDING',
          beforeSnapshot: input.before,
          afterPayload: input.after,
          changes,
          createdAt: new Date(),
        };
      });
    } catch (err) {
      if (err instanceof Error && err.message.includes('menunggu persetujuan')) throw err;
      handleFirestoreError(err, OperationType.CREATE, COLLECTIONS.editRequests);
    }

    if (this.authSvc.isAdmin()) {
      await this.refreshPendingCount().catch(() => 0);
    }
    return created;
  }

  async submitActionForApproval(input: SubmitActionForApprovalInput): Promise<EditRequest> {
    const uid = auth.currentUser?.uid;
    const email = auth.currentUser?.email?.trim().toLowerCase();
    if (!uid || !email) {
      throw new Error('Pengguna pengaju tidak valid.');
    }

    const cleanReason = input.reason.trim().slice(0, 500);
    if (!cleanReason) {
      throw new Error('Alasan pengajuan wajib diisi.');
    }

    const existingForLoan = await this.getByLoan(input.loanId);
    if (existingForLoan.some((r) => r.status === 'PENDING')) {
      throw new Error('Berkas ini masih memiliki pengajuan yang menunggu persetujuan Admin.');
    }

    const summaryItem: EditChangeItem =
      input.requestType === 'LUNAS'
        ? {
            label: 'Status Pinjaman',
            before: input.slotKode ? `AKTIF (${input.slotKode})` : 'AKTIF',
            after: input.slotKode ? `LUNAS (slot ${input.slotKode} dikosongkan)` : 'LUNAS',
          }
        : {
            label: 'Tindakan Berkas',
            before: input.slotKode ? `Tersimpan di ${input.slotKode}` : 'Tersimpan di arsip',
            after: 'Hapus berkas dari arsip',
          };

    try {
      const created = await runTransaction(db, async (tx) => {
        const counters = await readCountersInTx(tx);
        const id = counters.nextEditRequestId;
        writeCountersInTx(tx, { ...counters, nextEditRequestId: id + 1 });

        const record = stripUndefined({
          id,
          requestType: input.requestType,
          loanId: input.loanId,
          cif: input.cif.trim().slice(0, 80),
          numberLoan: input.numberLoan.trim().slice(0, 80),
          namaCustomer: input.namaCustomer?.trim().slice(0, 160),
          requestedByUid: uid,
          requestedBy: email,
          requestedByName: (input.requestedByName.trim() || email).slice(0, 120),
          reason: cleanReason,
          status: 'PENDING' as const,
          changes: [summaryItem],
          createdAt: serverTimestamp(),
        });

        tx.set(editRequestDocRef(id), record);

        return {
          id,
          requestType: input.requestType,
          loanId: input.loanId,
          cif: input.cif,
          numberLoan: input.numberLoan,
          namaCustomer: input.namaCustomer,
          requestedByUid: uid,
          requestedBy: email,
          requestedByName: (input.requestedByName.trim() || email).slice(0, 120),
          reason: cleanReason,
          status: 'PENDING' as const,
          changes: [summaryItem],
          createdAt: new Date(),
        };
      });

      if (this.authSvc.isAdmin()) {
        await this.refreshPendingCount().catch(() => 0);
      }
      return created;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('wajib diisi') || err.message.includes('menunggu persetujuan'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.CREATE, COLLECTIONS.editRequests);
    }
  }

  async markApproved(id: number, adminUsername: string, adminNote?: string): Promise<void> {
    try {
      await runTransaction(db, async (tx) => {
        const ref = editRequestDocRef(id);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Permintaan tidak ditemukan.');
        const req = mapEditRequest(snap.data() as Record<string, unknown>);
        if (req.status !== 'PENDING') {
          throw new Error('Hanya permintaan berstatus Menunggu yang dapat disetujui.');
        }
        tx.update(
          ref,
          stripUndefined({
            status: 'APPROVED',
            reviewedBy: adminUsername.trim().toLowerCase().slice(0, 200),
            reviewedAt: serverTimestamp(),
            adminNote: adminNote?.trim().slice(0, 500) || undefined,
          }),
        );
      });
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('tidak ditemukan') || err.message.includes('Menunggu'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.editRequests}/${id}`);
    }
    await this.refreshPendingCount().catch(() => 0);
  }

  async rejectRequest(id: number, adminUsername: string, adminNote: string): Promise<void> {
    const cleanNote = adminNote.trim().slice(0, 500);
    if (!cleanNote) {
      throw new Error('Catatan perbaikan wajib diisi saat menolak perubahan.');
    }

    try {
      await runTransaction(db, async (tx) => {
        const ref = editRequestDocRef(id);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Permintaan tidak ditemukan.');
        const req = mapEditRequest(snap.data() as Record<string, unknown>);
        if (req.status !== 'PENDING') {
          throw new Error('Hanya permintaan berstatus Menunggu yang dapat ditolak.');
        }
        tx.update(ref, {
          status: 'REJECTED',
          reviewedBy: adminUsername.trim().toLowerCase().slice(0, 200),
          reviewedAt: serverTimestamp(),
          adminNote: cleanNote,
        });
      });
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('tidak ditemukan') || err.message.includes('Menunggu'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.editRequests}/${id}`);
    }
    await this.refreshPendingCount().catch(() => 0);
  }
}
