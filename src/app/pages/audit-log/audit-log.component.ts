import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { AuditAction, AuditLog } from '../../models';
import { AuditService } from '../../services/audit.service';
import { errorMessage } from '../../utils/error-message';

type ActionFilter = 'SEMUA' | AuditAction;

const ACTION_LABELS: Record<AuditAction, string> = {
  INPUT: 'Input Berkas',
  EDIT: 'Edit Data',
  PINDAH_LACI: 'Pindah Laci',
  LUNAS: 'Pelunasan',
  HAPUS: 'Hapus Berkas',
};

@Component({
  selector: 'app-audit-log',
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } }],
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  template: `
    <div class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Riwayat Aktivitas</h1>
          <p class="page-subtitle">
            Catatan audit lokal untuk setiap berkas yang masuk, diubah, dipindah laci, dilunasi,
            atau dihapus.
          </p>
        </div>
        <button matButton="outlined" type="button" (click)="refresh()">
          <mat-icon>refresh</mat-icon>
          Muat Ulang
        </button>
      </div>

      @if (error()) {
        <div class="m3-callout error">
          <div class="m3-callout-body">
            <mat-icon>error_outline</mat-icon>
            <span>{{ error() }}</span>
          </div>
        </div>
      }

      <section class="m3-card filter-bar">
        <mat-form-field class="search-field" subscriptSizing="dynamic">
          <mat-icon matPrefix>search</mat-icon>
          <mat-label>Cari no. pinjaman, CIF, ringkasan, atau alasan</mat-label>
          <input
            matInput
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
            placeholder="Mis. L-2026-001, C-101, atau pindah laci"
          />
          @if (query()) {
            <button
              matIconButton
              matSuffix
              type="button"
              aria-label="Hapus pencarian"
              (click)="query.set('')"
            >
              <mat-icon>close</mat-icon>
            </button>
          }
        </mat-form-field>

        <mat-chip-listbox
          aria-label="Filter jenis aktivitas"
          [value]="actionFilter()"
          (change)="onFilterChange($event.value)"
        >
          <mat-chip-option value="SEMUA">Semua ({{ logs().length }})</mat-chip-option>
          <mat-chip-option value="INPUT">
            <span class="chip-dot dot-input"></span>Input
          </mat-chip-option>
          <mat-chip-option value="EDIT">
            <span class="chip-dot dot-edit"></span>Edit
          </mat-chip-option>
          <mat-chip-option value="PINDAH_LACI">
            <span class="chip-dot dot-pindah"></span>Pindah Laci
          </mat-chip-option>
          <mat-chip-option value="LUNAS">
            <span class="chip-dot dot-lunas"></span>Lunas
          </mat-chip-option>
          <mat-chip-option value="HAPUS">
            <span class="chip-dot dot-hapus"></span>Hapus
          </mat-chip-option>
        </mat-chip-listbox>
      </section>

      @if (loading()) {
        <div class="m3-card-elevated loading-card">
          <mat-progress-bar mode="indeterminate" />
          <p class="muted-text">Memuat riwayat aktivitas…</p>
        </div>
      } @else if (filteredLogs().length === 0) {
        <div class="m3-card-elevated empty-state">
          <span class="empty-icon">
            <mat-icon>history</mat-icon>
          </span>
          <h3>Belum ada riwayat aktivitas</h3>
          <p>
            Setiap penambahan, perubahan, perpindahan laci, pelunasan, atau penghapusan berkas akan
            otomatis tercatat di sini.
          </p>
        </div>
      } @else {
        <div class="m3-card-elevated log-list">
          @for (log of visibleLogs(); track log.id ?? log.createdAt) {
            <div class="log-item">
              <div class="log-head">
                <div class="log-badges">
                  <span
                    class="status-badge action-badge"
                    [class.badge-input]="log.action === 'INPUT'"
                    [class.badge-edit]="log.action === 'EDIT'"
                    [class.badge-pindah]="log.action === 'PINDAH_LACI'"
                    [class.badge-lunas]="log.action === 'LUNAS'"
                    [class.badge-hapus]="log.action === 'HAPUS'"
                  >
                    {{ actionLabel(log.action) }}
                  </span>
                  @if (log.loanId && log.action !== 'HAPUS') {
                    <a class="loan-link" [routerLink]="['/loans', log.loanId]">
                      {{ log.numberLoan }}
                    </a>
                  } @else {
                    <strong>{{ log.numberLoan }}</strong>
                  }
                  <span class="muted-text">· CIF {{ log.cif }}</span>
                </div>
                <small class="muted-text">{{ log.createdAt | date: 'dd MMM yyyy HH:mm' }}</small>
              </div>
              <p class="log-summary">{{ log.summary }}</p>
              @if (log.reason) {
                <p class="log-reason">Catatan: {{ log.reason }}</p>
              }
            </div>
          }
          @if (filteredLogs().length > visibleLogs().length) {
            <div class="more-row muted-text">
              Menampilkan {{ visibleLogs().length }} dari {{ filteredLogs().length }} aktivitas
              terbaru.
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .filter-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 20px;
      }
      .search-field {
        flex: 1 1 280px;
        max-width: 440px;
      }
      .loading-card {
        overflow: hidden;
      }
      .loading-card p {
        margin: 16px 20px;
      }
      .log-list {
        padding: 8px 20px;
      }
      .log-item {
        padding: 14px 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      .log-item:last-child {
        border-bottom: none;
      }
      .log-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 6px;
      }
      .log-badges {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .loan-link {
        color: var(--mat-sys-primary);
        font-weight: 600;
        text-decoration: none;
      }
      .loan-link:hover {
        text-decoration: underline;
      }
      .log-summary {
        margin: 0;
        font: var(--mat-sys-body-medium);
      }
      .log-reason {
        margin: 4px 0 0;
        font: var(--mat-sys-body-small);
        color: var(--mat-sys-on-surface-variant);
        font-style: italic;
      }
      .chip-dot {
        display: inline-block;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        margin-right: 6px;
        vertical-align: middle;
      }
      .dot-input {
        background: #059669;
      }
      .dot-edit {
        background: #2563eb;
      }
      .dot-pindah {
        background: #7c3aed;
      }
      .dot-lunas {
        background: #d97706;
      }
      .dot-hapus {
        background: #dc2626;
      }
      .action-badge {
        border: 1px solid transparent;
        font-weight: 700;
      }
      .badge-input {
        background: #ecfdf5;
        color: #047857;
        border-color: #a7f3d0;
      }
      .badge-edit {
        background: #eff6ff;
        color: #1d4ed8;
        border-color: #bfdbfe;
      }
      .badge-pindah {
        background: #f5f3ff;
        color: #6d28d9;
        border-color: #ddd6fe;
      }
      .badge-lunas {
        background: #fffbeb;
        color: #b45309;
        border-color: #fde68a;
      }
      .badge-hapus {
        background: #fef2f2;
        color: #b91c1c;
        border-color: #fecaca;
      }
      .more-row {
        padding: 14px 0 6px;
        text-align: center;
        font: var(--mat-sys-body-small);
      }
    `,
  ],
})
export class AuditLogComponent implements OnInit {
  private auditSvc = inject(AuditService);

  logs = signal<AuditLog[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  query = signal('');
  actionFilter = signal<ActionFilter>('SEMUA');

  filteredLogs = computed(() => {
    const q = this.query().trim().toLowerCase();
    const action = this.actionFilter();
    return this.logs().filter((log) => {
      if (action !== 'SEMUA' && log.action !== action) return false;
      if (!q) return true;
      const hay = [log.numberLoan, log.cif, log.summary, log.reason ?? ''].join(' ').toLowerCase();
      return hay.includes(q);
    });
  });

  visibleLogs = computed(() => this.filteredLogs().slice(0, 100));

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  onFilterChange(value: ActionFilter | undefined): void {
    this.actionFilter.set(value ?? 'SEMUA');
  }

  actionLabel(action: AuditAction): string {
    return ACTION_LABELS[action] ?? action;
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.logs.set(await this.auditSvc.getAll());
    } catch (err: unknown) {
      this.error.set(errorMessage(err, 'Gagal memuat riwayat aktivitas.'));
    } finally {
      this.loading.set(false);
    }
  }
}
