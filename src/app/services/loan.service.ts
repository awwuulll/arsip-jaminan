import { Injectable } from '@angular/core';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { auth, db, docKey, stripUndefined } from '../firebase/firebase';
import { OperationType, handleFirestoreError } from '../firebase/firestore-errors';
import {
  COLLECTIONS,
  auditLogDocRef,
  jaminanDocRef,
  loanDocRef,
  mapCif,
  mapJaminan,
  mapLoan,
  mapSlot,
  readCountersInTx,
  writeCountersInTx,
} from '../firebase/firestore-mappers';
import { Cif, Jaminan, Loan, Slot } from '../models';

export interface LoanDetail {
  loan: Loan;
  jaminan: Jaminan[];
  slot?: Slot;
  cif?: Cif;
}

export interface CreateLoanPayload {
  cif: string;
  namaCustomer?: string;
  numberLoan: string;
  namaKreditur: string;
  tanggalPerjanjianKredit: string;
  nomorPerjanjianKredit: string;
  plafon: number;
  slotKode: string;
  jaminan: Omit<Jaminan, 'id' | 'loanId'>[];
  reason?: string;
}

export interface UpdateLoanPayload extends Omit<CreateLoanPayload, 'slotKode'> {
  slotKode?: string;
}

function requireText(value: string, message: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(message);
  return trimmed;
}

function requireValidIsoDate(value: string, message: string): string {
  const trimmed = value.trim();
  if (!trimmed || Number.isNaN(new Date(trimmed).getTime())) {
    throw new Error(message);
  }
  return trimmed;
}

function normalizeJaminan(
  jaminan: Omit<Jaminan, 'id' | 'loanId'>[],
): Omit<Jaminan, 'id' | 'loanId'>[] {
  if (!Array.isArray(jaminan) || jaminan.length === 0) {
    throw new Error('Minimal satu jaminan wajib diisi');
  }
  return jaminan.map((j, index) => ({
    jenis: j.jenis,
    nama: requireText(j.nama, `Nama jaminan #${index + 1} wajib diisi`).slice(0, 160),
    nomor: requireText(j.nomor, `Nomor jaminan #${index + 1} wajib diisi`).slice(0, 120),
    tanggalSk: requireValidIsoDate(
      j.tanggalSk,
      `Tanggal SK jaminan #${index + 1} tidak valid`,
    ).slice(0, 40),
    jenisBerkas: j.jenisBerkas,
  }));
}

function currentActor(): { actorUid: string; actorEmail: string; actorName: string } {
  const user = auth.currentUser;
  if (!user || !user.uid || !user.email) {
    throw new Error('Sesi pengguna tidak valid. Silakan login kembali.');
  }
  const actorEmail = user.email.trim().toLowerCase();
  return {
    actorUid: user.uid,
    actorEmail,
    actorName: (user.displayName?.trim() || actorEmail).slice(0, 120),
  };
}

function isBusinessError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message;
  return (
    msg.includes('wajib diisi') ||
    msg.includes('tidak valid') ||
    msg.includes('tidak ditemukan') ||
    msg.includes('sudah terpakai') ||
    msg.includes('sudah penuh') ||
    msg.includes('sudah ada') ||
    msg.includes('sudah berstatus LUNAS') ||
    msg.includes('Sesi pengguna')
  );
}

@Injectable({ providedIn: 'root' })
export class LoanService {
  async getAll(): Promise<Loan[]> {
    try {
      const q = query(collection(db, COLLECTIONS.loans), limit(2000));
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapLoan(d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.loans);
    }
  }

  async getAllJaminan(): Promise<Jaminan[]> {
    try {
      const q = query(collection(db, COLLECTIONS.jaminan), limit(5000));
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapJaminan(d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.jaminan);
    }
  }

