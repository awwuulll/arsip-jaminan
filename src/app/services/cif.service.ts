import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
import { Cif } from '../models';

@Injectable({ providedIn: 'root' })
export class CifService {
  getAll() {
    return db.cif.toArray();
  }

  async ensure(data: Pick<Cif, 'cif' | 'nama'>) {
    const cif = data.cif.trim();
    if (!cif) {
      throw new Error('CIF wajib diisi.');
    }
    const nama = data.nama.trim() || cif;

    return db.transaction('rw', db.cif, async () => {
      const existing = await db.cif.get(cif);
      if (existing) return existing;
      const record: Cif = { cif, nama, createdAt: new Date() };
      await db.cif.add(record);
      return record;
    });
  }
}
