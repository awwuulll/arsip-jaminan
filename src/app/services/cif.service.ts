import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
import { Cif } from '../models';

@Injectable({ providedIn: 'root' })
export class CifService {
  getAll() {
    return db.cif.toArray();
  }

  async ensure(data: Pick<Cif, 'cif' | 'nama'>) {
    const existing = await db.cif.get(data.cif);
    if (existing) return existing;
    const record: Cif = { ...data, createdAt: new Date() };
    await db.cif.add(record);
    return record;
  }
}
