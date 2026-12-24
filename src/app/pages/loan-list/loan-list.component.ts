import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginator, MatPaginatorIntl, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  ReasonDialogComponent,
  ReasonDialogResult,
} from '../../components/reason-dialog/reason-dialog.component';
import { Jaminan, JenisJaminan, Loan, StatusLoan } from '../../models';
import { CifService } from '../../services/cif.service';
import { LoanService } from '../../services/loan.service';
import { downloadCsv } from '../../utils/csv';
import { errorMessage } from '../../utils/error-message';
import { IndonesianPaginatorIntl } from '../../utils/paginator-intl';

type StatusFilter = 'SEMUA' | StatusLoan;
type JenisFilter = 'SEMUA' | JenisJaminan;

interface LoanRow extends Loan {
  namaCustomer: string;
  jaminanList: Jaminan[];
  jaminanSummary: string;
  jaminanSearchText: string;
}

@Component({
  selector: 'app-loan-list',
  providers: [
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } },
    { provide: MatPaginatorIntl, useClass: IndonesianPaginatorIntl },
  ],
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatButtonModule,
    MatChipsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  template: `
    <div class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Daftar Pinjaman</h1>
          <p class="page-subtitle">
            Cari berdasarkan CIF, nasabah, no. pinjaman, slot, atau nomor SK jaminan.
          </p>
        </div>
        <div class="header-actions">
          <button
            matButton="outlined"
            type="button"
            [disabled]="filteredCount() === 0"
            (click)="exportCsv()"
          >
            <mat-icon>download</mat-icon>
            Export CSV
          </button>
          <a matButton="filled" routerLink="/loans/new">
            <mat-icon>add</mat-icon>
            Input Berkas
          </a>
        </div>
      </div>

      <section class="m3-card filter-bar">
        <mat-form-field class="search-field" subscriptSizing="dynamic">
          <mat-icon matPrefix>search</mat-icon>
          <mat-label>Cari pinjaman, CIF, kreditur, slot, atau nomor SK</mat-label>
          <input
            matInput
            [ngModel]="searchQuery()"
            (ngModelChange)="onSearchChange($event)"
            placeholder="Mis. L-2026-001, Siti, FC1-L1, atau SK-123"
            aria-label="Cari pinjaman"
          />
          @if (searchQuery()) {
            <button
              matIconButton
              matSuffix
              type="button"
              aria-label="Hapus pencarian"
              (click)="onSearchChange('')"
            >
              <mat-icon>close</mat-icon>
            </button>
          }
        </mat-form-field>

        <mat-form-field class="jenis-field" subscriptSizing="dynamic">
          <mat-label>Jenis Jaminan</mat-label>
          <mat-select [ngModel]="jenisFilter()" (ngModelChange)="onJenisChange($event)">
            <mat-option value="SEMUA">Semua Jenis</mat-option>
            @for (j of jenisJaminanList; track j) {
              <mat-option [value]="j">{{ j }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-chip-listbox
          aria-label="Filter status pinjaman"
          [value]="statusFilter()"
          (change)="onStatusChange($event.value)"
        >
          <mat-chip-option value="SEMUA">Semua ({{ loans().length }})</mat-chip-option>
          <mat-chip-option value="AKTIF">Aktif ({{ activeCount() }})</mat-chip-option>
          <mat-chip-option value="LUNAS">Lunas ({{ settledCount() }})</mat-chip-option>
        </mat-chip-listbox>
      </section>

      @if (loading()) {
        <div class="m3-card-elevated loading-card">
          <mat-progress-bar mode="indeterminate" />
          <p class="muted-text">Memuat daftar pinjaman…</p>
        </div>
      } @else if (loans().length === 0) {
        <div class="m3-card-elevated empty-state">
          <span class="empty-icon">
            <mat-icon>folder_open</mat-icon>
          </span>
          <h3>Belum ada berkas pinjaman</h3>
          <p>
            Mulai mencatat arsip kredit dengan mengisi formulir input berkas dan memilih laci
            penyimpanan.
          </p>
          <a matButton="filled" routerLink="/loans/new">
            <mat-icon>add</mat-icon>
            Input Berkas Pertama
          </a>
        </div>
      } @else {
        @if (filteredCount() === 0) {
          <div class="m3-card-elevated empty-state">
            <span class="empty-icon">
              <mat-icon>search_off</mat-icon>
            </span>
            <h3>Tidak ada pinjaman yang cocok</h3>
            <p>Ubah kata kunci pencarian, jenis jaminan, atau status filter lainnya.</p>
            <button matButton="tonal" type="button" (click)="resetFilters()">Reset Filter</button>
          </div>
        }

        <div class="table-card" [hidden]="filteredCount() === 0">
          <div class="table-scroll">
            <table mat-table [dataSource]="dataSource" matSort>
              <ng-container matColumnDef="cif">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>CIF &amp; Nasabah</th>
                <td mat-cell *matCellDef="let l">
                  <div class="cell-stack">
                    <strong>{{ l.cif }}</strong>
                    @if (l.namaCustomer && l.namaCustomer !== l.cif) {
                      <small class="muted-text">{{ l.namaCustomer }}</small>
                    }
                  </div>
                </td>
              </ng-container>

              <ng-container matColumnDef="numberLoan">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>No. Pinjaman</th>
                <td mat-cell *matCellDef="let l">
                  <a class="loan-link" [routerLink]="['/loans', l.id]">{{ l.numberLoan }}</a>
                </td>
              </ng-container>

              <ng-container matColumnDef="namaKreditur">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Kreditur</th>
                <td mat-cell *matCellDef="let l">{{ l.namaKreditur }}</td>
              </ng-container>

              <ng-container matColumnDef="plafon">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Plafon</th>
                <td mat-cell *matCellDef="let l" class="tabular-nums">
                  {{ l.plafon | currency: 'IDR' : 'symbol' : '1.0-0' }}
                </td>
              </ng-container>

              <ng-container matColumnDef="slotKode">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Slot</th>
                <td mat-cell *matCellDef="let l">
                  @if (l.slotKode) {
                    <span class="slot-pill" [class.released]="l.status === 'LUNAS'">
                      {{ l.slotKode }}
                    </span>
                  } @else {
                    <span class="muted-text">-</span>
                  }
                </td>
              </ng-container>

              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Status</th>
                <td mat-cell *matCellDef="let l">
                  <span class="status-badge" [class.neutral]="l.status === 'LUNAS'">
                    {{ l.status }}
                  </span>
                </td>
              </ng-container>

              <ng-container matColumnDef="aksi">
                <th mat-header-cell *matHeaderCellDef>Aksi</th>
                <td mat-cell *matCellDef="let l">
                  <div class="actions-cell">
                    <a matButton="outlined" [routerLink]="['/loans', l.id]">Detail</a>
                    <a
                      matIconButton
                      [routerLink]="['/loans', l.id, 'edit']"
                      aria-label="Edit berkas"
                      matTooltip="Edit / pindah laci"
                    >
                      <mat-icon>edit</mat-icon>
                    </a>
                    @if (l.status === 'AKTIF') {
                      <button matButton="tonal" type="button" (click)="lunas(l)">
                        Tandai Lunas
                      </button>
                    }
                    <button
                      matIconButton
                      type="button"
                      aria-label="Hapus berkas"
                      matTooltip="Hapus berkas"
                      class="delete-btn"
                      (click)="hapus(l)"
                    >
                      <mat-icon>delete</mat-icon>
                    </button>
                  </div>
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="cols"></tr>
              <tr mat-row *matRowDef="let row; columns: cols"></tr>
            </table>
          </div>

          <mat-paginator
            [pageSizeOptions]="[10, 25, 50]"
            [pageSize]="10"
            showFirstLastButtons
            aria-label="Pilih halaman daftar pinjaman"
          />
        </div>
      }
    </div>
  `,
  styles: [
    `
      .header-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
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
      .jenis-field {
        flex: 0 1 190px;
      }
      .loading-card {
        overflow: hidden;
      }
      .loading-card p {
        margin: 16px 20px;
      }
      .cell-stack {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 6px 0;
      }
      .loan-link {
        color: var(--mat-sys-primary);
        font-weight: 600;
        text-decoration: none;
      }
      .loan-link:hover {
        text-decoration: underline;
      }
      .slot-pill {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 999px;
        font: var(--mat-sys-label-medium);
        font-weight: 600;
        background: var(--mat-sys-secondary-container);
        color: var(--mat-sys-on-secondary-container);
      }
      .slot-pill.released {
        background: var(--mat-sys-surface-container-highest);
        color: var(--mat-sys-on-surface-variant);
        text-decoration: line-through;
      }
      .actions-cell {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 4px 0;
        white-space: nowrap;
      }
      .delete-btn {
        color: var(--mat-sys-error);
      }
    `,
  ],
})
export class LoanListComponent implements OnInit {
  private loanSvc = inject(LoanService);
  private cifSvc = inject(CifService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private route = inject(ActivatedRoute);

  readonly jenisJaminanList: JenisJaminan[] = ['SK 100', 'SK 80', 'SK Aktif', 'SK Taspen'];

  loans = signal<LoanRow[]>([]);
  loading = signal(true);
  searchQuery = signal('');
  statusFilter = signal<StatusFilter>('SEMUA');
  jenisFilter = signal<JenisFilter>('SEMUA');
  filteredCount = signal(0);

  activeCount = computed(() => this.loans().filter((l) => l.status === 'AKTIF').length);
  settledCount = computed(() => this.loans().filter((l) => l.status === 'LUNAS').length);

  cols = ['cif', 'numberLoan', 'namaKreditur', 'plafon', 'slotKode', 'status', 'aksi'];
  readonly dataSource = new MatTableDataSource<LoanRow>([]);

  @ViewChild(MatSort) set sort(value: MatSort | undefined) {
    if (value) {
      this.dataSource.sort = value;
    }
  }

  @ViewChild(MatPaginator) set paginator(value: MatPaginator | undefined) {
    if (value) {
      this.dataSource.paginator = value;
    }
  }

  constructor() {
    this.dataSource.filterPredicate = (row, filterJson) => {
      const { q, status, jenis } = JSON.parse(filterJson) as {
        q: string;
        status: StatusFilter;
        jenis: JenisFilter;
      };
      if (status !== 'SEMUA' && row.status !== status) return false;
      if (jenis !== 'SEMUA' && !row.jaminanList.some((j) => j.jenis === jenis)) return false;
      if (!q) return true;
      const haystack = [
        row.cif,
        row.namaCustomer,
        row.numberLoan,
        row.namaKreditur,
        row.slotKode ?? '',
        row.jaminanSearchText,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    };

    this.dataSource.sortingDataAccessor = (row, property) => {
      switch (property) {
        case 'plafon':
          return row.plafon;
        case 'slotKode':
          return row.slotKode ?? '';
        default:
          return String((row as unknown as Record<string, unknown>)[property] ?? '').toLowerCase();
      }
    };
  }

  async ngOnInit() {
    this.route.queryParamMap.subscribe((params) => {
      const status = params.get('status');
      if (status === 'AKTIF' || status === 'LUNAS') {
        this.statusFilter.set(status);
      } else {
        this.statusFilter.set('SEMUA');
      }
      const jenis = params.get('jenis');
      if (jenis && this.jenisJaminanList.includes(jenis as JenisJaminan)) {
        this.jenisFilter.set(jenis as JenisJaminan);
      } else {
        this.jenisFilter.set('SEMUA');
      }
      this.applyFilter();
    });

    await this.refresh();
  }

  async refresh() {
    this.loading.set(true);
    try {
      const [loans, cifs, allJaminan] = await Promise.all([
        this.loanSvc.getAll(),
        this.cifSvc.getAll(),
        this.loanSvc.getAllJaminan?.() ?? Promise.resolve([]),
      ]);
      const cifMap = new Map(cifs.map((c) => [c.cif, c.nama]));
      const jaminanByLoan = new Map<number, Jaminan[]>();
      for (const j of allJaminan) {
        const list = jaminanByLoan.get(j.loanId);
        if (list) list.push(j);
        else jaminanByLoan.set(j.loanId, [j]);
      }

      const rows: LoanRow[] = [...loans]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((loan) => {
          const jList = loan.id ? (jaminanByLoan.get(loan.id) ?? []) : [];
          return {
            ...loan,
            namaCustomer: cifMap.get(loan.cif) ?? loan.cif,
            jaminanList: jList,
            jaminanSummary: jList
              .map((j) => `${j.jenis} ${j.nomor} (${j.jenisBerkas})`)
              .join('; '),
            jaminanSearchText: jList
              .map((j) => `${j.jenis} ${j.nama} ${j.nomor} ${j.jenisBerkas}`)
              .join(' '),
          };
        });
      this.loans.set(rows);
      this.dataSource.data = rows;
      this.applyFilter();
    } catch (error) {
      this.snack.open(errorMessage(error, 'Gagal memuat daftar pinjaman.'), 'OK', {
        duration: 5000,
      });
    } finally {
      this.loading.set(false);
    }
  }

  onSearchChange(query: string): void {
    this.searchQuery.set(query);
    this.applyFilter();
  }

  onStatusChange(status: StatusFilter | undefined): void {
    this.statusFilter.set(status ?? 'SEMUA');
    this.applyFilter();
  }

  onJenisChange(jenis: JenisFilter | undefined): void {
    this.jenisFilter.set(jenis ?? 'SEMUA');
    this.applyFilter();
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('SEMUA');
    this.jenisFilter.set('SEMUA');
    this.applyFilter();
  }

  exportCsv(): void {
    const rows = this.dataSource.filteredData;
    if (rows.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    const headers = [
      'No. Pinjaman',
      'CIF',
      'Nama Nasabah',
      'Kreditur',
      'Plafon (Rp)',
      'Tanggal Perjanjian',
      'Nomor Perjanjian',
      'Slot',
      'Status',
      'Tanggal Lunas',
      'Jumlah Jaminan',
      'Daftar Jaminan',
    ];
    const data = rows.map((r) => [
      r.numberLoan,
      r.cif,
      r.namaCustomer,
      r.namaKreditur,
      r.plafon,
      r.tanggalPerjanjianKredit.slice(0, 10),
      r.nomorPerjanjianKredit,
      r.slotKode ?? '',
      r.status,
      r.tanggalLunas ? r.tanggalLunas.slice(0, 10) : '',
      r.jaminanList.length,
      r.jaminanSummary,
    ]);
    downloadCsv(`laporan-arsip-jaminan-${today}.csv`, headers, data);
    this.snack.open(`Export berhasil (${rows.length} baris).`, 'OK', { duration: 3000 });
  }

  async lunas(l: LoanRow) {
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: 'Tandai Pinjaman Lunas',
            message:
              'Pinjaman akan ditandai LUNAS dan berkas dilepas dari lokasi penyimpanan fisik.',
            details: [
              `No. Pinjaman: ${l.numberLoan}`,
              `CIF: ${l.cif}${l.namaCustomer !== l.cif ? ` (${l.namaCustomer})` : ''}`,
              ...(l.slotKode ? [`Slot ${l.slotKode} akan dikosongkan kembali`] : []),
            ],
            reasonPlaceholder: 'Mis. Pelunasan normal / dipercepat',
            confirmLabel: 'Tandai Lunas',
            icon: 'task_alt',
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed) return;

    try {
      await this.loanSvc.markLunas(l.id!, result.reason);
      this.snack.open('Pinjaman LUNAS. Slot dikosongkan.', 'OK', { duration: 3000 });
      await this.refresh();
    } catch (error) {
      this.snack.open(errorMessage(error), 'OK', { duration: 4000 });
    }
  }

  async hapus(l: LoanRow) {
    const isActive = l.status === 'AKTIF' && !!l.slotKode;
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: 'Hapus Berkas Pinjaman',
            message:
              'Berkas pinjaman dan seluruh dokumen jaminannya akan dihapus secara permanen dari arsip.',
            details: [
              `No. Pinjaman: ${l.numberLoan}`,
              `CIF: ${l.cif}${l.namaCustomer !== l.cif ? ` (${l.namaCustomer})` : ''}`,
              ...(isActive
                ? [`Slot ${l.slotKode} akan dikosongkan dan ruang di laci kembali tersedia`]
                : []),
            ],
            reasonPlaceholder: 'Mis. Duplikat input atau berkas batal',
            confirmLabel: 'Hapus Berkas',
            tone: 'warn',
            icon: 'delete',
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed) return;

    try {
      await this.loanSvc.deleteLoan(l.id!, result.reason);
      this.snack.open(
        isActive ? 'Berkas dihapus. Ruang di laci kembali tersedia.' : 'Berkas berhasil dihapus.',
        'OK',
        { duration: 3000 },
      );
      await this.refresh();
    } catch (error) {
      this.snack.open(errorMessage(error), 'OK', { duration: 4000 });
    }
  }

  private applyFilter(): void {
    this.dataSource.filter = JSON.stringify({
      q: this.searchQuery().trim().toLowerCase(),
      status: this.statusFilter(),
      jenis: this.jenisFilter(),
    });
    this.filteredCount.set(this.dataSource.filteredData.length);
    this.dataSource.paginator?.firstPage();
  }
}