  async getDetail(id: number): Promise<LoanDetail> {
    try {
      const loanSnap = await getDoc(loanDocRef(id));
      if (!loanSnap.exists()) throw new Error('Loan tidak ditemukan');
      const loan = mapLoan(loanSnap.data() as Record<string, unknown>);

      const [jaminanSnap, slotSnap, cifSnap] = await Promise.all([
        getDocs(query(collection(db, COLLECTIONS.jaminan), where('loanId', '==', id), limit(200))),
        loan.slotKode ? getDoc(doc(db, COLLECTIONS.slots, docKey(loan.slotKode))) : Promise.resolve(null),
        getDoc(doc(db, COLLECTIONS.cif, docKey(loan.cif))),
      ]);

      return {
        loan,
        jaminan: jaminanSnap.docs.map((d) => mapJaminan(d.data() as Record<string, unknown>)),
        slot: slotSnap && slotSnap.exists() ? mapSlot(slotSnap.data() as Record<string, unknown>) : undefined,
        cif: cifSnap.exists() ? mapCif(cifSnap.data() as Record<string, unknown>) : undefined,
      };
    } catch (err) {
      if (isBusinessError(err)) throw err;
      handleFirestoreError(err, OperationType.GET, `${COLLECTIONS.loans}/${id}`);
    }
  }

  async createLoan(p: CreateLoanPayload): Promise<number> {
    const cif = requireText(p.cif, 'CIF wajib diisi').slice(0, 80);
    const numberLoan = requireText(p.numberLoan, 'Nomor pinjaman wajib diisi').slice(0, 80);
    const namaKreditur = requireText(p.namaKreditur, 'Nama kreditur wajib diisi').slice(0, 160);
    const nomorPerjanjianKredit = requireText(
      p.nomorPerjanjianKredit,
      'Nomor perjanjian kredit wajib diisi',
    ).slice(0, 120);
    const tanggalPerjanjianKredit = requireValidIsoDate(
      p.tanggalPerjanjianKredit,
      'Tanggal perjanjian kredit tidak valid',
    ).slice(0, 40);
    const slotKode = requireText(p.slotKode, 'Slot penyimpanan wajib diisi').slice(0, 80);
    if (typeof p.plafon !== 'number' || !Number.isFinite(p.plafon) || p.plafon <= 0) {
      throw new Error('Plafon harus lebih dari 0');
    }

    const jaminanList = normalizeJaminan(p.jaminan);
    const reason = p.reason?.trim().slice(0, 500) || undefined;
    const { actorUid, actorEmail, actorName } = currentActor();

    const slotRef = doc(db, COLLECTIONS.slots, docKey(slotKode));
    const cifRef = doc(db, COLLECTIONS.cif, docKey(cif));
    const numberLockRef = doc(db, COLLECTIONS.loanNumbers, docKey(numberLoan));

    try {
      return await runTransaction(db, async (tx) => {
        // 1. Seluruh pembacaan dilakukan sebelum penulisan
        const [counters, slotSnap, cifSnap, lockSnap] = await Promise.all([
          readCountersInTx(tx),
          tx.get(slotRef),
          tx.get(cifRef),
          tx.get(numberLockRef),
        ]);

        if (!slotSnap.exists()) throw new Error('Slot tidak ditemukan');
        const slot = mapSlot(slotSnap.data() as Record<string, unknown>);
        if (slot.status === 'TERISI') throw new Error(`Slot ${slotKode} sudah terpakai`);
        if (lockSnap.exists()) throw new Error(`Nomor pinjaman ${numberLoan} sudah ada`);

        const loanId = counters.nextLoanId;
        const firstJaminanId = counters.nextJaminanId;
        const auditLogId = counters.nextAuditLogId;

        // 2. Penulisan atomik
        writeCountersInTx(tx, {
          ...counters,
          nextLoanId: loanId + 1,
          nextJaminanId: firstJaminanId + jaminanList.length,
          nextAuditLogId: auditLogId + 1,
        });

        if (!cifSnap.exists()) {
          tx.set(cifRef, {
            cif,
            nama: (p.namaCustomer?.trim() || cif).slice(0, 160),
            createdAt: serverTimestamp(),
          });
        }

        tx.set(loanDocRef(loanId), {
          id: loanId,
          cif,
          numberLoan,
          namaKreditur,
          tanggalPerjanjianKredit,
          nomorPerjanjianKredit,
          plafon: p.plafon,
          status: 'AKTIF',
          slotKode,
          createdAt: serverTimestamp(),
        });

        tx.set(numberLockRef, {
          numberLoan,
          loanId,
          updatedAt: serverTimestamp(),
        });

        jaminanList.forEach((j, idx) => {
          const jId = firstJaminanId + idx;
          tx.set(jaminanDocRef(jId), {
            ...j,
            id: jId,
            loanId,
          });
        });

        tx.update(slotRef, {
          status: 'TERISI',
          loanId,
          cif,
          occupiedAt: serverTimestamp(),
        });

        tx.set(
          auditLogDocRef(auditLogId),
          stripUndefined({
            id: auditLogId,
            action: 'INPUT',
            loanId,
            numberLoan,
            cif,
            summary: `Berkas masuk ke posisi ${slotKode} (${jaminanList.length} jaminan).`.slice(
              0,
              400,
            ),
            reason,
            actorUid,
            actorEmail,
            actorName,
            createdAt: serverTimestamp(),
          }),
        );

        return loanId;
      });
    } catch (err) {
      if (isBusinessError(err)) throw err;
      handleFirestoreError(err, OperationType.WRITE, COLLECTIONS.loans);
    }
  }

