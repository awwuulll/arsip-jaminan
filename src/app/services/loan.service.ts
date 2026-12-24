import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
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
    nama: requireText(j.nama, `Nama jaminan #${index + 1} wajib diisi`),
    nomor: requireText(j.nomor, `Nomor jaminan #${index + 1} wajib diisi`),
    tanggalSk: requireValidIsoDate(j.tanggalSk, `Tanggal SK jaminan #${index + 1} tidak valid`),
    jenisBerkas: j.jenisBerkas,
  }));
}

@Injectable({ providedIn: 'root' })
export class LoanService {
  getAll() {
    return db.loans.toArray();
  }

  getAllJaminan() {
    return db.jaminan.toArray();
  }

  async getDetail(id: number): Promise<LoanDetail> {
    const loan = await db.loans.get(id);
    if (!loan) throw new Error('Loan tidak ditemukan');
    const [jaminan, slot, cif] = await Promise.all([
      db.jaminan.where('loanId').equals(id).toArray(),
      loan.slotKode ? db.slots.get(loan.slotKode) : Promise.resolve(undefined),
      db.cif.get(loan.cif),
    ]);
    return { loan, jaminan, slot, cif };
  }

  async createLoan(p: CreateLoanPayload) {
    const cif = requireText(p.cif, 'CIF wajib diisi');
    const numberLoan = requireText(p.numberLoan, 'Nomor pinjaman wajib diisi');
    const namaKreditur = requireText(p.namaKreditur, 'Nama kreditur wajib diisi');
    const nomorPerjanjianKredit = requireText(
      p.nomorPerjanjianKredit,
      'Nomor perjanjian kredit wajib diisi',
    );
    const tanggalPerjanjianKredit = requireValidIsoDate(
      p.tanggalPerjanjianKredit,
      'Tanggal perjanjian kredit tidak valid',
    );
    const slotKode = requireText(p.slotKode, 'Slot penyimpanan wajib diisi');
    if (typeof p.plafon !== 'number' || !Number.isFinite(p.plafon) || p.plafon <= 0) {
      throw new Error('Plafon harus lebih dari 0');
    }

    const jaminanList = normalizeJaminan(p.jaminan);
    const reason = p.reason?.trim() || undefined;

    return db.transaction(
      'rw',
      db.cif,
      db.loans,
      db.jaminan,
      db.slots,
      db.auditLogs,
      async () => {
        const slot = await db.slots.get(slotKode);
        if (!slot) throw new Error('Slot tidak ditemukan');
        if (slot.status === 'TERISI') throw new Error(`Slot ${slotKode} sudah terpakai`);

        const laciSlots = await db.slots.where('laci').equals(slot.laci).toArray();
        const occupiedInLaci = laciSlots.filter((s) => s.status === 'TERISI').length;
        if (occupiedInLaci >= laciSlots.length) {
          throw new Error(
            `Laci ${slot.laci} sudah penuh (${occupiedInLaci}/${laciSlots.length} berkas). Hapus atau lunasi berkas di laci ini terlebih dahulu.`,
          );
        }

        // Cek nomor pinjaman duplikat
        const dup = await db.loans.where('numberLoan').equals(numberLoan).first();
        if (dup) throw new Error(`Nomor pinjaman ${numberLoan} sudah ada`);

        // Pastikan CIF ada di dalam transaksi yang sama agar tidak meninggalkan data yatim
        const existingCif = await db.cif.get(cif);
        if (!existingCif) {
          await db.cif.add({
            cif,
            nama: p.namaCustomer?.trim() || cif,
            createdAt: new Date(),
          });
        }

        const now = new Date();
        const loanId = await db.loans.add({
          cif,
          numberLoan,
          namaKreditur,
          tanggalPerjanjianKredit,
          nomorPerjanjianKredit,
          plafon: p.plafon,
          status: 'AKTIF',
          slotKode,
          createdAt: now,
        });

        await db.jaminan.bulkAdd(jaminanList.map((j) => ({ ...j, loanId })));

        await db.slots.update(slotKode, {
          status: 'TERISI',
          loanId,
          cif,
          occupiedAt: now,
        });

        await db.auditLogs.add({
          action: 'INPUT',
          loanId,
          numberLoan,
          cif,
          summary: `Berkas masuk ke posisi ${slotKode} (${jaminanList.length} jaminan).`,
          reason,
          createdAt: now,
        });

        return loanId;
      },
    );
  }

