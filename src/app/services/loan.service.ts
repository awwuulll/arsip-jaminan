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

@Injectable({ providedIn: 'root' })
export class LoanService {
  getAll() {
    return db.loans.toArray();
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
    if (!Array.isArray(p.jaminan) || p.jaminan.length === 0) {
      throw new Error('Minimal satu jaminan wajib diisi');
    }

    const jaminanList = p.jaminan.map((j, index) => ({
      jenis: j.jenis,
      nama: requireText(j.nama, `Nama jaminan #${index + 1} wajib diisi`),
      nomor: requireText(j.nomor, `Nomor jaminan #${index + 1} wajib diisi`),
      tanggalSk: requireValidIsoDate(j.tanggalSk, `Tanggal SK jaminan #${index + 1} tidak valid`),
      jenisBerkas: j.jenisBerkas,
    }));

    return db.transaction('rw', db.cif, db.loans, db.jaminan, db.slots, async () => {
      const slot = await db.slots.get(slotKode);
      if (!slot) throw new Error('Slot tidak ditemukan');
      if (slot.status === 'TERISI') throw new Error(`Slot ${slotKode} sudah terpakai`);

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

      return loanId;
    });
  }

  async markLunas(loanId: number) {
    return db.transaction('rw', db.loans, db.slots, async () => {
      const loan = await db.loans.get(loanId);
      if (!loan) throw new Error('Loan tidak ditemukan');
      if (loan.status === 'LUNAS') {
        throw new Error(`Pinjaman ${loan.numberLoan} sudah berstatus LUNAS`);
      }

      await db.loans.update(loanId, {
        status: 'LUNAS',
        tanggalLunas: new Date().toISOString(),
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
    });
  }
}
