import { Injectable } from '@angular/core';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { OperationType, handleFirestoreError } from '../firebase/firestore-errors';
import { COLLECTIONS, mapCif, mapJaminan, mapLoan, mapSlot } from '../firebase/firestore-mappers';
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
    try {
      const [cifSnap, loansSnap, slotsSnap, jaminanSnap] = await Promise.all([
        getDocs(query(collection(db, COLLECTIONS.cif), limit(2000))),
        getDocs(query(collection(db, COLLECTIONS.loans), limit(2000))),
        getDocs(query(collection(db, COLLECTIONS.slots), limit(5000))),
        getDocs(query(collection(db, COLLECTIONS.jaminan), limit(5000))),
      ]);

      const allCifs = cifSnap.docs.map((d) => mapCif(d.data() as Record<string, unknown>));
      const allLoans = loansSnap.docs.map((d) => mapLoan(d.data() as Record<string, unknown>));
      const allSlots = slotsSnap.docs.map((d) => mapSlot(d.data() as Record<string, unknown>));
      const allJaminan = jaminanSnap.docs.map((d) => mapJaminan(d.data() as Record<string, unknown>));

      const activeLoans = allLoans.filter((l) => l.status === 'AKTIF');
      const lunasCount = allLoans.filter((l) => l.status === 'LUNAS').length;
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
        cif: allCifs.length,
        aktif: activeLoans.length,
        lunas: lunasCount,
        terpakai,
        kosong,
        totalPlafonAktif,
        recentLoans,
        jaminanByJenis,
        nearlyFullLaci,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'dashboard');
    }
  }
}
