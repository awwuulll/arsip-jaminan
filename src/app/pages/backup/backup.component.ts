import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ConfirmDialogComponent } from '../../components/confirm-dialog/confirm-dialog.component';
import { BackupCounts } from '../../services/backup-format';
import { BackupService } from '../../services/backup.service';
import { errorMessage } from '../../utils/error-message';

@Component({
  selector: 'app-backup',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
    MatSnackBarModule,
  ],
  template: `
    <div class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Backup &amp; Restore</h1>
          <p class="page-subtitle">
            Ekspor seluruh arsip ke file JSON atau XLSX, atau pulihkan database dari salinan cadangan JSON.
          </p>
        </div>
      </div>

      <div class="m3-callout">
        <div class="m3-callout-body">
          <mat-icon>cloud_done</mat-icon>
          <span>
            <strong>Penyimpanan Cloud Firestore:</strong> seluruh data arsip tersimpan terpusat di
            Cloud Firestore. Anda tetap disarankan mengunduh backup JSON/XLSX secara berkala. File
            backup JSON versi lama dari IndexedDB juga dapat dipulihkan langsung di halaman ini oleh
            Admin.
          </span>
        </div>
      </div>

      <div class="cards">
        <div class="card">
          <h4>CIF</h4>
          <p class="tabular-nums">{{ counts()?.cif ?? 0 }}</p>
        </div>
        <div class="card">
          <h4>Pinjaman</h4>
          <p class="tabular-nums">{{ counts()?.loans ?? 0 }}</p>
        </div>
        <div class="card">
          <h4>Jaminan</h4>
          <p class="tabular-nums">{{ counts()?.jaminan ?? 0 }}</p>
        </div>
        <div class="card">
          <h4>Slot</h4>
          <p class="tabular-nums">{{ counts()?.slots ?? 0 }}</p>
        </div>
      </div>

      @if (busy()) {
        <mat-progress-bar mode="indeterminate" class="busy-bar" />
      }

      <div class="action-grid">
        <section class="m3-card-elevated panel-card">
          <div class="panel-icon">
            <mat-icon>download</mat-icon>
          </div>
          <h2 class="section-title">Unduh backup</h2>
          <p class="panel-desc">
            Pilih format <strong>JSON</strong> (bisa dipulihkan kembali lewat menu Restore) atau
            <strong>XLSX</strong> (Excel, dengan sheet terpisah untuk arsip &amp; laporan).
          </p>
          <div class="panel-actions">
            <button matButton="filled" type="button" (click)="unduh()" [disabled]="busy()">
              <mat-icon>download</mat-icon> Unduh JSON
            </button>
            <button matButton="outlined" type="button" (click)="unduhXlsx()" [disabled]="busy()">
              <mat-icon>table_view</mat-icon> Unduh XLSX
            </button>
          </div>
          <p class="muted">Backup terakhir: {{ lastBackupLabel() }}</p>
        </section>

        <section class="m3-card-elevated panel-card">
          <div class="panel-icon warn">
            <mat-icon>upload</mat-icon>
          </div>
          <h2 class="section-title">Pulihkan dari file</h2>
          <p class="panel-desc">
            Data yang ada sekarang akan <strong>diganti seluruhnya</strong> oleh isi file backup.
            Sebelum menimpa, data lama otomatis diunduh sebagai salinan pengaman.
          </p>
          <input
            #fileInput
            type="file"
            accept=".json,application/json"
            hidden
            (change)="onFile($event)"
          />
          <div class="panel-actions">
            <button
              matButton="outlined"
              class="warn-outline"
              type="button"
              (click)="fileInput.click()"
              [disabled]="busy()"
            >
              <mat-icon>upload</mat-icon> Pilih file backup…
            </button>
          </div>
        </section>
      </div>
    </div>
  `,
  styles: [
    `
      .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 16px;
        margin-bottom: 24px;
      }
      .card {
        background: var(--mat-sys-surface-container-low);
        color: var(--mat-sys-on-surface);
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 16px;
        padding: 18px 20px;
      }
      .card h4 {
        margin: 0 0 8px;
        font: var(--mat-sys-label-large);
        color: var(--mat-sys-on-surface-variant);
      }
      .card p {
        margin: 0;
        font: var(--mat-sys-headline-medium);
        font-weight: 700;
        color: var(--mat-sys-primary);
      }
      .busy-bar {
        margin-bottom: 16px;
      }
      .action-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 20px;
      }
      .panel-card {
        padding: 24px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .panel-card .section-title {
        margin: 0;
      }
      .panel-icon {
        width: 44px;
        height: 44px;
        border-radius: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--mat-sys-primary-container);
        color: var(--mat-sys-on-primary-container);
      }
      .panel-icon.warn {
        background: var(--mat-sys-error-container);
        color: var(--mat-sys-on-error-container);
      }
      .panel-desc {
        margin: 0;
        color: var(--mat-sys-on-surface-variant);
        line-height: 1.5;
      }
      .panel-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 4px;
      }
      .warn-outline {
        --mat-button-outlined-label-text-color: var(--mat-sys-error);
        --mat-button-outlined-outline-color: var(--mat-sys-error);
      }
      .muted {
        margin: 4px 0 0;
        color: var(--mat-sys-on-surface-variant);
        font: var(--mat-sys-body-small);
      }
    `,
  ],
})
export class BackupComponent implements OnInit {
  private backupSvc = inject(BackupService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private formatter = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  counts = signal<BackupCounts | null>(null);
  lastBackupLabel = signal('belum pernah');
  busy = signal(false);

  async ngOnInit(): Promise<void> {
    try {
      this.counts.set(await this.backupSvc.summary());
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal membaca ringkasan database.'), 'OK', {
        duration: 5000,
      });
    }
    this.syncLastBackup();
  }

  async unduh(): Promise<void> {
    this.busy.set(true);
    try {
      const counts = await this.backupSvc.downloadBackup();
      this.syncLastBackup();
      this.snack.open(
        `Backup JSON terunduh: ${counts.cif} CIF, ${counts.loans} pinjaman, ${counts.jaminan} jaminan.`,
        'OK',
        { duration: 4000 },
      );
    } catch (error: unknown) {
      this.snack.open(errorMessage(error), 'OK', { duration: 5000 });
    } finally {
      this.busy.set(false);
    }
  }

  async unduhXlsx(): Promise<void> {
    this.busy.set(true);
    try {
      const counts = await this.backupSvc.downloadBackupXlsx();
      this.syncLastBackup();
      this.snack.open(
        `Backup XLSX terunduh: ${counts.cif} CIF, ${counts.loans} pinjaman, ${counts.jaminan} jaminan.`,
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
      const confirmed = await firstValueFrom(
        this.dialog
          .open(ConfirmDialogComponent, {
            width: '440px',
            data: {
              title: 'Pulihkan Data dari Backup',
              message: `Seluruh data saat ini akan diganti dengan isi file "${file.name}". Data lama akan otomatis diunduh dulu sebagai salinan pengaman.`,
              details: [
                `CIF: ${counts.cif}`,
                `Pinjaman: ${counts.loans}`,
                `Jaminan: ${counts.jaminan}`,
                `Slot: ${counts.slots}`,
              ],
              confirmLabel: 'Ya, Pulihkan Data',
              tone: 'warn' as const,
              icon: 'warning',
            },
          })
          .afterClosed(),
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
