import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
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
  getAll() {
    return db.slots.toArray();
  }

  getAvailable() {
    return db.slots.where('status').equals('KOSONG').toArray();
  }

  async getLaciSummaries(): Promise<LaciSummary[]> {
    const slots = await this.getAll();
    return buildLaciSummaries(slots);
  }

  /**
   * Buat 1 Filing Cabinet berisi `jumlahLaci` (default 5) laci,
   * masing-masing memiliki `kapasitasPerLaci` (default 50) posisi berkas/item.
   * Contoh: seedCabinet('FC1') -> FC1-L1-1..FC1-L1-50 s/d FC1-L5-1..FC1-L5-50 (250 slot).
   */
  async seedCabinet(
    kabinet: string,
    jumlahLaci = LACI_PER_CABINET,
    kapasitasPerLaci = CAPACITY_PER_LACI,
  ): Promise<{ added: number; laciCount: number; capacityPerLaci: number }> {
    const normalizedKabinet = kabinet.trim().toUpperCase().replace(/\s+/g, '-');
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

    const added = await db.transaction('rw', db.slots, async () => {
      const codes: string[] = [];
      const pending: Slot[] = [];
      for (let d = 1; d <= jumlahLaci; d++) {
        const laci = `${normalizedKabinet}-L${d}`;
        for (let r = 1; r <= kapasitasPerLaci; r++) {
          const kode = `${laci}-${r}`;
          codes.push(kode);
          pending.push({
            kode,
            kabinet: normalizedKabinet,
            laci,
            rak: r,
            status: 'KOSONG',
          });
        }
      }

      const existing = await db.slots.bulkGet(codes);
      const batch = pending.filter((_, idx) => !existing[idx]);
      if (batch.length) {
        await db.slots.bulkAdd(batch);
      }
      return batch.length;
    });

    return { added, laciCount: jumlahLaci, capacityPerLaci: kapasitasPerLaci };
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

  /**
   * Ubah kapasitas satu laci secara aman (tambah atau kurangi posisi KOSONG)
   * tanpa mengganggu berkas aktif. Cocok saat ketebalan fisik berkas berbeda-beda.
   */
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

    return db.transaction('rw', db.slots, async () => {
      const slots = await db.slots.where('laci').equals(normalizedLaci).toArray();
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
          if (!existingKeys.has(kode) && !(await db.slots.get(kode))) {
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

        await db.slots.bulkAdd(toAdd);
        return { previous, current: previous + toAdd.length, added: toAdd.length, removed: 0 };
      }

      // Mengecilkan kapasitas: hapus posisi KOSONG dari urutan rak tertinggi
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

      await db.slots.bulkDelete(toRemove.map((s) => s.kode));
      return { previous, current: newCapacity, added: 0, removed: toRemove.length };
    });
  }

  /** Hapus seluruh slot dalam satu laci bila tidak ada berkas aktif di dalamnya. */
  async deleteLaci(laci: string): Promise<number> {
    const normalizedLaci = laci.trim();
    if (!normalizedLaci) {
      throw new Error('Nama laci wajib diisi.');
    }

    return db.transaction('rw', db.slots, db.loans, async () => {
      const slots = await db.slots.where('laci').equals(normalizedLaci).toArray();
      if (slots.length === 0) {
        throw new Error(`Laci ${normalizedLaci} tidak ditemukan.`);
      }

      const occupied = slots.filter((s) => s.status === 'TERISI');
      if (occupied.length > 0) {
        throw new Error(
          `Laci ${normalizedLaci} masih berisi ${occupied.length} berkas aktif. Hapus atau lunasi berkas tersebut terlebih dahulu.`,
        );
      }

      await db.slots.bulkDelete(slots.map((s) => s.kode));
      return slots.length;
    });
  }

  /** Hapus seluruh slot dalam satu kelompok kabinet bila tidak ada berkas aktif di dalamnya. */
  async deleteKabinet(kabinet: string): Promise<number> {
    const normalizedKabinet = kabinet.trim();
    if (!normalizedKabinet) {
      throw new Error('Nama Filing Cabinet wajib diisi.');
    }

    return db.transaction('rw', db.slots, db.loans, async () => {
      const allSlots = await db.slots.toArray();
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

      await db.slots.bulkDelete(targetSlots.map((s) => s.kode));
      return targetSlots.length;
    });
  }
}
