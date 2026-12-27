import { Injectable } from '@angular/core';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { db, docKey } from '../firebase/firebase';
import { OperationType, handleFirestoreError } from '../firebase/firestore-errors';
import { COLLECTIONS, mapCif } from '../firebase/firestore-mappers';
import { Cif } from '../models';

@Injectable({ providedIn: 'root' })
export class CifService {
  async getAll(): Promise<Cif[]> {
    try {
      const q = query(collection(db, COLLECTIONS.cif), limit(1000));
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapCif(d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.cif);
    }
  }

  async ensure(data: Pick<Cif, 'cif' | 'nama'>): Promise<Cif> {
    const cif = data.cif.trim().slice(0, 80);
    if (!cif) {
      throw new Error('CIF wajib diisi.');
    }
    const nama = (data.nama.trim() || cif).slice(0, 160);
    const ref = doc(db, COLLECTIONS.cif, docKey(cif));

    try {
      return await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists()) {
          return mapCif(snap.data() as Record<string, unknown>);
        }
        tx.set(ref, {
          cif,
          nama,
          createdAt: serverTimestamp(),
        });
        return { cif, nama, createdAt: new Date() };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.cif}/${docKey(cif)}`);
    }
  }
}
