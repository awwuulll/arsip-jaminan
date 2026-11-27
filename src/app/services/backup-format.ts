import { Cif, Jaminan, JenisBerkas, JenisJaminan, Loan, Slot, StatusLoan } from '../models';

export const BACKUP_VERSION = 1;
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
}

const JENIS_JAMINAN: JenisJaminan[] = ['SK 100', 'SK 80', 'SK Aktif', 'SK Taspen'];
const JENIS_BERKAS: JenisBerkas[] = ['ASLI', 'COPY'];
const STATUS_LOAN: StatusLoan[] = ['AKTIF', 'LUNAS'];
const STATUS_SLOT: Slot['status'][] = ['KOSONG', 'TERISI'];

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
  return value;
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
  if (typeof value !== 'number' || Number.isNaN(value)) {
    fail(`${where}: "${key}" harus berupa angka.`);
  }
  return value;
}

function optionalNumber(
  obj: Record<string, unknown>,
  key: string,
  where: string,
): number | undefined {
  const value = obj[key];
  if (value === undefined || value === null) return undefined;
  return number(obj, key, where);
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
  if (raw['app'] !== undefined && raw['app'] !== BACKUP_APP) {
    fail('File ini bukan backup aplikasi Arsip Jaminan.');
  }
  const version = raw['version'];
  if (version !== BACKUP_VERSION) {
    fail(
      `Versi backup ${String(version)} tidak didukung. Aplikasi ini memakai versi ${BACKUP_VERSION}.`,
    );
  }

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
    const id = optionalNumber(item, 'id', where);
    if (id === undefined) {
      fail(`${where}: "id" wajib ada supaya relasi jaminan tetap utuh.`);
    }
    return {
      id,
      cif: text(item, 'cif', where),
      numberLoan: text(item, 'numberLoan', where),
      namaKreditur: text(item, 'namaKreditur', where),
      tanggalPerjanjianKredit: text(item, 'tanggalPerjanjianKredit', where),
      nomorPerjanjianKredit: text(item, 'nomorPerjanjianKredit', where),
      plafon: number(item, 'plafon', where),
      status: oneOf(item, 'status', STATUS_LOAN, where),
      slotKode: optionalText(item, 'slotKode', where),
      tanggalLunas: optionalText(item, 'tanggalLunas', where),
      createdAt: toDate(item['createdAt'], where, 'createdAt'),
    };
  });

  const jaminan: Jaminan[] = asArray(raw, 'jaminan').map((item, index) => {
    const where = `Data jaminan #${index + 1}`;
    if (!isRecord(item)) fail(`${where}: bukan objek.`);
    const id = optionalNumber(item, 'id', where);
    if (id === undefined) {
      fail(`${where}: "id" wajib ada.`);
    }
    return {
      id,
      loanId: number(item, 'loanId', where),
      jenis: oneOf(item, 'jenis', JENIS_JAMINAN, where),
      nama: text(item, 'nama', where),
      nomor: text(item, 'nomor', where),
      tanggalSk: text(item, 'tanggalSk', where),
      jenisBerkas: oneOf(item, 'jenisBerkas', JENIS_BERKAS, where),
    };
  });

  const slots: Slot[] = asArray(raw, 'slots').map((item, index) => {
    const where = `Data slot #${index + 1}`;
    if (!isRecord(item)) fail(`${where}: bukan objek.`);
    return {
      kode: text(item, 'kode', where),
      laci: text(item, 'laci', where),
      rak: number(item, 'rak', where),
      status: oneOf(item, 'status', STATUS_SLOT, where),
      loanId: optionalNumber(item, 'loanId', where),
      cif: optionalText(item, 'cif', where),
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

  const loanIds = new Set<number>();
  for (const record of loans) {
    if (loanIds.has(record.id!)) {
      fail(`Pinjaman dengan id ${record.id} muncul lebih dari sekali di file backup.`);
    }
    loanIds.add(record.id!);
  }

  const slotCodes = new Set<string>();
  for (const record of slots) {
    if (slotCodes.has(record.kode)) {
      fail(`Slot "${record.kode}" muncul lebih dari sekali di file backup.`);
    }
    slotCodes.add(record.kode);
  }

  for (const record of loans) {
    if (!cifKeys.has(record.cif)) {
      fail(`Pinjaman ${record.numberLoan} menunjuk CIF "${record.cif}" yang tidak ada di file.`);
    }
    if (record.slotKode && !slotCodes.has(record.slotKode)) {
      fail(
        `Pinjaman ${record.numberLoan} menunjuk slot "${record.slotKode}" yang tidak ada di file.`,
      );
    }
  }
  for (const record of jaminan) {
    if (!loanIds.has(record.loanId)) {
      fail(
        `Jaminan "${record.nomor}" menunjuk pinjaman id ${record.loanId} yang tidak ada di file.`,
      );
    }
  }
  for (const record of slots) {
    if (record.loanId !== undefined && !loanIds.has(record.loanId)) {
      fail(`Slot "${record.kode}" menunjuk pinjaman id ${record.loanId} yang tidak ada di file.`);
    }
  }

  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: optionalText(raw, 'exportedAt', 'Header backup') ?? new Date().toISOString(),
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
  };
}
