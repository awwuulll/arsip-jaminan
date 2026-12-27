import { Injectable } from '@angular/core';
import {
  collection,
  deleteField,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  where,
} from 'firebase/firestore';
import { db, docKey } from '../firebase/firebase';
import { OperationType, handleFirestoreError } from '../firebase/firestore-errors';
import { COLLECTIONS, commitInChunks, loanDocRef, mapLoan, mapSlot } from '../firebase/firestore-mappers';
import {
  CAPACITY_PER_LACI,
  LACI_PER_CABINET,
  MAX_CAPACITY_PER_LACI,
  Slot,
} from '../models';

const MAX_RAK_PER_SEED = 200;
const MAX_LACI_PER_CABINET_SEED = 20;

export interface LaciSummary {
  laci: string;
  kabinet: string;
  label: string;
  totalSlots: number;
  capacity: number;
  occupiedCount: number;
  emptyCount: number;
  isFull: boolean;
  occupancyPct: number;
  firstEmptyKode?: string;
}

export function resolveKabinet(slot: Pick<Slot, 'kabinet' | 'laci'>): string {
  const explicit = slot.kabinet?.trim();
  if (explicit) return explicit;
  const match = /^(.+)-L\d+$/i.exec(slot.laci);
  return match ? match[1] : 'Lainnya';
}

export function formatLaciLabel(laci: string, kabinet: string): string {
  const prefix = `${kabinet}-L`;
  if (kabinet !== 'Lainnya' && laci.toUpperCase().startsWith(prefix.toUpperCase())) {
    const num = laci.slice(prefix.length);
    if (/^\d+$/.test(num)) {
      return `Laci ${num}`;
    }
  }
  return `Laci ${laci}`;
}

export function compareNatural(a: string, b: string): number {
  return a.localeCompare(b, 'id-ID', { numeric: true, sensitivity: 'base' });
}

export function buildLaciSummaries(slots: Slot[]): LaciSummary[] {
  const grouped = new Map<string, Slot[]>();
  for (const s of slots) {
    const list = grouped.get(s.laci);
    if (list) list.push(s);
    else grouped.set(s.laci, [s]);
  }

  const summaries: LaciSummary[] = [];
  for (const [laci, items] of grouped.entries()) {
    const sorted = [...items].sort((a, b) => a.rak - b.rak);
    const kabinet = resolveKabinet(sorted[0]);
    const occupiedCount = sorted.filter((s) => s.status === 'TERISI').length;
    const totalSlots = sorted.length;
    const capacity = totalSlots;
    const remainingSlots = Math.max(0, capacity - occupiedCount);
    const firstEmpty = sorted.find((s) => s.status === 'KOSONG');
    const isFull = occupiedCount >= capacity || !firstEmpty;
    const emptyCount = isFull ? 0 : remainingSlots;
    const occupancyPct =
      capacity > 0 ? Math.min(100, Math.round((occupiedCount / capacity) * 100)) : 0;

    summaries.push({
      laci,
      kabinet,
      label: formatLaciLabel(laci, kabinet),
      totalSlots,
      capacity,
      occupiedCount,
      emptyCount,
      isFull,
      occupancyPct,
      firstEmptyKode: isFull ? undefined : firstEmpty?.kode,
    });
  }

  return summaries.sort(
    (a, b) => compareNatural(a.kabinet, b.kabinet) || compareNatural(a.laci, b.laci),
  );
}

@Injectable({ providedIn: 'root' })
export class SlotService {
  async getAll(): Promise<Slot[]> {
    try {
      const q = query(collection(db, COLLECTIONS.slots), limit(5000));
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapSlot(d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.slots);
    }
  }

