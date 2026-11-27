import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
import { Slot } from '../models';

@Injectable({ providedIn: 'root' })
export class SlotService {
  getAll() {
    return db.slots.toArray();
  }

  getAvailable() {
    return db.slots.where('status').equals('KOSONG').toArray();
  }

  /** Buat rak baru untuk satu laci. Contoh: seed('A', 4) -> A-1..A-4 */
  async seed(laci: string, jumlahRak: number) {
    const batch: Slot[] = [];
    for (let r = 1; r <= jumlahRak; r++) {
      const kode = `${laci}-${r}`;
      if (!(await db.slots.get(kode))) {
        batch.push({ kode, laci, rak: r, status: 'KOSONG' });
      }
    }
    if (batch.length) await db.slots.bulkAdd(batch);
  }

  async free(kode: string) {
    await db.slots.update(kode, {
      status: 'KOSONG',
      loanId: undefined,
      cif: undefined,
      occupiedAt: undefined,
    });
  }
}