  async updateLoan(loanId: number, p: UpdateLoanPayload): Promise<void> {
    const cif = requireText(p.cif, 'CIF wajib diisi').slice(0, 80);
    const numberLoan = requireText(p.numberLoan, 'Nomor pinjaman wajib diisi').slice(0, 80);
    const namaKreditur = requireText(p.namaKreditur, 'Nama kreditur wajib diisi').slice(0, 160);
    const nomorPerjanjianKredit = requireText(
      p.nomorPerjanjianKredit,
      'Nomor perjanjian kredit wajib diisi',
    ).slice(0, 120);
    const tanggalPerjanjianKredit = requireValidIsoDate(
      p.tanggalPerjanjianKredit,
      'Tanggal perjanjian kredit tidak valid',
    ).slice(0, 40);
    if (typeof p.plafon !== 'number' || !Number.isFinite(p.plafon) || p.plafon <= 0) {
      throw new Error('Plafon harus lebih dari 0');
    }

    const jaminanList = normalizeJaminan(p.jaminan);
    const reason = p.reason?.trim().slice(0, 500) || undefined;
    const { actorUid, actorEmail, actorName } = currentActor();

    // Ambil daftar ID jaminan lama di luar transaksi (query tidak tersedia di Web SDK transaction)
    const oldJaminanSnap = await getDocs(
      query(collection(db, COLLECTIONS.jaminan), where('loanId', '==', loanId), limit(200)),
    );
    const oldJaminanRefs = oldJaminanSnap.docs.map((d) => d.ref);

    try {
      await runTransaction(db, async (tx) => {
        const lRef = loanDocRef(loanId);
        const cifRef = doc(db, COLLECTIONS.cif, docKey(cif));
        const newLockRef = doc(db, COLLECTIONS.loanNumbers, docKey(numberLoan));

        const [counters, loanSnap, cifSnap, newLockSnap] = await Promise.all([
          readCountersInTx(tx),
          tx.get(lRef),
          tx.get(cifRef),
          tx.get(newLockRef),
        ]);

        if (!loanSnap.exists()) throw new Error('Loan tidak ditemukan');
        const existingLoan = mapLoan(loanSnap.data() as Record<string, unknown>);

        if (newLockSnap.exists()) {
          const lockData = newLockSnap.data() as Record<string, unknown>;
          if (Number(lockData['loanId']) !== loanId) {
            throw new Error(`Nomor pinjaman ${numberLoan} sudah ada`);
          }
        }

        const oldSlotKode = existingLoan.slotKode;
        let nextSlotKode = oldSlotKode;
        let movedFromTo: { from: string; to: string } | null = null;
        let newSlotRef = null as ReturnType<typeof doc> | null;
        let oldSlotRef = null as ReturnType<typeof doc> | null;
        let oldSlotData: Slot | null = null;

        if (existingLoan.status === 'AKTIF') {
          const requestedSlot = requireText(
            p.slotKode ?? oldSlotKode ?? '',
            'Slot penyimpanan wajib diisi',
          ).slice(0, 80);

          if (requestedSlot !== oldSlotKode) {
            newSlotRef = doc(db, COLLECTIONS.slots, docKey(requestedSlot));
            const newSlotSnap = await tx.get(newSlotRef);
            if (!newSlotSnap.exists()) throw new Error('Slot tujuan tidak ditemukan');
            const newSlot = mapSlot(newSlotSnap.data() as Record<string, unknown>);
            if (newSlot.status === 'TERISI' && newSlot.loanId !== loanId) {
              throw new Error(`Slot ${requestedSlot} sudah terpakai`);
            }

            if (oldSlotKode) {
              oldSlotRef = doc(db, COLLECTIONS.slots, docKey(oldSlotKode));
              const oldSlotSnap = await tx.get(oldSlotRef);
              if (oldSlotSnap.exists()) {
                oldSlotData = mapSlot(oldSlotSnap.data() as Record<string, unknown>);
              }
            }

            nextSlotKode = requestedSlot;
            movedFromTo = { from: oldSlotKode ?? '-', to: requestedSlot };
          } else if (oldSlotKode) {
            oldSlotRef = doc(db, COLLECTIONS.slots, docKey(oldSlotKode));
            const oldSlotSnap = await tx.get(oldSlotRef);
            if (oldSlotSnap.exists()) {
              oldSlotData = mapSlot(oldSlotSnap.data() as Record<string, unknown>);
            }
          }
        }

        const firstJaminanId = counters.nextJaminanId;
        const auditLogId = counters.nextAuditLogId;

        // ---- Seluruh penulisan setelah semua pembacaan ----
        writeCountersInTx(tx, {
          ...counters,
          nextJaminanId: firstJaminanId + jaminanList.length,
          nextAuditLogId: auditLogId + 1,
        });

        const trimmedName = p.namaCustomer?.trim().slice(0, 160);
        if (!cifSnap.exists()) {
          tx.set(cifRef, {
            cif,
            nama: trimmedName || cif,
            createdAt: serverTimestamp(),
          });
        } else if (trimmedName) {
          const existingCif = mapCif(cifSnap.data() as Record<string, unknown>);
          if (trimmedName !== existingCif.nama) {
            tx.update(cifRef, { nama: trimmedName });
          }
        }

        if (movedFromTo && newSlotRef) {
          if (oldSlotRef && oldSlotData && oldSlotData.loanId === loanId) {
            tx.update(oldSlotRef, {
              status: 'KOSONG',
              loanId: deleteField(),
              cif: deleteField(),
              occupiedAt: deleteField(),
            });
          }
          tx.update(newSlotRef, {
            status: 'TERISI',
            loanId,
            cif,
            occupiedAt: serverTimestamp(),
          });
        } else if (oldSlotRef && oldSlotData && oldSlotData.loanId === loanId) {
          tx.update(oldSlotRef, { cif });
        }

        if (existingLoan.numberLoan !== numberLoan) {
          tx.delete(doc(db, COLLECTIONS.loanNumbers, docKey(existingLoan.numberLoan)));
        }
        tx.set(newLockRef, {
          numberLoan,
          loanId,
          updatedAt: serverTimestamp(),
        });

        tx.update(
          lRef,
          stripUndefined({
            cif,
            numberLoan,
            namaKreditur,
            tanggalPerjanjianKredit,
            nomorPerjanjianKredit,
            plafon: p.plafon,
            slotKode: nextSlotKode,
            updatedAt: serverTimestamp(),
          }),
        );

        for (const ref of oldJaminanRefs) {
          tx.delete(ref);
        }
        jaminanList.forEach((j, idx) => {
          const jId = firstJaminanId + idx;
          tx.set(jaminanDocRef(jId), {
            ...j,
            id: jId,
            loanId,
          });
        });

        tx.set(
          auditLogDocRef(auditLogId),
          stripUndefined({
            id: auditLogId,
            action: movedFromTo ? 'PINDAH_LACI' : 'EDIT',
            loanId,
            numberLoan,
            cif,
            summary: movedFromTo
              ? `Berkas dipindah dari ${movedFromTo.from} ke ${movedFromTo.to} (${jaminanList.length} jaminan).`.slice(
                  0,
                  400,
                )
              : `Data pinjaman dan jaminan diperbarui (${jaminanList.length} jaminan).`.slice(
                  0,
                  400,
                ),
            reason,
            actorUid,
            actorEmail,
            actorName,
            createdAt: serverTimestamp(),
          }),
        );
      });
    } catch (err) {
      if (isBusinessError(err)) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.loans}/${loanId}`);
    }
  }

  async markLunas(loanId: number, reason?: string): Promise<void> {
    const cleanReason = reason?.trim().slice(0, 500) || undefined;
    const { actorUid, actorEmail, actorName } = currentActor();

    try {
      await runTransaction(db, async (tx) => {
        const lRef = loanDocRef(loanId);
        const [counters, loanSnap] = await Promise.all([readCountersInTx(tx), tx.get(lRef)]);
        if (!loanSnap.exists()) throw new Error('Loan tidak ditemukan');
        const loan = mapLoan(loanSnap.data() as Record<string, unknown>);
        if (loan.status === 'LUNAS') {
          throw new Error(`Pinjaman ${loan.numberLoan} sudah berstatus LUNAS`);
        }

        let slotRef = null as ReturnType<typeof doc> | null;
        let slotData: Slot | null = null;
        if (loan.slotKode) {
          slotRef = doc(db, COLLECTIONS.slots, docKey(loan.slotKode));
          const slotSnap = await tx.get(slotRef);
          if (slotSnap.exists()) {
            slotData = mapSlot(slotSnap.data() as Record<string, unknown>);
          }
        }

        const auditLogId = counters.nextAuditLogId;
        writeCountersInTx(tx, { ...counters, nextAuditLogId: auditLogId + 1 });

        tx.update(lRef, {
          status: 'LUNAS',
          tanggalLunas: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });

        if (slotRef && slotData && slotData.loanId === loanId) {
          tx.update(slotRef, {
            status: 'KOSONG',
            loanId: deleteField(),
            cif: deleteField(),
            occupiedAt: deleteField(),
          });
        }

        tx.set(
          auditLogDocRef(auditLogId),
          stripUndefined({
            id: auditLogId,
            action: 'LUNAS',
            loanId,
            numberLoan: loan.numberLoan,
            cif: loan.cif,
            summary: loan.slotKode
              ? `Pinjaman ditandai LUNAS; slot ${loan.slotKode} dikosongkan.`
              : 'Pinjaman ditandai LUNAS.',
            reason: cleanReason,
            actorUid,
            actorEmail,
            actorName,
            createdAt: serverTimestamp(),
          }),
        );
      });
    } catch (err) {
      if (isBusinessError(err)) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.loans}/${loanId}`);
    }
  }

  async deleteLoan(loanId: number, reason?: string): Promise<void> {
    const cleanReason = reason?.trim().slice(0, 500) || undefined;
    const { actorUid, actorEmail, actorName } = currentActor();

    const jaminanSnap = await getDocs(
      query(collection(db, COLLECTIONS.jaminan), where('loanId', '==', loanId), limit(200)),
    );
    const jaminanRefs = jaminanSnap.docs.map((d) => d.ref);

    try {
      await runTransaction(db, async (tx) => {
        const lRef = loanDocRef(loanId);
        const [counters, loanSnap] = await Promise.all([readCountersInTx(tx), tx.get(lRef)]);
        if (!loanSnap.exists()) throw new Error('Loan tidak ditemukan');
        const loan = mapLoan(loanSnap.data() as Record<string, unknown>);

        let slotRef = null as ReturnType<typeof doc> | null;
        let slotData: Slot | null = null;
        if (loan.slotKode) {
          slotRef = doc(db, COLLECTIONS.slots, docKey(loan.slotKode));
          const slotSnap = await tx.get(slotRef);
          if (slotSnap.exists()) {
            slotData = mapSlot(slotSnap.data() as Record<string, unknown>);
          }
        }

        const auditLogId = counters.nextAuditLogId;
        writeCountersInTx(tx, { ...counters, nextAuditLogId: auditLogId + 1 });

        for (const ref of jaminanRefs) {
          tx.delete(ref);
        }

        if (slotRef && slotData && slotData.loanId === loanId) {
          tx.update(slotRef, {
            status: 'KOSONG',
            loanId: deleteField(),
            cif: deleteField(),
            occupiedAt: deleteField(),
          });
        }

        tx.delete(doc(db, COLLECTIONS.loanNumbers, docKey(loan.numberLoan)));

        tx.set(
          auditLogDocRef(auditLogId),
          stripUndefined({
            id: auditLogId,
            action: 'HAPUS',
            numberLoan: loan.numberLoan,
            cif: loan.cif,
            summary:
              loan.status === 'AKTIF' && loan.slotKode
                ? `Berkas dihapus; slot ${loan.slotKode} dikosongkan.`
                : 'Berkas dihapus dari arsip.',
            reason: cleanReason,
            actorUid,
            actorEmail,
            actorName,
            createdAt: serverTimestamp(),
          }),
        );

        tx.delete(lRef);
      });
    } catch (err) {
      if (isBusinessError(err)) throw err;
      handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.loans}/${loanId}`);
    }
  }
}
