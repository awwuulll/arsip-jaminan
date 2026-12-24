import { db } from '../db/app.db';
import { DashboardService } from './dashboard.service';
import { LoanService } from './loan.service';
import { SlotService } from './slot.service';

const dashboardSvc = new DashboardService();
const loanSvc = new LoanService();
const slotSvc = new SlotService();

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterAll(async () => {
  await db.close();
});

describe('DashboardService', () => {
  it('menghitung ringkasan CIF, pinjaman aktif/lunas, dan slot terpakai/kosong', async () => {
    await slotSvc.seed('A', 3);
    const id1 = await loanSvc.createLoan({
      cif: 'C1',
      numberLoan: 'L-1',
      namaKreditur: 'Bank A',
      tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
      nomorPerjanjianKredit: 'PK-1',
      plafon: 1_000_000,
      slotKode: 'A-1',
      jaminan: [
        {
          jenis: 'SK 100',
          nama: 'SK 1',
          nomor: 'N-1',
          tanggalSk: '2026-01-01T00:00:00.000Z',
          jenisBerkas: 'ASLI',
        },
      ],
    });
    await loanSvc.createLoan({
      cif: 'C2',
      numberLoan: 'L-2',
      namaKreditur: 'Bank A',
      tanggalPerjanjianKredit: '2026-01-02T00:00:00.000Z',
      nomorPerjanjianKredit: 'PK-2',
      plafon: 2_000_000,
      slotKode: 'A-2',
      jaminan: [
        {
          jenis: 'SK 80',
          nama: 'SK 2',
          nomor: 'N-2',
          tanggalSk: '2026-01-02T00:00:00.000Z',
          jenisBerkas: 'COPY',
        },
      ],
    });
    await loanSvc.markLunas(id1);

    const stats = await dashboardSvc.getStats();
    expect(stats).toMatchObject({
      cif: 2,
      aktif: 1,
      lunas: 1,
      terpakai: 1,
      kosong: 2,
      totalPlafonAktif: 2_000_000,
    });
    expect(stats.recentLoans).toHaveLength(2);
    // Hanya jaminan dari pinjaman AKTIF (L-2: SK 80 COPY) yang dihitung
    expect(stats.jaminanByJenis).toEqual([
      { jenis: 'SK 100', total: 0, asli: 0, copy: 0 },
      { jenis: 'SK 80', total: 1, asli: 0, copy: 1 },
      { jenis: 'SK Aktif', total: 0, asli: 0, copy: 0 },
      { jenis: 'SK Taspen', total: 0, asli: 0, copy: 0 },
    ]);
    expect(stats.nearlyFullLaci).toHaveLength(0);
  });

  it('menandai laci yang terisi >= 80% atau penuh dalam nearlyFullLaci', async () => {
    await slotSvc.seed('B', 5);
    await slotSvc.seed('C', 2);
    await db.slots.bulkUpdate([
      { key: 'B-1', changes: { status: 'TERISI' } },
      { key: 'B-2', changes: { status: 'TERISI' } },
      { key: 'B-3', changes: { status: 'TERISI' } },
      { key: 'B-4', changes: { status: 'TERISI' } },
      { key: 'C-1', changes: { status: 'TERISI' } },
      { key: 'C-2', changes: { status: 'TERISI' } },
    ]);

    const stats = await dashboardSvc.getStats();
    expect(stats.nearlyFullLaci.map((l) => [l.laci, l.occupancyPct, l.isFull])).toEqual([
      ['C', 100, true],
      ['B', 80, false],
    ]);
  });
});