  async updateLoan(loanId: number, p: UpdateLoanPayload): Promise<void> {
    const cif = requireText(p.cif, 'CIF wajib diisi');
    const numberLoan = requireText(p.numberLoan, 'Nomor pinjaman wajib diisi');
    const namaKreditur = requireText(p.namaKreditur, 'Nama kreditur wajib diisi');
    const nomorPerjanjianKredit = requireText(
      p.nomorPerjanjianKredit,
      'Nomor perjanjian kredit wajib diisi',
    );
    const tanggalPerjanjianKredit = requireValidIsoDate(
      p.tanggalPerjanjianKredit,
      'Tanggal perjanjian kredit tidak valid',
    );
    if (typeof p.plafon !== 'number' || !Number.isFinite(p.plafon) || p.plafon <= 0) {
      throw new Error('Plafon harus lebih dari 0');
    }

    const jaminanList = normalizeJaminan(p.jaminan);
    const reason = p.reason?.trim() || undefined;

    return db.transaction(
      'rw',
      db.cif,
      db.loans,
      db.jaminan,
      db.slots,
      db.auditLogs,
      async () => {
        const existingLoan = await db.loans.get(loanId);
        if (!existingLoan) throw new Error('Loan tidak ditemukan');

        // Cek nomor pinjaman duplikat selain diri sendiri
        const dup = await db.loans.where('numberLoan').equals(numberLoan).first();
        if (dup && dup.id !== loanId) {
          throw new Error(`Nomor pinjaman ${numberLoan} sudah ada`);
        }

        // Pastikan CIF ada / perbarui nama bila diisi
        const existingCif = await db.cif.get(cif);
        const trimmedName = p.namaCustomer?.trim();
        if (!existingCif) {
          await db.cif.add({
            cif,
            nama: trimmedName || cif,
            createdAt: new Date(),
          });
        } else if (trimmedName && trimmedName !== existingCif.nama) {
          await db.cif.update(cif, { nama: trimmedName });
        }

        const oldSlotKode = existingLoan.slotKode;
        let nextSlotKode = oldSlotKode;
        let movedFromTo: { from: string; to: string } | null = null;
        const now = new Date();

        if (existingLoan.status === 'AKTIF') {
          const requestedSlot = requireText(
            p.slotKode ?? oldSlotKode ?? '',
            'Slot penyimpanan wajib diisi',
          );
          if (requestedSlot !== oldSlotKode) {
            const newSlot = await db.slots.get(requestedSlot);
            if (!newSlot) throw new Error('Slot tujuan tidak ditemukan');
            if (newSlot.status === 'TERISI' && newSlot.loanId !== loanId) {
              throw new Error(`Slot ${requestedSlot} sudah terpakai`);
            }

            const laciSlots = await db.slots.where('laci').equals(newSlot.laci).toArray();
            const occupiedInLaci = laciSlots.filter(
              (s) => s.status === 'TERISI' && s.loanId !== loanId,
            ).length;
            if (occupiedInLaci >= laciSlots.length) {
              throw new Error(
                `Laci ${newSlot.laci} sudah penuh (${occupiedInLaci}/${laciSlots.length} berkas). Hapus atau lunasi berkas di laci ini terlebih dahulu.`,
              );
            }

            if (oldSlotKode) {
              const oldSlot = await db.slots.get(oldSlotKode);
              if (oldSlot && oldSlot.loanId === loanId) {
                await db.slots.update(oldSlotKode, {
                  status: 'KOSONG',
                  loanId: undefined,
                  cif: undefined,
                  occupiedAt: undefined,
                });
              }
            }

            await db.slots.update(requestedSlot, {
              status: 'TERISI',
              loanId,
              cif,
              occupiedAt: now,
            });

            nextSlotKode = requestedSlot;
            movedFromTo = { from: oldSlotKode ?? '-', to: requestedSlot };
          } else if (oldSlotKode) {
            // Sinkronkan CIF pada slot aktif bila CIF berubah
            await db.slots.update(oldSlotKode, { cif });
          }
        }

        await db.loans.update(loanId, {
          cif,
          numberLoan,
          namaKreditur,
          tanggalPerjanjianKredit,
          nomorPerjanjianKredit,
          plafon: p.plafon,
          slotKode: nextSlotKode,
        });

        await db.jaminan.where('loanId').equals(loanId).delete();
        await db.jaminan.bulkAdd(jaminanList.map((j) => ({ ...j, loanId })));

        if (movedFromTo) {
          await db.auditLogs.add({
            action: 'PINDAH_LACI',
            loanId,
            numberLoan,
            cif,
            summary: `Berkas dipindah dari ${movedFromTo.from} ke ${movedFromTo.to} (${jaminanList.length} jaminan).`,
            reason,
            createdAt: now,
          });
        } else {
          await db.auditLogs.add({
            action: 'EDIT',
            loanId,
            numberLoan,
            cif,
            summary: `Data pinjaman dan jaminan diperbarui (${jaminanList.length} jaminan).`,
            reason,
            createdAt: now,
          });
        }
      },
    );
  }

