import * as XLSX from 'xlsx';
import { db } from '../db/app.db';
import { BackupService } from './backup.service';
import { serializeBackupXlsx } from './backup-xlsx';
import { LoanService } from './loan.service';
import { SlotService } from './slot.service';

const backupSvc = new BackupService();
const loanSvc = new LoanService();
const slotSvc = new SlotService();

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterAll(async () => {
  await db.close();
});

describe('BackupService', () => {
  it('mengambil snapshot konsisten dan memulihkan ulang seluruh data', async () => {
    await slotSvc.seed('A', 2);
    const loanId = await loanSvc.createLoan({
      cif: 'C1',
      namaCustomer: 'Siti Aminah',
      numberLoan: 'L-1',
      namaKreditur: 'Bank A',
      tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
      nomorPerjanjianKredit: 'PK-1',
      plafon: 5_000_000,
      slotKode: 'A-1',
      jaminan: [
        {
          jenis: 'SK 100',
          nama: 'SK Siti',
          nomor: 'SK-1',
          tanggalSk: '2025-12-01T00:00:00.000Z',
          jenisBerkas: 'ASLI',
        },
      ],
    });

    const snap = await backupSvc.snapshot();
    expect(snap.counts).toEqual({ cif: 1, loans: 1, jaminan: 1, slots: 2 });
    expect(snap.auditLogs).toHaveLength(1);
    expect(snap.auditLogs?.[0].action).toBe('INPUT');

    const parsed = await backupSvc.readFile(
      new File([JSON.stringify(snap)], 'backup.json', { type: 'application/json' }),
    );

    await db.cif.clear();
    await db.loans.clear();
    await db.jaminan.clear();
    await db.slots.clear();
    await db.auditLogs.clear();

    const restoredCounts = await backupSvc.applyImport(parsed);
    expect(restoredCounts).toEqual({ cif: 1, loans: 1, jaminan: 1, slots: 2 });
    expect((await db.loans.get(loanId))?.numberLoan).toBe('L-1');
    expect((await db.cif.get('C1'))?.nama).toBe('Siti Aminah');
    expect((await db.slots.get('A-1'))?.loanId).toBe(loanId);
    expect(await db.auditLogs.count()).toBe(1);
  });

  it('menghasilkan file XLSX dengan sheet lengkap untuk seluruh tabel arsip', async () => {
    await slotSvc.seed('A', 1);
    await loanSvc.createLoan({
      cif: 'C2',
      namaCustomer: 'Budi Santoso',
      numberLoan: 'L-2',
      namaKreditur: 'Bank B',
      tanggalPerjanjianKredit: '2026-02-01T00:00:00.000Z',
      nomorPerjanjianKredit: 'PK-2',
      plafon: 10_000_000,
      slotKode: 'A-1',
      jaminan: [
        {
          jenis: 'SK 80',
          nama: 'SK Budi',
          nomor: 'SK-2',
          tanggalSk: '2025-11-01T00:00:00.000Z',
          jenisBerkas: 'ASLI',
        },
      ],
    });

    const snap = await backupSvc.snapshot();
    const bytes = await serializeBackupXlsx(snap);
    const wb = XLSX.read(bytes, { type: 'array' });

    expect(wb.SheetNames).toEqual(['Ringkasan', 'CIF', 'Pinjaman', 'Jaminan', 'Slot', 'AuditLog']);
    expect(XLSX.utils.sheet_to_json(wb.Sheets['CIF'])).toHaveLength(1);
    expect(XLSX.utils.sheet_to_json(wb.Sheets['Pinjaman'])).toHaveLength(1);
    expect(XLSX.utils.sheet_to_json(wb.Sheets['Jaminan'])).toHaveLength(1);
    expect(XLSX.utils.sheet_to_json(wb.Sheets['Slot'])).toHaveLength(1);
    expect(XLSX.utils.sheet_to_json(wb.Sheets['AuditLog'])).toHaveLength(1);
  });
});
