import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import {
  LoanDetailDialogComponent,
  LoanDetailDialogData,
} from '../../components/loan-detail-dialog/loan-detail-dialog.component';
import { Cif, Loan } from '../../models';
import { CifService } from '../../services/cif.service';
import { LoanService } from '../../services/loan.service';
import { errorMessage } from '../../utils/error-message';

interface CifGroup {
  cif: Cif;
  loans: Loan[];
  activeCount: number;
  settledCount: number;
  totalPlafonAktif: number;
  totalPlafonSemua: number;
}

@Component({
  selector: 'app-cif-list',
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } }],
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  template: `
    <div class="page-shell cif-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Daftar Nasabah (CIF)</h1>
          <p class="page-subtitle">
            Lihat seluruh nasabah beserta daftar berkas pinjaman, total plafon, dan lokasi laci
            penyimpanannya.
          </p>
        </div>
        <button matButton="outlined" type="button" (click)="refresh()">
          <mat-icon>refresh</mat-icon>
          Muat Ulang
        </button>
      </div>

      <div class="kpi-row">
        <div class="kpi-card">
          <span class="kpi-label">Total Nasabah (CIF)</span>
          <strong class="kpi-value">{{ groups().length }}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Total Berkas Aktif</span>
          <strong class="kpi-value">{{ totalAktif() }}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Total Plafon Aktif</span>
          <strong class="kpi-value kpi-money">
            {{ totalPlafonAktif() | currency: 'IDR' : 'symbol' : '1.0-0' }}
          </strong>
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
        <mat-form-field class="search-field" subscriptSizing="dynamic">
          <mat-icon matPrefix>search</mat-icon>
          <mat-label>Cari nomor CIF, nama nasabah, nomor pinjaman, atau slot</mat-label>
          <input
            matInput
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
            placeholder="Mis. 00498451, Ramlan, atau FC1-L1-1"
          />
          @if (query()) {
            <button matIconButton matSuffix type="button" (click)="query.set('')">
              <mat-icon>close</mat-icon>
            </button>
          }
        </mat-form-field>
      </section>

      @if (loading()) {
        <div class="m3-card-elevated loading-card">
          <mat-progress-bar mode="indeterminate" />
          <p class="muted-text">Memuat daftar nasabah dan pinjamannya…</p>
        </div>
      } @else if (filteredGroups().length === 0) {
        <div class="m3-card-elevated empty-state">
          <span class="empty-icon">
            <mat-icon>groups</mat-icon>
          </span>
          <h3>Tidak ada data CIF</h3>
          <p>Belum ada nasabah yang cocok dengan pencarian Anda.</p>
        </div>
      } @else {
        <div class="cif-list">
          @for (g of filteredGroups(); track g.cif.cif) {
            <article class="m3-card-elevated cif-card">
              <button type="button" class="cif-header" (click)="toggleExpand(g.cif.cif)">
                <div class="cif-main">
                  <div class="cif-title-row">
                    <span class="cif-code">{{ g.cif.cif }}</span>
                    <strong class="cif-name">{{ g.cif.nama }}</strong>
                  </div>
                  <div class="cif-meta">
                    <span>{{ g.loans.length }} berkas pinjaman</span>
                    <span>·</span>
                    <span class="meta-active">{{ g.activeCount }} aktif</span>
                    <span>·</span>
                    <span>{{ g.settledCount }} lunas</span>
                    <span>·</span>
                    <span>
                      Plafon aktif:
                      <strong>{{ g.totalPlafonAktif | currency: 'IDR' : 'symbol' : '1.0-0' }}</strong>
                    </span>
                  </div>
                </div>
                <mat-icon class="expand-icon">
                  {{ isExpanded(g.cif.cif) ? 'expand_less' : 'expand_more' }}
                </mat-icon>
              </button>

              @if (isExpanded(g.cif.cif)) {
                <div class="cif-loans">
                  @if (g.loans.length === 0) {
                    <p class="muted-text no-loans">Belum ada pinjaman tercatat untuk CIF ini.</p>
                  } @else {
                    <div class="loan-table-wrap">
                      <table class="loan-table">
                        <thead>
                          <tr>
                            <th>No. Pinjaman</th>
                            <th>Kreditur</th>
                            <th>Tgl Perjanjian</th>
                            <th>Plafon</th>
                            <th>Slot</th>
                            <th>Status</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (l of g.loans; track l.id) {
                            <tr>
                              <td><strong>{{ l.numberLoan }}</strong></td>
                              <td>{{ l.namaKreditur }}</td>
                              <td>{{ l.tanggalPerjanjianKredit | date: 'dd MMM yyyy' }}</td>
                              <td class="tabular-nums">
                                {{ l.plafon | currency: 'IDR' : 'symbol' : '1.0-0' }}
                              </td>
                              <td>
                                @if (l.slotKode && l.status === 'AKTIF') {
                                  <span class="slot-code">{{ l.slotKode }}</span>
                                } @else {
                                  <span class="muted-text">-</span>
                                }
                              </td>
                              <td>
                                <span
                                  class="status-badge"
                                  [class.neutral]="l.status === 'LUNAS'"
                                >
                                  {{ l.status }}
                                </span>
                              </td>
                              <td class="cell-right">
                                <button
                                  matButton="text"
                                  type="button"
                                  (click)="openLoanDetail(l, g.cif.cif)"
                                >
                                  Detail
                                </button>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                </div>
              }
            </article>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .cif-page {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .kpi-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
      }
      .kpi-card {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 16px 18px;
        border: 1px solid var(--border);
        border-radius: var(--radius);
        background: var(--surface);
      }
      .kpi-label {
        font-size: 0.78rem;
        color: var(--ink-muted);
      }
      .kpi-value {
        font-size: 1.55rem;
        color: var(--ink);
      }
      .kpi-money {
        font-size: 1.25rem;
      }
      .filter-bar {
        padding: 14px 16px;
      }
      .search-field {
        width: 100%;
      }
      .cif-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .cif-card {
        overflow: hidden;
      }
      .cif-header {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding: 16px 20px;
        border: none;
        background: transparent;
        text-align: left;
        cursor: pointer;
      }
      .cif-header:hover {
        background: #f8fafc;
      }
      .cif-main {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .cif-title-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
      }
      .cif-code {
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        font-size: 0.76rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 5px;
        background: var(--accent-soft);
        color: var(--accent);
      }
      .cif-name {
        font-size: 1rem;
        color: var(--ink);
      }
      .cif-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        font-size: 0.8rem;
        color: var(--ink-muted);
      }
      .meta-active {
        color: #166534;
        font-weight: 600;
      }
      .expand-icon {
        color: var(--ink-muted);
      }
      .cif-loans {
        border-top: 1px solid var(--border);
        padding: 12px 20px 16px;
        background: #fbfcfe;
      }
      .no-loans {
        margin: 0;
        font-size: 0.85rem;
      }
      .loan-table-wrap {
        overflow-x: auto;
      }
      .loan-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.84rem;
      }
      .loan-table th,
      .loan-table td {
        padding: 9px 10px;
        text-align: left;
        border-bottom: 1px solid var(--border);
      }
      .loan-table th {
        font-size: 0.74rem;
        color: var(--ink-muted);
        font-weight: 600;
      }
      .loan-table tr:last-child td {
        border-bottom: none;
      }
      .slot-code {
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        font-size: 0.72rem;
        padding: 2px 7px;
        border-radius: 4px;
        background: #f1f5f9;
      }
      .cell-right {
        text-align: right;
      }
      @media (max-width: 720px) {
        .kpi-row {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class CifListComponent implements OnInit {
  private cifSvc = inject(CifService);
  private loanSvc = inject(LoanService);
  private dialog = inject(MatDialog);

  groups = signal<CifGroup[]>([]);
  expanded = signal<Record<string, boolean>>({});
  query = signal('');
  loading = signal(true);
  error = signal<string | null>(null);

  totalAktif = computed(() => this.groups().reduce((sum, g) => sum + g.activeCount, 0));
  totalPlafonAktif = computed(() =>
    this.groups().reduce((sum, g) => sum + g.totalPlafonAktif, 0),
  );

  filteredGroups = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.groups();
    return this.groups().filter((g) => {
      if (g.cif.cif.toLowerCase().includes(q) || g.cif.nama.toLowerCase().includes(q)) {
        return true;
      }
      return g.loans.some(
        (l) =>
          l.numberLoan.toLowerCase().includes(q) ||
          l.namaKreditur.toLowerCase().includes(q) ||
          (l.slotKode ?? '').toLowerCase().includes(q),
      );
    });
  });

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  isExpanded(cif: string): boolean {
    return !!this.expanded()[cif];
  }

  toggleExpand(cif: string): void {
    this.expanded.update((prev) => ({ ...prev, [cif]: !prev[cif] }));
  }

  openLoanDetail(loan: Loan, cif: string): void {
    if (loan.id == null) return;
    this.dialog.open<LoanDetailDialogComponent, LoanDetailDialogData>(LoanDetailDialogComponent, {
      width: '680px',
      maxWidth: '95vw',
      panelClass: 'loan-modal-panel',
      data: {
        loanId: loan.id,
        numberLoan: loan.numberLoan,
        cif,
      },
    });
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [cifs, loans] = await Promise.all([this.cifSvc.getAll(), this.loanSvc.getAll()]);
      const byCif = new Map<string, Loan[]>();
      for (const l of loans) {
        const arr = byCif.get(l.cif) ?? [];
        arr.push(l);
        byCif.set(l.cif, arr);
      }

      const built: CifGroup[] = cifs
        .map((cif) => {
          const list = (byCif.get(cif.cif) ?? []).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          );
          const active = list.filter((l) => l.status === 'AKTIF');
          return {
            cif,
            loans: list,
            activeCount: active.length,
            settledCount: list.length - active.length,
            totalPlafonAktif: active.reduce((s, l) => s + (Number(l.plafon) || 0), 0),
            totalPlafonSemua: list.reduce((s, l) => s + (Number(l.plafon) || 0), 0),
          };
        })
        .sort((a, b) => a.cif.cif.localeCompare(b.cif.cif, 'id-ID'));

      this.groups.set(built);
    } catch (err) {
      this.error.set(errorMessage(err, 'Gagal memuat daftar nasabah (CIF).'));
    } finally {
      this.loading.set(false);
    }
  }
}
