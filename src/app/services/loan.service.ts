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
  numberLoan: string;
  namaKreditur: string;
  tanggalPerjanjianKredit: string;
  nomorPerjanjianKredit: string;
  plafon: number;
  slotKode: string;
  jaminan: Omit<Jaminan, 'id' | 'loanId'>[];
}

@Injectable({ providedIn: 'root' })
export class LoanService {
  getAll() {
    return db.loans.toArray();
  }

  async getDetail(id: number): Promise<LoanDetail> {
    const loan = await db.loans.get(id);
    if (!loan) throw new Error('Loan tidak ditemukan');
    const jaminan = await db.jaminan.where('loanId').equals(id).toArray();
    const slot = loan.slotKode ? await db.slots.get(loan.slotKode) : undefined;
    const cif = await db.cif.get(loan.cif);
    return { loan, jaminan, slot, cif };
  }

  async createLoan(p: CreateLoanPayload) {
    return db.transaction('rw', db.loans, db.jaminan, db.slots, async () => {
      const slot = await db.slots.get(p.slotKode);
      if (!slot) throw new Error('Slot tidak ditemukan');
      if (slot.status === 'TERISI') throw new Error(`Slot ${p.slotKode} sudah terpakai`);

      // Cek nomor pinjaman duplikat
      const dup = await db.loans.where('numberLoan').equals(p.numberLoan).first();
      if (dup) throw new Error(`Nomor pinjaman ${p.numberLoan} sudah ada`);

      const loanId = await db.loans.add({
        cif: p.cif,
        numberLoan: p.numberLoan,
        namaKreditur: p.namaKreditur,
        tanggalPerjanjianKredit: p.tanggalPerjanjianKredit,
        nomorPerjanjianKredit: p.nomorPerjanjianKredit,
        plafon: p.plafon,
        status: 'AKTIF',
        slotKode: p.slotKode,
        createdAt: new Date(),
      });

      for (const j of p.jaminan) {
        await db.jaminan.add({ ...j, loanId });
      }

      await db.slots.update(p.slotKode, {
        status: 'TERISI',
        loanId,
        cif: p.cif,
        occupiedAt: new Date(),
      });

      return loanId;
    });
  }

  async markLunas(loanId: number) {
    return db.transaction('rw', db.loans, db.slots, async () => {
      const loan = await db.loans.get(loanId);
      if (!loan) throw new Error('Loan tidak ditemukan');

      await db.loans.update(loanId, {
        status: 'LUNAS',
        tanggalLunas: new Date().toISOString(),
      });

      if (loan.slotKode) {
        await db.slots.update(loan.slotKode, {
          status: 'KOSONG',
          loanId: undefined,
          cif: undefined,
          occupiedAt: undefined,
        });
      }
    });
  }
}
