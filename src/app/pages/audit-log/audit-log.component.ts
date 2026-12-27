import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import * as XLSX from 'xlsx';
import { AuditAction, AuditLog } from '../../models';
import { AuditService } from '../../services/audit.service';
import { downloadCsv } from '../../utils/csv';
import { errorMessage } from '../../utils/error-message';

type ActionFilter = 'SEMUA' | AuditAction;

const ACTION_LABELS: Record<AuditAction, string> = {
  INPUT: 'Input Berkas',
  EDIT: 'Edit Data',
  PINDAH_LACI: 'Pindah Laci',
  LUNAS: 'Pelunasan',
  HAPUS: 'Hapus Berkas',
  PINJAM: 'Peminjaman',
  KEMBALI: 'Pengembalian',
};

@Component({
  selector: 'app-audit-log',
  providers: [
    provideNativeDateAdapter(),
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } },
  ],
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatChipsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
  ],
  template: `
    <div class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Riwayat Aktivitas</h1>
          <p class="page-subtitle">
            Catatan audit Cloud Firestore untuk setiap berkas yang masuk, diubah, dipindah laci,
            dipinjam, dikembalikan, dilunasi, atau dihapus.
          </p>
        </div>
        <div class="header-actions">
          <button
            matButton="outlined"
            type="button"
            [disabled]="filteredLogs().length === 0"
            (click)="exportCsv()"
          >
            <mat-icon>download</mat-icon>
            Export CSV
          </button>
          <button
            matButton="outlined"
            type="button"
            [disabled]="filteredLogs().length === 0"
            (click)="exportExcel()"
          >
            <mat-icon>table_view</mat-icon>
            Export Excel
          </button>
          <button matButton="outlined" type="button" (click)="refresh()">
            <mat-icon>refresh</mat-icon>
            Muat Ulang
          </button>
        </div>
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
        <div class="filter-controls">
          <mat-form-field class="search-field" subscriptSizing="dynamic">
            <mat-icon matPrefix>search</mat-icon>
            <mat-label>Cari no. pinjaman, CIF, petugas, ringkasan, atau alasan</mat-label>
            <input
              matInput
              [ngModel]="query()"
              (ngModelChange)="query.set($event)"
              placeholder="Mis. L-2026-001, C-101, atau nama petugas"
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

          <mat-form-field class="actor-field" subscriptSizing="dynamic">
            <mat-label>Petugas Pelaku</mat-label>
            <mat-select [ngModel]="actorFilter()" (ngModelChange)="actorFilter.set($event)">
              <mat-option value="SEMUA">Semua Petugas</mat-option>
              @for (a of actorOptions(); track a.email) {
                <mat-option [value]="a.email">{{ a.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field class="date-field" subscriptSizing="dynamic">
            <mat-label>Dari Tanggal</mat-label>
            <input
              matInput
              [matDatepicker]="dpFrom"
              [ngModel]="dateFrom()"
              (ngModelChange)="dateFrom.set($event)"
            />
            <mat-datepicker-toggle matIconSuffix [for]="dpFrom" />
            <mat-datepicker #dpFrom />
          </mat-form-field>

          <mat-form-field class="date-field" subscriptSizing="dynamic">
            <mat-label>Sampai Tanggal</mat-label>
            <input
              matInput
              [matDatepicker]="dpTo"
              [ngModel]="dateTo()"
              (ngModelChange)="dateTo.set($event)"
            />
            <mat-datepicker-toggle matIconSuffix [for]="dpTo" />
            <mat-datepicker #dpTo />
          </mat-form-field>

          @if (hasFilters()) {
            <button matButton="text" type="button" (click)="resetFilters()">Reset Filter</button>
          }
        </div>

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
          <mat-chip-option value="PINJAM">
            <span class="chip-dot dot-pinjam"></span>Pinjam
          </mat-chip-option>
          <mat-chip-option value="KEMBALI">
            <span class="chip-dot dot-kembali"></span>Kembali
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
          <p>Tidak ada catatan yang cocok dengan filter saat ini.</p>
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
                    [class.badge-pinjam]="log.action === 'PINJAM'"
                    [class.badge-kembali]="log.action === 'KEMBALI'"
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
              <div class="log-meta-row">
                <span class="actor-pill">
                  <mat-icon>person</mat-icon>
                  <span>
                    {{ actorDisplay(log) }}
                  </span>
                </span>
                @if (log.reason) {
                  <span class="log-reason">Catatan: {{ log.reason }}</span>
                }
              </div>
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
      .header-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .filter-bar {
        display: flex;
        flex-direction: column;
        gap: 14px;
        margin-bottom: 20px;
      }
      .filter-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
      }
      .search-field {
        flex: 1 1 260px;
      }
      .actor-field {
        flex: 0 1 220px;
      }
      .date-field {
        flex: 0 1 165px;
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
      .log-meta-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin-top: 6px;
      }
      .actor-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 999px;
        background: #f1f5f9;
        color: var(--ink-muted);
        font-size: 0.74rem;
        font-weight: 500;
      }
      .actor-pill mat-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }
      .log-reason {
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
      .dot-input { background: #059669; }
      .dot-edit { background: #2563eb; }
      .dot-pindah { background: #7c3aed; }
      .dot-pinjam { background: #4f46e5; }
      .dot-kembali { background: #0d9488; }
      .dot-lunas { background: #d97706; }
      .dot-hapus { background: #dc2626; }
      .action-badge {
        border: 1px solid transparent;
        font-weight: 700;
      }
      .badge-input { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
      .badge-edit { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
      .badge-pindah { background: #f5f3ff; color: #6d28d9; border-color: #ddd6fe; }
      .badge-pinjam { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; }
      .badge-kembali { background: #f0fdfa; color: #0f766e; border-color: #99f6e4; }
      .badge-lunas { background: #fffbeb; color: #b45309; border-color: #fde68a; }
      .badge-hapus { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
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
  actorFilter = signal<string>('SEMUA');
  dateFrom = signal<Date | null>(null);
  dateTo = signal<Date | null>(null);

  actorOptions = computed(() => {
    const map = new Map<string, string>();
    for (const log of this.logs()) {
      const email = log.actorEmail?.trim().toLowerCase();
      if (!email) continue;
      if (!map.has(email)) {
        map.set(email, log.actorName ? `${log.actorName} (${email})` : email);
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'id-ID'))
      .map(([email, label]) => ({ email, label }));
  });

  hasFilters = computed(
    () =>
      this.actionFilter() !== 'SEMUA' ||
      this.actorFilter() !== 'SEMUA' ||
      !!this.dateFrom() ||
      !!this.dateTo() ||
      !!this.query().trim(),
  );

  filteredLogs = computed(() => {
    const q = this.query().trim().toLowerCase();
    const action = this.actionFilter();
    const actor = this.actorFilter();
    const from = this.dateFrom();
    const to = this.dateTo();
    const fromMs = from ? new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime() : null;
    const toMs = to
      ? new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999).getTime()
      : null;

    return this.logs().filter((log) => {
      if (action !== 'SEMUA' && log.action !== action) return false;
      if (actor !== 'SEMUA' && (log.actorEmail ?? '').toLowerCase() !== actor) return false;
      if (fromMs !== null || toMs !== null) {
        const ts = new Date(log.createdAt).getTime();
        if (fromMs !== null && ts < fromMs) return false;
        if (toMs !== null && ts > toMs) return false;
      }
      if (!q) return true;
      const hay = [
        log.numberLoan,
        log.cif,
        log.summary,
        log.reason ?? '',
        log.actorName ?? '',
        log.actorEmail ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  });

  visibleLogs = computed(() => this.filteredLogs().slice(0, 150));

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  onFilterChange(value: ActionFilter | undefined): void {
    this.actionFilter.set(value ?? 'SEMUA');
  }

  resetFilters(): void {
    this.query.set('');
    this.actionFilter.set('SEMUA');
    this.actorFilter.set('SEMUA');
    this.dateFrom.set(null);
    this.dateTo.set(null);
  }

  actionLabel(action: AuditAction): string {
    return ACTION_LABELS[action] ?? action;
  }

  actorDisplay(log: AuditLog): string {
    if (log.actorName && log.actorEmail && log.actorName !== log.actorEmail) {
      return `${log.actorName} (${log.actorEmail})`;
    }
    return log.actorName || log.actorEmail || 'Petugas tidak diketahui';
  }

  exportCsv(): void {
    const rows = this.filteredLogs();
    if (rows.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const headers = [
      'Waktu',
      'Aktivitas',
      'No. Pinjaman',
      'CIF',
      'Petugas',
      'Email Petugas',
      'Ringkasan',
      'Catatan',
    ];
    const data = rows.map((r) => [
      new Date(r.createdAt).toLocaleString('id-ID'),
      this.actionLabel(r.action),
      r.numberLoan,
      r.cif,
      r.actorName ?? '',
      r.actorEmail ?? '',
      r.summary,
      r.reason ?? '',
    ]);
    downloadCsv(`riwayat-aktivitas-${today}.csv`, headers, data);
  }

  exportExcel(): void {
    const rows = this.filteredLogs();
    if (rows.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const sheetRows = rows.map((r) => ({
      Waktu: new Date(r.createdAt).toLocaleString('id-ID'),
      Aktivitas: this.actionLabel(r.action),
      'No. Pinjaman': r.numberLoan,
      CIF: r.cif,
      Petugas: r.actorName ?? '',
      'Email Petugas': r.actorEmail ?? '',
      Ringkasan: r.summary,
      Catatan: r.reason ?? '',
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Aktivitas');
    XLSX.writeFile(wb, `riwayat-aktivitas-${today}.xlsx`);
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
