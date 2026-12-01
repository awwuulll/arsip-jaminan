import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
import { Slot } from '../models';

const MAX_RAK_PER_SEED = 200;

@Injectable({ providedIn: 'root' })
export class SlotService {
  getAll() {
    return db.slots.toArray();
  }

  getAvailable() {
    return db.slots.where('status').equals('KOSONG').toArray();
  }

  /** Buat rak baru untuk satu laci. Contoh: seed('A', 4) -> A-1..A-4 */
  async seed(laci: string, jumlahRak: number): Promise<number> {
    const normalizedLaci = laci.trim().toUpperCase();
    if (!normalizedLaci) {
      throw new Error('Nama laci wajib diisi.');
    }
    if (!Number.isInteger(jumlahRak) || jumlahRak < 1 || jumlahRak > MAX_RAK_PER_SEED) {
      throw new Error(`Jumlah rak harus bilangan bulat antara 1 sampai ${MAX_RAK_PER_SEED}.`);
    }

    return db.transaction('rw', db.slots, async () => {
      const codes = Array.from({ length: jumlahRak }, (_, i) => `${normalizedLaci}-${i + 1}`);
      const existing = await db.slots.bulkGet(codes);
      const batch: Slot[] = [];
      for (let i = 0; i < jumlahRak; i++) {
        if (!existing[i]) {
          batch.push({
            kode: codes[i],
            laci: normalizedLaci,
            rak: i + 1,
            status: 'KOSONG',
          });
        }
      }
      if (batch.length) {
        await db.slots.bulkAdd(batch);
      }
      return batch.length;
    });
  }

  async free(kode: string) {
    const normalizedKode = kode.trim();
    if (!normalizedKode) {
      throw new Error('Kode slot wajib diisi.');
    }

    return db.transaction('rw', db.slots, db.loans, async () => {
      const slot = await db.slots.get(normalizedKode);
      if (!slot) {
        throw new Error(`Slot ${normalizedKode} tidak ditemukan.`);
      }
      if (slot.loanId !== undefined) {
        const loan = await db.loans.get(slot.loanId);
        if (loan && loan.status === 'AKTIF') {
          throw new Error(
            `Slot ${normalizedKode} masih dipakai pinjaman aktif ${loan.numberLoan}.`,
          );
        }
      }
      await db.slots.update(normalizedKode, {
        status: 'KOSONG',
        loanId: undefined,
        cif: undefined,
        occupiedAt: undefined,
      });
    });
  }
}