  async markLunas(loanId: number, reason?: string) {
    const cleanReason = reason?.trim() || undefined;
    return db.transaction('rw', db.loans, db.slots, db.auditLogs, async () => {
      const loan = await db.loans.get(loanId);
      if (!loan) throw new Error('Loan tidak ditemukan');
      if (loan.status === 'LUNAS') {
        throw new Error(`Pinjaman ${loan.numberLoan} sudah berstatus LUNAS`);
      }

      const now = new Date();
      await db.loans.update(loanId, {
        status: 'LUNAS',
        tanggalLunas: now.toISOString(),
      });

      if (loan.slotKode) {
        const slot = await db.slots.get(loan.slotKode);
        if (slot && slot.loanId === loanId) {
          await db.slots.update(loan.slotKode, {
            status: 'KOSONG',
            loanId: undefined,
            cif: undefined,
            occupiedAt: undefined,
          });
        }
      }

      await db.auditLogs.add({
        action: 'LUNAS',
        loanId,
        numberLoan: loan.numberLoan,
        cif: loan.cif,
        summary: loan.slotKode
          ? `Pinjaman ditandai LUNAS; slot ${loan.slotKode} dikosongkan.`
          : 'Pinjaman ditandai LUNAS.',
        reason: cleanReason,
        createdAt: now,
      });
    });
  }

  async deleteLoan(loanId: number, reason?: string): Promise<void> {
    const cleanReason = reason?.trim() || undefined;
    return db.transaction('rw', db.loans, db.jaminan, db.slots, db.auditLogs, async () => {
      const loan = await db.loans.get(loanId);
      if (!loan) throw new Error('Loan tidak ditemukan');

      await db.jaminan.where('loanId').equals(loanId).delete();

      if (loan.slotKode) {
        const slot = await db.slots.get(loan.slotKode);
        if (slot && slot.loanId === loanId) {
          await db.slots.update(loan.slotKode, {
            status: 'KOSONG',
            loanId: undefined,
            cif: undefined,
            occupiedAt: undefined,
          });
        }
      }

      await db.auditLogs.add({
        action: 'HAPUS',
        loanId: undefined,
        numberLoan: loan.numberLoan,
        cif: loan.cif,
        summary:
          loan.status === 'AKTIF' && loan.slotKode
            ? `Berkas dihapus; slot ${loan.slotKode} dikosongkan.`
            : 'Berkas dihapus dari arsip.',
        reason: cleanReason,
        createdAt: new Date(),
      });

      await db.loans.delete(loanId);
    });
  }
}
