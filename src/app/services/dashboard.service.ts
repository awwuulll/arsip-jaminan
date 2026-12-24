import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
import { JenisJaminan, Loan } from '../models';
import { LaciSummary, buildLaciSummaries } from './slot.service';

export const JENIS_JAMINAN_ORDER: JenisJaminan[] = ['SK 100', 'SK 80', 'SK Aktif', 'SK Taspen'];
export const NEARLY_FULL_THRESHOLD_PCT = 80;

export interface RecentLoanSummary extends Loan {
  namaCustomer?: string;
}

export interface JaminanByJenisSummary {
  jenis: JenisJaminan;
  total: number;
  asli: number;
  copy: number;
}

export interface DashboardStats {
  cif: number;
  aktif: number;
  lunas: number;
  terpakai: number;
  kosong: number;
  totalPlafonAktif: number;
  recentLoans: RecentLoanSummary[];
  jaminanByJenis: JaminanByJenisSummary[];
  nearlyFullLaci: LaciSummary[];
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  async getStats(): Promise<DashboardStats> {
    return db.transaction('r', db.cif, db.loans, db.slots, db.jaminan, async () => {
      const [cifCount, activeLoans, lunasCount, allSlots, allLoans, allCifs, allJaminan] =
        await Promise.all([
          db.cif.count(),
          db.loans.where('status').equals('AKTIF').toArray(),
          db.loans.where('status').equals('LUNAS').count(),
          db.slots.toArray(),
          db.loans.toArray(),
          db.cif.toArray(),
          db.jaminan.toArray(),
        ]);

      const terpakai = allSlots.filter((s) => s.status === 'TERISI').length;
      const kosong = allSlots.filter((s) => s.status === 'KOSONG').length;
      const cifNames = new Map(allCifs.map((c) => [c.cif, c.nama]));
      const totalPlafonAktif = activeLoans.reduce((sum, loan) => sum + loan.plafon, 0);
      const recentLoans = [...allLoans]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5)
        .map((loan) => ({
          ...loan,
          namaCustomer: cifNames.get(loan.cif),
        }));

      const activeLoanIds = new Set(
        activeLoans.map((l) => l.id).filter((id): id is number => id !== undefined),
      );
      const byJenis = new Map<JenisJaminan, JaminanByJenisSummary>(
        JENIS_JAMINAN_ORDER.map((jenis) => [jenis, { jenis, total: 0, asli: 0, copy: 0 }]),
      );
      for (const j of allJaminan) {
        if (!activeLoanIds.has(j.loanId)) continue;
        const entry = byJenis.get(j.jenis);
        if (!entry) continue;
        entry.total += 1;
        if (j.jenisBerkas === 'ASLI') entry.asli += 1;
        else entry.copy += 1;
      }
      const jaminanByJenis = JENIS_JAMINAN_ORDER.map((jenis) => byJenis.get(jenis)!);

      const nearlyFullLaci = buildLaciSummaries(allSlots)
        .filter((l) => l.occupancyPct >= NEARLY_FULL_THRESHOLD_PCT || l.isFull)
        .sort(
          (a, b) =>
            b.occupancyPct - a.occupancyPct ||
            b.occupiedCount - a.occupiedCount ||
            a.laci.localeCompare(b.laci, 'id-ID', { numeric: true }),
        );

      return {
        cif: cifCount,
        aktif: activeLoans.length,
        lunas: lunasCount,
        terpakai,
        kosong,
        totalPlafonAktif,
        recentLoans,
        jaminanByJenis,
        nearlyFullLaci,
      };
    });
  }
}
