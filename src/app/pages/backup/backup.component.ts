import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { BackupCounts } from '../../services/backup-format';
import { BackupService } from '../../services/backup.service';
import { errorMessage } from '../../utils/error-message';

@Component({
  selector: 'app-backup',
  imports: [MatButtonModule, MatIconModule, MatSnackBarModule],
  template: `
    <h2>Backup &amp; Restore</h2>

    <div class="notice">
      <strong>Penting:</strong> seluruh data arsip hanya tersimpan di browser ini (IndexedDB).
      Menghapus data situs, memakai mode privat, atau berganti browser akan menghilangkan arsip.
      Unduh backup secara berkala.
    </div>

    <div class="cards">
      <div class="card">
        <h4>CIF</h4>
        <p>{{ counts()?.cif ?? 0 }}</p>
      </div>
      <div class="card">
        <h4>Pinjaman</h4>
        <p>{{ counts()?.loans ?? 0 }}</p>
      </div>
      <div class="card">
        <h4>Jaminan</h4>
        <p>{{ counts()?.jaminan ?? 0 }}</p>
      </div>
      <div class="card">
        <h4>Slot</h4>
        <p>{{ counts()?.slots ?? 0 }}</p>
      </div>
    </div>

    <section class="panel">
      <h3>Unduh backup</h3>
      <p>Seluruh CIF, pinjaman, jaminan, dan slot disimpan ke satu file JSON.</p>
      <button mat-raised-button color="primary" (click)="unduh()" [disabled]="busy()">
        <mat-icon>download</mat-icon> Unduh backup
      </button>
      <p class="muted">Backup terakhir: {{ lastBackupLabel() }}</p>
    </section>

    <section class="panel">
      <h3>Pulihkan dari file</h3>
      <p>
        Data yang ada sekarang akan <strong>diganti seluruhnya</strong> oleh isi file backup.
        Sebelum itu, data lama otomatis diunduh sebagai salinan pengaman.
      </p>
      <input
        #fileInput
        type="file"
        accept=".json,application/json"
        hidden
        (change)="onFile($event)"
      />
      <button mat-stroked-button color="warn" (click)="fileInput.click()" [disabled]="busy()">
        <mat-icon>upload</mat-icon> Pilih file backup…
      </button>
    </section>
  `,
  styles: [
    `
      .notice {
        background: var(--mat-sys-tertiary-container);
        color: var(--mat-sys-on-tertiary-container);
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 8px;
        padding: 12px 16px;
        margin-bottom: 20px;
        line-height: 1.5;
      }
      .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: 16px;
        margin-bottom: 24px;
      }
      .card {
        background: var(--mat-sys-surface-container);
        color: var(--mat-sys-on-surface);
        border-radius: 12px;
        padding: 20px;
        box-shadow: var(--mat-sys-level1);
      }
      .card h4 {
        margin: 0 0 8px;
        color: var(--mat-sys-on-surface-variant);
        font-weight: 500;
      }
      .card p {
        margin: 0;
        font-size: 32px;
        font-weight: 700;
        color: var(--mat-sys-primary);
      }
      .panel {
        margin-bottom: 28px;
      }
      .panel h3 {
        margin-bottom: 4px;
      }
      .panel p {
        max-width: 640px;
        line-height: 1.5;
      }
      .muted {
        color: var(--mat-sys-on-surface-variant);
        font-size: 13px;
      }
    `,
  ],
})
export class BackupComponent implements OnInit {
  private backupSvc = inject(BackupService);
  private snack = inject(MatSnackBar);
  private formatter = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  counts = signal<BackupCounts | null>(null);
  lastBackupLabel = signal('belum pernah');
  busy = signal(false);

  async ngOnInit(): Promise<void> {
    this.counts.set(await this.backupSvc.summary());
    this.syncLastBackup();
  }

  async unduh(): Promise<void> {
    this.busy.set(true);
    try {
      const counts = await this.backupSvc.downloadBackup();
      this.syncLastBackup();
      this.snack.open(
        `Backup terunduh: ${counts.cif} CIF, ${counts.loans} pinjaman, ${counts.jaminan} jaminan.`,
        'OK',
        { duration: 4000 },
      );
    } catch (error: unknown) {
      this.snack.open(errorMessage(error), 'OK', { duration: 5000 });
    } finally {
      this.busy.set(false);
    }
  }

  async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.busy.set(true);
    try {
      const data = await this.backupSvc.readFile(file);
      const counts = data.counts;
      const confirmed = confirm(
        `Ganti seluruh data dengan isi "${file.name}"?\n\n` +
          `CIF: ${counts.cif}\nPinjaman: ${counts.loans}\n` +
          `Jaminan: ${counts.jaminan}\nSlot: ${counts.slots}\n\n` +
          'Data yang sekarang akan diunduh dulu sebagai salinan pengaman.',
      );
      if (!confirmed) return;

      await this.backupSvc.downloadSafetyCopy();
      await this.backupSvc.applyImport(data);
      this.counts.set(await this.backupSvc.summary());
      this.snack.open('Data berhasil dipulihkan dari file backup.', 'OK', { duration: 5000 });
    } catch (error: unknown) {
      this.snack.open(errorMessage(error), 'OK', { duration: 6000 });
    } finally {
      input.value = '';
      this.busy.set(false);
    }
  }

  private syncLastBackup(): void {
    const iso = this.backupSvc.lastBackupAt();
    const date = iso ? new Date(iso) : null;
    this.lastBackupLabel.set(
      date && !Number.isNaN(date.getTime()) ? this.formatter.format(date) : 'belum pernah',
    );
  }
}
