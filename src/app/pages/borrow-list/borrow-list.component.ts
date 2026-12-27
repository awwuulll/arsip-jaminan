import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  ReasonDialogComponent,
  ReasonDialogResult,
} from '../../components/reason-dialog/reason-dialog.component';
import { BorrowRecord } from '../../models';
import { BorrowService, isBorrowOverdue } from '../../services/borrow.service';
import { errorMessage } from '../../utils/error-message';

type BorrowFilter = 'DIPINJAM' | 'TERLAMBAT' | 'DIKEMBALIKAN' | 'SEMUA';

@Component({
  selector: 'app-borrow-list',
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } }],
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatChipsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSnackBarModule,
  ],
  template: `
    <div class="page-shell borrow-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Peminjaman Berkas</h1>
          <p class="page-subtitle">
            Pantau berkas fisik yang sedang keluar sementara, jatuh tempo pengembalian, dan riwayat
            serah kembali.
          </p>
        </div>
        <button matButton="outlined" type="button" (click)="refresh()">
          <mat-icon>refresh</mat-icon>
          Muat Ulang
        </button>
      </div>

      <div class="kpi-row">
        <button type="button" class="kpi-card" (click)="filter.set('DIPINJAM')">
          <span class="kpi-label">Sedang Dipinjam</span>
          <strong class="kpi-value">{{ activeCount() }}</strong>
        </button>
        <button type="button" class="kpi-card warn" (click)="filter.set('TERLAMBAT')">
          <span class="kpi-label">Lewat Jatuh Tempo</span>
          <strong class="kpi-value">{{ overdueCount() }}</strong>
        </button>
        <button type="button" class="kpi-card ok" (click)="filter.set('DIKEMBALIKAN')">
          <span class="kpi-label">Sudah Dikembalikan</span>
          <strong class="kpi-value">{{ returnedCount() }}</strong>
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
          <mat-label>Cari no. pinjaman, CIF, peminjam, unit, atau keperluan</mat-label>
          <input
            matInput
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
            placeholder="Mis. Audit, Legal, Budi, atau 00498451"
          />
          @if (query()) {
            <button matIconButton matSuffix type="button" (click)="query.set('')">
              <mat-icon>close</mat-icon>
            </button>
          }
        </mat-form-field>

        <mat-chip-listbox
          aria-label="Filter status peminjaman"
          [value]="filter()"
          (change)="onFilterChange($event.value)"
        >
          <mat-chip-option value="DIPINJAM">Sedang Dipinjam ({{ activeCount() }})</mat-chip-option>
          <mat-chip-option value="TERLAMBAT">Lewat Tempo ({{ overdueCount() }})</mat-chip-option>
          <mat-chip-option value="DIKEMBALIKAN">
            Dikembalikan ({{ returnedCount() }})
          </mat-chip-option>
          <mat-chip-option value="SEMUA">Semua ({{ records().length }})</mat-chip-option>
        </mat-chip-listbox>
      </section>

      @if (loading()) {
        <div class="m3-card-elevated loading-card">
          <mat-progress-bar mode="indeterminate" />
          <p class="muted-text">Memuat data peminjaman berkas…</p>
        </div>
      } @else if (filteredRecords().length === 0) {
        <div class="m3-card-elevated empty-state">
          <span class="empty-icon">
            <mat-icon>assignment_turned_in</mat-icon>
          </span>
          <h3>Tidak ada catatan peminjaman</h3>
          <p>
            Untuk meminjamkan berkas keluar sementara, buka halaman <strong>Detail Pinjaman</strong>
            lalu klik <strong>Pinjamkan Berkas</strong>.
          </p>
          <a matButton="tonal" routerLink="/loans">Buka Daftar Pinjaman</a>
        </div>
      } @else {
        <div class="borrow-list">
          @for (rec of filteredRecords(); track rec.id ?? rec.borrowedAt) {
            <article class="m3-card-elevated borrow-card" [class.overdue]="isOverdue(rec)">
              <div class="borrow-head">
                <div class="borrow-title-row">
                  <a class="loan-link" [routerLink]="['/loans', rec.loanId]">
                    {{ rec.numberLoan }}
                  </a>
                  <span class="cif-badge">CIF {{ rec.cif }}</span>
                  @if (rec.namaCustomer && rec.namaCustomer !== rec.cif) {
                    <span class="cust-name">{{ rec.namaCustomer }}</span>
                  }
                  @if (rec.slotKode) {
                    <span class="slot-code">{{ rec.slotKode }}</span>
                  }
                </div>

                @if (rec.status === 'DIKEMBALIKAN') {
                  <span class="badge-returned">DIKEMBALIKAN</span>
                } @else if (isOverdue(rec)) {
                  <span class="badge-overdue">LEWAT JATUH TEMPO</span>
                } @else {
                  <span class="badge-borrowed">DIPINJAM</span>
                }
              </div>

              <div class="borrow-grid">
                <div>
                  <span class="field-label">Peminjam</span>
                  <strong>{{ rec.borrowerName }}</strong>
                  <div class="muted-text">{{ rec.borrowerUnit }}</div>
                </div>
                <div>
                  <span class="field-label">Tanggal Pinjam</span>
                  <div>{{ rec.borrowedAt | date: 'dd MMM yyyy HH:mm' }}</div>
                  <div class="muted-text">Dicatat oleh {{ rec.createdByName }}</div>
                </div>
                <div>
                  <span class="field-label">Jatuh Tempo</span>
                  <strong [class.due-overdue]="isOverdue(rec)">
                    {{ rec.dueDate | date: 'dd MMM yyyy' }}
                  </strong>
                  @if (rec.returnedAt) {
                    <div class="muted-text">
                      Kembali: {{ rec.returnedAt | date: 'dd MMM yyyy HH:mm' }}
                    </div>
                  }
                </div>
              </div>

              <p class="purpose-line"><strong>Keperluan:</strong> {{ rec.purpose }}</p>
              @if (rec.returnNote) {
                <p class="return-note"><strong>Catatan Pengembalian:</strong> {{ rec.returnNote }}</p>
              }

              <div class="borrow-actions">
                <a matButton="outlined" [routerLink]="['/loans', rec.loanId]">
                  <mat-icon>visibility</mat-icon>
                  Detail Berkas
                </a>
                @if (rec.status === 'DIPINJAM') {
                  <button
                    matButton="filled"
                    type="button"
                    [disabled]="busy()"
                    (click)="markReturned(rec)"
                  >
                    <mat-icon>assignment_turned_in</mat-icon>
                    Catat Pengembalian
                  </button>
                }
              </div>
            </article>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .borrow-page {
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
        align-items: flex-start;
        gap: 6px;
        padding: 16px 18px;
        border: 1px solid var(--border);
        border-radius: var(--radius);
        background: var(--surface);
        cursor: pointer;
        text-align: left;
      }
      .kpi-card:hover {
        border-color: var(--accent);
      }
      .kpi-label {
        font-size: 0.78rem;
        color: var(--ink-muted);
      }
      .kpi-value {
        font-size: 1.65rem;
        color: var(--ink);
      }
      .kpi-card.warn .kpi-value {
        color: #b91c1c;
      }
      .kpi-card.ok .kpi-value {
        color: #047857;
      }
      .filter-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
        padding: 14px 16px;
      }
      .search-field {
        flex: 1 1 280px;
      }
      .borrow-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .borrow-card {
        padding: 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .borrow-card.overdue {
        border-color: #fca5a5;
        background: #fffafa;
      }
      .borrow-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .borrow-title-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .loan-link {
        font-weight: 700;
        color: var(--accent);
        text-decoration: none;
      }
      .loan-link:hover {
        text-decoration: underline;
      }
      .cif-badge,
      .slot-code {
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        font-size: 0.72rem;
        padding: 2px 8px;
        border-radius: 5px;
        background: #f1f5f9;
        color: var(--ink-muted);
      }
      .cust-name {
        font-size: 0.88rem;
        font-weight: 500;
      }
      .badge-borrowed,
      .badge-overdue,
      .badge-returned {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 999px;
      }
      .badge-borrowed {
        background: #e0e7ff;
        color: #3730a3;
      }
      .badge-overdue {
        background: #fee2e2;
        color: #991b1b;
      }
      .badge-returned {
        background: #dcfce7;
        color: #166534;
      }
      .borrow-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
        font-size: 0.86rem;
      }
      .field-label {
        display: block;
        font-size: 0.72rem;
        color: var(--ink-muted);
        margin-bottom: 2px;
      }
      .due-overdue {
        color: #b91c1c;
      }
      .purpose-line,
      .return-note {
        margin: 0;
        font-size: 0.84rem;
        color: var(--ink);
      }
      .return-note {
        color: #166534;
      }
      .borrow-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
      }
      @media (max-width: 720px) {
        .kpi-row,
        .borrow-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class BorrowListComponent implements OnInit {
  private borrowSvc = inject(BorrowService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

  records = signal<BorrowRecord[]>([]);
  filter = signal<BorrowFilter>('DIPINJAM');
  query = signal('');
  loading = signal(true);
  busy = signal(false);
  error = signal<string | null>(null);

  activeCount = computed(() => this.records().filter((r) => r.status === 'DIPINJAM').length);
  overdueCount = computed(() => this.records().filter((r) => isBorrowOverdue(r)).length);
  returnedCount = computed(() => this.records().filter((r) => r.status === 'DIKEMBALIKAN').length);

  filteredRecords = computed(() => {
    const q = this.query().trim().toLowerCase();
    const f = this.filter();
    return this.records().filter((r) => {
      if (f === 'DIPINJAM' && r.status !== 'DIPINJAM') return false;
      if (f === 'TERLAMBAT' && !isBorrowOverdue(r)) return false;
      if (f === 'DIKEMBALIKAN' && r.status !== 'DIKEMBALIKAN') return false;
      if (!q) return true;
      const haystack = [
        r.numberLoan,
        r.cif,
        r.namaCustomer ?? '',
        r.slotKode ?? '',
        r.borrowerName,
        r.borrowerUnit,
        r.purpose,
        r.createdByName,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  });

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  onFilterChange(val: BorrowFilter | undefined): void {
    this.filter.set(val ?? 'DIPINJAM');
  }

  isOverdue(rec: BorrowRecord): boolean {
    return isBorrowOverdue(rec);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.records.set(await this.borrowSvc.getAll());
    } catch (err) {
      this.error.set(errorMessage(err, 'Gagal memuat data peminjaman berkas.'));
    } finally {
      this.loading.set(false);
    }
  }

  async markReturned(rec: BorrowRecord): Promise<void> {
    if (!rec.id) return;
    const res = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          maxWidth: '94vw',
          data: {
            title: 'Catat Pengembalian Berkas',
            message: `Pastikan berkas ${rec.numberLoan} (${rec.borrowerName}) sudah kembali lengkap${rec.slotKode ? ' ke slot ' + rec.slotKode : ''}.`,
            reasonLabel: 'Catatan pengembalian (opsional)',
            reasonPlaceholder: 'Mis. Berkas lengkap dan utuh',
            confirmLabel: 'Konfirmasi Kembali',
            required: false,
          },
        })
        .afterClosed(),
    );
    if (!res?.confirmed) return;

    this.busy.set(true);
    try {
      await this.borrowSvc.returnLoan({ borrowId: rec.id, returnNote: res.reason });
      this.snack.open(`Berkas ${rec.numberLoan} tercatat dikembalikan.`, 'OK', { duration: 3000 });
      await this.refresh();
    } catch (err) {
      this.snack.open(errorMessage(err, 'Gagal mencatat pengembalian.'), 'OK', {
        duration: 4500,
      });
    } finally {
      this.busy.set(false);
    }
  }
}
