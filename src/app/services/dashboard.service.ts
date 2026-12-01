import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
import { Loan } from '../models';

export interface RecentLoanSummary extends Loan {
  namaCustomer?: string;
}

export interface DashboardStats {
  cif: number;
  aktif: number;
  lunas: number;
  terpakai: number;
  kosong: number;
  totalPlafonAktif: number;
  recentLoans: RecentLoanSummary[];
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  async getStats(): Promise<DashboardStats> {
    return db.transaction('r', db.cif, db.loans, db.slots, async () => {
      const [cifCount, activeLoans, lunasCount, terpakai, kosong, allLoans, allCifs] =
        await Promise.all([
          db.cif.count(),
          db.loans.where('status').equals('AKTIF').toArray(),
          db.loans.where('status').equals('LUNAS').count(),
          db.slots.where('status').equals('TERISI').count(),
          db.slots.where('status').equals('KOSONG').count(),
          db.loans.toArray(),
          db.cif.toArray(),
        ]);

      const cifNames = new Map(allCifs.map((c) => [c.cif, c.nama]));
      const totalPlafonAktif = activeLoans.reduce((sum, loan) => sum + loan.plafon, 0);
      const recentLoans = [...allLoans]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5)
        .map((loan) => ({
          ...loan,
          namaCustomer: cifNames.get(loan.cif),
        }));

      return {
        cif: cifCount,
        aktif: activeLoans.length,
        lunas: lunasCount,
        terpakai,
        kosong,
        totalPlafonAktif,
        recentLoans,
      };
    });
  }
}
