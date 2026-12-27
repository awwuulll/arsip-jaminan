import type { WorkBook } from 'xlsx';
import { BackupData } from './backup-format';

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function formatCell(value: unknown): string | number | boolean {
  if (value instanceof Date) return value.toISOString();
  if (value === undefined || value === null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return String(value);
}

function toRows<T extends object>(items: T[], headers: readonly string[]): Record<string, string | number | boolean>[] {
  return items.map((item) => {
    const source = item as Record<string, unknown>;
    const row: Record<string, string | number | boolean> = {};
    for (const key of headers) {
      row[key] = formatCell(source[key]);
    }
    return row;
  });
}

const CIF_HEADERS = ['cif', 'nama', 'alamat', 'telepon', 'createdAt'] as const;
const LOAN_HEADERS = [
  'id',
  'cif',
  'numberLoan',
  'namaKreditur',
  'tanggalPerjanjianKredit',
  'nomorPerjanjianKredit',
  'plafon',
  'status',
  'slotKode',
  'tanggalLunas',
  'createdAt',
] as const;
const JAMINAN_HEADERS = [
  'id',
  'loanId',
  'jenis',
  'nama',
  'nomor',
  'tanggalSk',
  'jenisBerkas',
] as const;
const SLOT_HEADERS = [
  'kode',
  'kabinet',
  'laci',
  'rak',
  'status',
  'loanId',
  'cif',
  'occupiedAt',
] as const;
const AUDIT_HEADERS = [
  'id',
  'action',
  'loanId',
  'numberLoan',
  'cif',
  'summary',
  'reason',
  'createdAt',
] as const;

/** Membangun workbook Excel (.xlsx) berisi ringkasan dan seluruh tabel arsip. */
export async function buildBackupWorkbook(data: BackupData): Promise<WorkBook> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const auditLogs = data.auditLogs ?? [];
  const summaryRows = [
    { Keterangan: 'Aplikasi', Nilai: data.app },
    { Keterangan: 'Versi Backup', Nilai: data.version },
    { Keterangan: 'Diekspor Pada', Nilai: data.exportedAt },
    { Keterangan: 'Jumlah CIF', Nilai: data.counts.cif },
    { Keterangan: 'Jumlah Pinjaman', Nilai: data.counts.loans },
    { Keterangan: 'Jumlah Jaminan', Nilai: data.counts.jaminan },
    { Keterangan: 'Jumlah Slot', Nilai: data.counts.slots },
    { Keterangan: 'Jumlah Audit Log', Nilai: auditLogs.length },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan');

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(toRows(data.cif, CIF_HEADERS), { header: [...CIF_HEADERS] }),
    'CIF',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(toRows(data.loans, LOAN_HEADERS), { header: [...LOAN_HEADERS] }),
    'Pinjaman',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(toRows(data.jaminan, JAMINAN_HEADERS), {
      header: [...JAMINAN_HEADERS],
    }),
    'Jaminan',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(toRows(data.slots, SLOT_HEADERS), { header: [...SLOT_HEADERS] }),
    'Slot',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(toRows(auditLogs, AUDIT_HEADERS), { header: [...AUDIT_HEADERS] }),
    'AuditLog',
  );

  return wb;
}

/** Mengubah BackupData menjadi byte array file .xlsx siap diunduh. */
export async function serializeBackupXlsx(data: BackupData): Promise<Uint8Array> {
  const XLSX = await import('xlsx');
  const wb = await buildBackupWorkbook(data);
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Uint8Array(buffer);
}
