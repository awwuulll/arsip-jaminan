import { Injectable } from '@angular/core';
import { db } from '../db/app.db';
import { BACKUP_APP, BACKUP_VERSION, BackupCounts, BackupData, parseBackup } from './backup-format';
import { XLSX_MIME_TYPE, serializeBackupXlsx } from './backup-xlsx';

const LAST_BACKUP_KEY = 'arsip-jaminan:last-backup-at';

@Injectable({ providedIn: 'root' })
export class BackupService {
  /** Jumlah record per tabel, dipakai untuk ringkasan di halaman backup. */
  async summary(): Promise<BackupCounts> {
    return db.transaction('r', db.cif, db.loans, db.jaminan, db.slots, async () => {
      const [cif, loans, jaminan, slots] = await Promise.all([
        db.cif.count(),
        db.loans.count(),
        db.jaminan.count(),
        db.slots.count(),
      ]);
      return { cif, loans, jaminan, slots };
    });
  }

  /** Seluruh isi database dalam bentuk objek siap disimpan sebagai JSON. */
  async snapshot(): Promise<BackupData> {
    return db.transaction('r', db.cif, db.loans, db.jaminan, db.slots, db.auditLogs, async () => {
      const [cif, loans, jaminan, slots, auditLogs] = await Promise.all([
        db.cif.toArray(),
        db.loans.toArray(),
        db.jaminan.toArray(),
        db.slots.toArray(),
        db.auditLogs.toArray(),
      ]);
      return {
        app: BACKUP_APP,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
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
        auditLogs,
      };
    });
  }

  /** Unduh seluruh data sebagai file JSON dan catat waktu backup terakhir. */
  async downloadBackup(prefix = 'arsip-jaminan'): Promise<BackupCounts> {
    const data = await this.snapshot();
    this.download(data, prefix);
    this.rememberLastBackup(data.exportedAt);
    return data.counts;
  }

  /** Unduh seluruh data sebagai file Excel (.xlsx) dan catat waktu backup terakhir. */
  async downloadBackupXlsx(prefix = 'arsip-jaminan'): Promise<BackupCounts> {
    const data = await this.snapshot();
    const bytes = await serializeBackupXlsx(data);
    this.downloadBlob(
      new Blob([bytes as BlobPart], { type: XLSX_MIME_TYPE }),
      `${prefix}-${this.stamp(new Date())}.xlsx`,
    );
    this.rememberLastBackup(data.exportedAt);
    return data.counts;
  }

  /** Salinan data yang sekarang, diunduh otomatis sebelum impor menimpa database. */
  async downloadSafetyCopy(): Promise<void> {
    this.download(await this.snapshot(), 'arsip-jaminan-sebelum-restore');
  }

  /** Baca sekaligus validasi file backup sebelum ada data yang dihapus. */
  async readFile(file: File): Promise<BackupData> {
    return parseBackup(await file.text());
  }

  /** Ganti seluruh isi database dengan data backup yang sudah lolos validasi. */
  async applyImport(data: BackupData): Promise<BackupCounts> {
    await db.transaction(
      'rw',
      db.cif,
      db.loans,
      db.jaminan,
      db.slots,
      db.auditLogs,
      async () => {
        await Promise.all([
          db.cif.clear(),
          db.loans.clear(),
          db.jaminan.clear(),
          db.slots.clear(),
          db.auditLogs.clear(),
        ]);
        await db.cif.bulkAdd(data.cif);
        await db.loans.bulkAdd(data.loans);
        await db.jaminan.bulkAdd(data.jaminan);
        await db.slots.bulkAdd(data.slots);
        if (data.auditLogs?.length) {
          await db.auditLogs.bulkAdd(data.auditLogs);
        }
      },
    );
    return data.counts;
  }

  /** Waktu backup terakhir yang tercatat di browser ini, atau null. */
  lastBackupAt(): string | null {
    try {
      return localStorage.getItem(LAST_BACKUP_KEY);
    } catch {
      return null;
    }
  }

  private rememberLastBackup(iso: string): void {
    try {
      localStorage.setItem(LAST_BACKUP_KEY, iso);
    } catch {
      // Mode privat: gagal menyimpan penanda bukan alasan menggagalkan backup.
    }
  }

  private download(data: BackupData, prefix: string): void {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    this.downloadBlob(blob, `${prefix}-${this.stamp(new Date())}.json`);
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private stamp(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return (
      `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
      `-${pad(date.getHours())}${pad(date.getMinutes())}`
    );
  }
}
