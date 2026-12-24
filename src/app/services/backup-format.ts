import {
  AuditAction,
  AuditLog,
  Cif,
  Jaminan,
  JenisBerkas,
  JenisJaminan,
  Loan,
  Slot,
  StatusLoan,
} from '../models';

export const BACKUP_VERSION = 2;
export const SUPPORTED_BACKUP_VERSIONS = [1, 2] as const;
export const BACKUP_APP = 'arsip-jaminan';

export interface BackupCounts {
  cif: number;
  loans: number;
  jaminan: number;
  slots: number;
}

export interface BackupData {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  counts: BackupCounts;
  cif: Cif[];
  loans: Loan[];
  jaminan: Jaminan[];
  slots: Slot[];
  auditLogs?: AuditLog[];
}

const JENIS_JAMINAN: JenisJaminan[] = ['SK 100', 'SK 80', 'SK Aktif', 'SK Taspen'];
const JENIS_BERKAS: JenisBerkas[] = ['ASLI', 'COPY'];
const STATUS_LOAN: StatusLoan[] = ['AKTIF', 'LUNAS'];
const STATUS_SLOT: Slot['status'][] = ['KOSONG', 'TERISI'];
const AUDIT_ACTIONS: AuditAction[] = ['INPUT', 'EDIT', 'PINDAH_LACI', 'LUNAS', 'HAPUS'];

function fail(message: string): never {
  throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(root: Record<string, unknown>, key: string): unknown[] {
  const value = root[key];
  if (!Array.isArray(value)) {
    fail(`File backup tidak lengkap: bagian "${key}" harus berupa daftar.`);
  }
  return value;
}

function text(obj: Record<string, unknown>, key: string, where: string): string {
  const value = obj[key];
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`${where}: "${key}" wajib diisi.`);
  }
  return value.trim();
}

function optionalText(
  obj: Record<string, unknown>,
  key: string,
  where: string,
): string | undefined {
  const value = obj[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    fail(`${where}: "${key}" harus berupa teks.`);
  }
  return value;
}