  async getAvailable(): Promise<Slot[]> {
    try {
      const q = query(
        collection(db, COLLECTIONS.slots),
        where('status', '==', 'KOSONG'),
        limit(5000),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapSlot(d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.slots);
    }
  }

  async getLaciSummaries(): Promise<LaciSummary[]> {
    const slots = await this.getAll();
    return buildLaciSummaries(slots);
  }

  /**
   * Buat 1 Filing Cabinet berisi `jumlahLaci` (default 5) laci,
   * masing-masing memiliki `kapasitasPerLaci` (default 50) posisi berkas/item.
   */
  async seedCabinet(
    kabinet: string,
    jumlahLaci = LACI_PER_CABINET,
    kapasitasPerLaci = CAPACITY_PER_LACI,
  ): Promise<{ added: number; laciCount: number; capacityPerLaci: number }> {
    const normalizedKabinet = kabinet.trim().toUpperCase().replace(/\s+/g, '-').slice(0, 60);
    if (!normalizedKabinet) {
      throw new Error('Nama Filing Cabinet wajib diisi.');
    }
    if (
      !Number.isInteger(jumlahLaci) ||
      jumlahLaci < 1 ||
      jumlahLaci > MAX_LACI_PER_CABINET_SEED
    ) {
      throw new Error(
        `Jumlah laci per Filing Cabinet harus bilangan bulat antara 1 sampai ${MAX_LACI_PER_CABINET_SEED}.`,
      );
    }
    if (
      !Number.isInteger(kapasitasPerLaci) ||
      kapasitasPerLaci < 1 ||
      kapasitasPerLaci > MAX_CAPACITY_PER_LACI
    ) {
      throw new Error(
        `Kapasitas per laci harus bilangan bulat antara 1 sampai ${MAX_CAPACITY_PER_LACI} berkas.`,
      );
    }

    const existingSlots = await this.getAll();
    const existingCodes = new Set(existingSlots.map((s) => s.kode));

    const toCreate: Slot[] = [];
    for (let d = 1; d <= jumlahLaci; d++) {
      const laci = `${normalizedKabinet}-L${d}`;
      for (let r = 1; r <= kapasitasPerLaci; r++) {
        const kode = `${laci}-${r}`;
        if (!existingCodes.has(kode)) {
          toCreate.push({
            kode,
            kabinet: normalizedKabinet,
            laci,
            rak: r,
            status: 'KOSONG',
          });
        }
      }
    }

    if (toCreate.length) {
      try {
        await commitInChunks(
          toCreate.map((slot) => (batch) => {
            batch.set(doc(db, COLLECTIONS.slots, docKey(slot.kode)), {
              kode: slot.kode,
              kabinet: slot.kabinet,
              laci: slot.laci,
              rak: slot.rak,
              status: 'KOSONG',
            });
          }),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, COLLECTIONS.slots);
      }
    }

    return { added: toCreate.length, laciCount: jumlahLaci, capacityPerLaci: kapasitasPerLaci };
  }

  /** Buat rak baru untuk satu laci. Contoh: seed('A', 4) -> A-1..A-4 */
  async seed(laci: string, jumlahRak: number): Promise<number> {
    const normalizedLaci = laci.trim().toUpperCase().slice(0, 60);
    if (!normalizedLaci) {
      throw new Error('Nama laci wajib diisi.');
    }
    if (!Number.isInteger(jumlahRak) || jumlahRak < 1 || jumlahRak > MAX_RAK_PER_SEED) {
      throw new Error(`Jumlah rak harus bilangan bulat antara 1 sampai ${MAX_RAK_PER_SEED}.`);
    }

    const existingSnap = await this.getByLaci(normalizedLaci);
    const existingCodes = new Set(existingSnap.map((s) => s.kode));

    const batchItems: Slot[] = [];
    for (let i = 0; i < jumlahRak; i++) {
      const kode = `${normalizedLaci}-${i + 1}`;
      if (!existingCodes.has(kode)) {
        batchItems.push({
          kode,
          laci: normalizedLaci,
          rak: i + 1,
          status: 'KOSONG',
        });
      }
    }

    if (batchItems.length) {
      try {
        await commitInChunks(
          batchItems.map((slot) => (batch) => {
            batch.set(doc(db, COLLECTIONS.slots, docKey(slot.kode)), {
              kode: slot.kode,
              laci: slot.laci,
              rak: slot.rak,
              status: 'KOSONG',
            });
          }),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, COLLECTIONS.slots);
      }
    }

    return batchItems.length;
  }

  async getByLaci(laci: string): Promise<Slot[]> {
    try {
      const q = query(
        collection(db, COLLECTIONS.slots),
        where('laci', '==', laci),
        limit(500),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapSlot(d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.slots);
    }
  }

  async free(kode: string): Promise<void> {
    const normalizedKode = kode.trim();
    if (!normalizedKode) {
      throw new Error('Kode slot wajib diisi.');
    }
    const slotRef = doc(db, COLLECTIONS.slots, docKey(normalizedKode));

    try {
      await runTransaction(db, async (tx) => {
        const slotSnap = await tx.get(slotRef);
        if (!slotSnap.exists()) {
          throw new Error(`Slot ${normalizedKode} tidak ditemukan.`);
        }
        const slot = mapSlot(slotSnap.data() as Record<string, unknown>);
        if (slot.loanId !== undefined) {
          const loanSnap = await tx.get(loanDocRef(slot.loanId));
          if (loanSnap.exists()) {
            const loan = mapLoan(loanSnap.data() as Record<string, unknown>);
            if (loan.status === 'AKTIF') {
              throw new Error(
                `Slot ${normalizedKode} masih dipakai pinjaman aktif ${loan.numberLoan}.`,
              );
            }
          }
        }
        tx.update(slotRef, {
          status: 'KOSONG',
          loanId: deleteField(),
          cif: deleteField(),
          occupiedAt: deleteField(),
        });
      });
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('tidak ditemukan') || err.message.includes('masih dipakai'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.slots}/${docKey(normalizedKode)}`);
    }
  }

  async resizeLaci(
    laci: string,
    newCapacity: number,
  ): Promise<{ previous: number; current: number; added: number; removed: number }> {
    const normalizedLaci = laci.trim();
    if (!normalizedLaci) {
      throw new Error('Nama laci wajib diisi.');
    }
    if (
      !Number.isInteger(newCapacity) ||
      newCapacity < 1 ||
      newCapacity > MAX_CAPACITY_PER_LACI
    ) {
      throw new Error(
        `Kapasitas laci harus bilangan bulat antara 1 sampai ${MAX_CAPACITY_PER_LACI} berkas.`,
      );
    }

    const slots = await this.getByLaci(normalizedLaci);
    if (slots.length === 0) {
      throw new Error(`Laci ${normalizedLaci} tidak ditemukan.`);
    }

    const previous = slots.length;
    if (newCapacity === previous) {
      return { previous, current: previous, added: 0, removed: 0 };
    }

    if (newCapacity > previous) {
      const diff = newCapacity - previous;
      const kabinet = slots[0].kabinet;
      let nextRak = Math.max(...slots.map((s) => s.rak), 0) + 1;
      const existingKeys = new Set(slots.map((s) => s.kode));
      const toAdd: Slot[] = [];

      while (toAdd.length < diff) {
        const kode = `${normalizedLaci}-${nextRak}`;
        if (!existingKeys.has(kode)) {
          toAdd.push({
            kode,
            ...(kabinet ? { kabinet } : {}),
            laci: normalizedLaci,
            rak: nextRak,
            status: 'KOSONG',
          });
          existingKeys.add(kode);
        }
        nextRak++;
      }

      try {
        await commitInChunks(
          toAdd.map((slot) => (batch) => {
            batch.set(doc(db, COLLECTIONS.slots, docKey(slot.kode)), {
              kode: slot.kode,
              ...(slot.kabinet ? { kabinet: slot.kabinet } : {}),
              laci: slot.laci,
              rak: slot.rak,
              status: 'KOSONG',
            });
          }),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, COLLECTIONS.slots);
      }
      return { previous, current: previous + toAdd.length, added: toAdd.length, removed: 0 };
    }

    const occupied = slots.filter((s) => s.status === 'TERISI');
    if (newCapacity < occupied.length) {
      throw new Error(
        `Tidak dapat mengecilkan kapasitas menjadi ${newCapacity} karena masih ada ${occupied.length} berkas aktif di laci ${normalizedLaci}.`,
      );
    }

    const removeCount = previous - newCapacity;
    const toRemove = slots
      .filter((s) => s.status === 'KOSONG')
      .sort((a, b) => b.rak - a.rak)
      .slice(0, removeCount);

    try {
      await commitInChunks(
        toRemove.map((slot) => (batch) => {
          batch.delete(doc(db, COLLECTIONS.slots, docKey(slot.kode)));
        }),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, COLLECTIONS.slots);
    }
    return { previous, current: newCapacity, added: 0, removed: toRemove.length };
  }

  async deleteLaci(laci: string): Promise<number> {
    const normalizedLaci = laci.trim();
    if (!normalizedLaci) {
      throw new Error('Nama laci wajib diisi.');
    }

    const slots = await this.getByLaci(normalizedLaci);
    if (slots.length === 0) {
      throw new Error(`Laci ${normalizedLaci} tidak ditemukan.`);
    }

    const occupied = slots.filter((s) => s.status === 'TERISI');
    if (occupied.length > 0) {
      throw new Error(
        `Laci ${normalizedLaci} masih berisi ${occupied.length} berkas aktif. Hapus atau lunasi berkas tersebut terlebih dahulu.`,
      );
    }

    try {
      await commitInChunks(
        slots.map((slot) => (batch) => {
          batch.delete(doc(db, COLLECTIONS.slots, docKey(slot.kode)));
        }),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, COLLECTIONS.slots);
    }
    return slots.length;
  }

  async deleteKabinet(kabinet: string): Promise<number> {
    const normalizedKabinet = kabinet.trim();
    if (!normalizedKabinet) {
      throw new Error('Nama Filing Cabinet wajib diisi.');
    }

    const allSlots = await this.getAll();
    const targetSlots = allSlots.filter((s) => resolveKabinet(s) === normalizedKabinet);
    if (targetSlots.length === 0) {
      throw new Error(`Kelompok ${normalizedKabinet} tidak ditemukan.`);
    }

    const occupied = targetSlots.filter((s) => s.status === 'TERISI');
    if (occupied.length > 0) {
      throw new Error(
        `Masih ada ${occupied.length} berkas aktif di dalam ${normalizedKabinet}. Hapus atau lunasi berkas tersebut terlebih dahulu.`,
      );
    }

    try {
      await commitInChunks(
        targetSlots.map((slot) => (batch) => {
          batch.delete(doc(db, COLLECTIONS.slots, docKey(slot.kode)));
        }),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, COLLECTIONS.slots);
    }
    return targetSlots.length;
  }
}