function number(obj: Record<string, unknown>, key: string, where: string): number {
  const value = obj[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${where}: "${key}" harus berupa angka.`);
  }
  return value;
}

function positiveNumber(obj: Record<string, unknown>, key: string, where: string): number {
  const value = number(obj, key, where);
  if (value <= 0) {
    fail(`${where}: "${key}" harus lebih dari 0.`);
  }
  return value;
}

function positiveInteger(obj: Record<string, unknown>, key: string, where: string): number {
  const value = number(obj, key, where);
  if (!Number.isInteger(value) || value < 1) {
    fail(`${where}: "${key}" harus berupa bilangan bulat positif.`);
  }
  return value;
}

function optionalPositiveInteger(
  obj: Record<string, unknown>,
  key: string,
  where: string,
): number | undefined {
  const value = obj[key];
  if (value === undefined || value === null) return undefined;
  return positiveInteger(obj, key, where);
}

function oneOf<T extends string>(
  obj: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  where: string,
): T {
  const value = obj[key];
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    fail(`${where}: "${key}" harus salah satu dari ${allowed.join(', ')}.`);
  }
  return value as T;
}

function toDate(value: unknown, where: string, key: string): Date {
  const parsed = typeof value === 'string' ? new Date(value) : value instanceof Date ? value : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    fail(`${where}: "${key}" bukan tanggal yang valid.`);
  }
  return parsed;
}

function isoText(obj: Record<string, unknown>, key: string, where: string): string {
  const value = text(obj, key, where);
  toDate(value, where, key);
  return value;
}

function optionalIsoText(
  obj: Record<string, unknown>,
  key: string,
  where: string,
): string | undefined {
  const value = optionalText(obj, key, where);
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  toDate(trimmed, where, key);
  return trimmed;
}

function optionalDate(obj: Record<string, unknown>, key: string, where: string): Date | undefined {
  const value = obj[key];
  if (value === undefined || value === null) return undefined;
  return toDate(value, where, key);
}

/**
 * Membaca isi file backup dan memeriksa kelengkapannya sebelum menyentuh database.
 * Melempar Error berbahasa Indonesia bila file tidak layak dipakai, sehingga data
 * yang sedang ada tidak pernah terhapus oleh file yang rusak.
 */
export function parseBackup(json: string): BackupData {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    fail('File tidak bisa dibaca: isinya bukan JSON yang valid.');
  }
  if (!isRecord(raw)) {
    fail('Isi file backup bukan objek JSON.');
  }
  if (raw['app'] !== BACKUP_APP) {
    fail('File ini bukan backup aplikasi Arsip Jaminan.');
  }
  const version = raw['version'];
  if (typeof version !== 'number' || !SUPPORTED_BACKUP_VERSIONS.includes(version as 1 | 2)) {
    fail(
      `Versi backup ${String(version)} tidak didukung. Aplikasi ini mendukung versi ${SUPPORTED_BACKUP_VERSIONS.join(' atau ')}.`,
    );
  }

  const exportedAt =
    optionalIsoText(raw, 'exportedAt', 'Header backup') ?? new Date().toISOString();

  const cif: Cif[] = asArray(raw, 'cif').map((item, index) => {
    const where = `Data CIF #${index + 1}`;
    if (!isRecord(item)) fail(`${where}: bukan objek.`);
    return {
      cif: text(item, 'cif', where),
      nama: text(item, 'nama', where),
      alamat: optionalText(item, 'alamat', where),
      telepon: optionalText(item, 'telepon', where),
      createdAt: toDate(item['createdAt'], where, 'createdAt'),
    };
  });

  const loans: Loan[] = asArray(raw, 'loans').map((item, index) => {
    const where = `Data pinjaman #${index + 1}`;
    if (!isRecord(item)) fail(`${where}: bukan objek.`);
    const id = optionalPositiveInteger(item, 'id', where);
    if (id === undefined) {
      fail(`${where}: "id" wajib ada supaya relasi jaminan tetap utuh.`);
    }
    return {
      id,
      cif: text(item, 'cif', where),
      numberLoan: text(item, 'numberLoan', where),
      namaKreditur: text(item, 'namaKreditur', where),
      tanggalPerjanjianKredit: isoText(item, 'tanggalPerjanjianKredit', where),
      nomorPerjanjianKredit: text(item, 'nomorPerjanjianKredit', where),
      plafon: positiveNumber(item, 'plafon', where),
      status: oneOf(item, 'status', STATUS_LOAN, where),
      slotKode: optionalText(item, 'slotKode', where)?.trim() || undefined,
      tanggalLunas: optionalIsoText(item, 'tanggalLunas', where),
      createdAt: toDate(item['createdAt'], where, 'createdAt'),
    };
  });

  const jaminan: Jaminan[] = asArray(raw, 'jaminan').map((item, index) => {
    const where = `Data jaminan #${index + 1}`;
    if (!isRecord(item)) fail(`${where}: bukan objek.`);
    const id = optionalPositiveInteger(item, 'id', where);
    if (id === undefined) {
      fail(`${where}: "id" wajib ada.`);
    }
    return {
      id,
      loanId: positiveInteger(item, 'loanId', where),
      jenis: oneOf(item, 'jenis', JENIS_JAMINAN, where),
      nama: text(item, 'nama', where),
      nomor: text(item, 'nomor', where),
      tanggalSk: isoText(item, 'tanggalSk', where),
      jenisBerkas: oneOf(item, 'jenisBerkas', JENIS_BERKAS, where),
    };
  });

  const slots: Slot[] = asArray(raw, 'slots').map((item, index) => {
    const where = `Data slot #${index + 1}`;
    if (!isRecord(item)) fail(`${where}: bukan objek.`);
    return {
      kode: text(item, 'kode', where),
      kabinet: optionalText(item, 'kabinet', where)?.trim() || undefined,
      laci: text(item, 'laci', where),
      rak: positiveInteger(item, 'rak', where),
      status: oneOf(item, 'status', STATUS_SLOT, where),
      loanId: optionalPositiveInteger(item, 'loanId', where),
      cif: optionalText(item, 'cif', where)?.trim() || undefined,
      occupiedAt: optionalDate(item, 'occupiedAt', where),
    };
  });

  const cifKeys = new Set<string>();
  for (const record of cif) {
    if (cifKeys.has(record.cif)) {
      fail(`CIF "${record.cif}" muncul lebih dari sekali di file backup.`);
    }
    cifKeys.add(record.cif);
  }

  const loansById = new Map<number, Loan>();
  const numberLoans = new Set<string>();
  for (const record of loans) {
    if (loansById.has(record.id!)) {
      fail(`Pinjaman dengan id ${record.id} muncul lebih dari sekali di file backup.`);
    }
    if (numberLoans.has(record.numberLoan)) {
      fail(`Nomor pinjaman "${record.numberLoan}" muncul lebih dari sekali di file backup.`);
    }
    loansById.set(record.id!, record);
    numberLoans.add(record.numberLoan);
  }

  const slotsByCode = new Map<string, Slot>();
  for (const record of slots) {
    if (slotsByCode.has(record.kode)) {
      fail(`Slot "${record.kode}" muncul lebih dari sekali di file backup.`);
    }
    slotsByCode.set(record.kode, record);
  }

  const activeSlotOwners = new Map<string, Loan>();
  for (const record of loans) {
    if (!cifKeys.has(record.cif)) {
      fail(`Pinjaman ${record.numberLoan} menunjuk CIF "${record.cif}" yang tidak ada di file.`);
    }
    if (record.slotKode) {
      const slot = slotsByCode.get(record.slotKode);
      if (!slot) {
        fail(
          `Pinjaman ${record.numberLoan} menunjuk slot "${record.slotKode}" yang tidak ada di file.`,
        );
      }
      if (record.status === 'AKTIF') {
        if (activeSlotOwners.has(record.slotKode)) {
          fail(`Slot "${record.slotKode}" dipakai lebih dari satu pinjaman aktif.`);
        }
        activeSlotOwners.set(record.slotKode, record);
        if (slot.status !== 'TERISI' || slot.loanId !== record.id) {
          fail(
            `Pinjaman aktif ${record.numberLoan} menunjuk slot "${record.slotKode}" yang tidak sinkron.`,
          );
        }
      }
    }
  }
  for (const record of jaminan) {
    if (!loansById.has(record.loanId)) {
      fail(
        `Jaminan "${record.nomor}" menunjuk pinjaman id ${record.loanId} yang tidak ada di file.`,
      );
    }
  }
  for (const record of slots) {
    if (record.status === 'TERISI') {
      if (record.loanId === undefined) {
        fail(`Slot "${record.kode}" berstatus TERISI tetapi tidak memiliki loanId.`);
      }
      const loan = loansById.get(record.loanId);
      if (!loan) {
        fail(`Slot "${record.kode}" menunjuk pinjaman id ${record.loanId} yang tidak ada di file.`);
      }
      if (loan.status !== 'AKTIF' || loan.slotKode !== record.kode) {
        fail(`Slot "${record.kode}" terisi oleh pinjaman ${loan.numberLoan} yang tidak sinkron.`);
      }
    } else if (record.loanId !== undefined) {
      fail(`Slot "${record.kode}" berstatus KOSONG tetapi masih menunjuk pinjaman.`);
    }
  }

  const rawAudit = raw['auditLogs'];
  let auditLogs: AuditLog[] = [];
  if (rawAudit !== undefined && rawAudit !== null) {
    if (!Array.isArray(rawAudit)) {
      fail('File backup tidak valid: bagian "auditLogs" harus berupa daftar.');
    }
    auditLogs = rawAudit.map((item, index) => {
      const where = `Riwayat aktivitas #${index + 1}`;
      if (!isRecord(item)) fail(`${where}: bukan objek.`);
      return {
        id: optionalPositiveInteger(item, 'id', where),
        action: oneOf(item, 'action', AUDIT_ACTIONS, where),
        loanId: optionalPositiveInteger(item, 'loanId', where),
        numberLoan: text(item, 'numberLoan', where),
        cif: text(item, 'cif', where),
        summary: text(item, 'summary', where),
        reason: optionalText(item, 'reason', where)?.trim() || undefined,
        createdAt: toDate(item['createdAt'], where, 'createdAt'),
      };
    });
  }

  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt,
    counts: {
      cif: cif.length,
      loans: loans.length,
      jaminan: jaminan.length,
      slots: slots.length,
    },
    cif,
    loans,
    jaminan,
    slots,
    ...(auditLogs.length > 0 ? { auditLogs } : {}),
  };
}
