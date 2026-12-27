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
import { MatNativeDateModule, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import {
  ReasonDialogComponent,
  ReasonDialogResult,
} from '../../components/reason-dialog/reason-dialog.component';
import { Jaminan, JenisJaminan, Loan, StatusLoan } from '../../models';
import { AuthService } from '../../services/auth.service';
import { BorrowService } from '../../services/borrow.service';
import { CifService } from '../../services/cif.service';
import { EditRequestService } from '../../services/edit-request.service';
import { LoanService } from '../../services/loan.service';
import { LaciSummary, SlotService, buildLaciSummaries } from '../../services/slot.service';
import { downloadCsv } from '../../utils/csv';
import { errorMessage } from '../../utils/error-message';
import { IndonesianPaginatorIntl } from '../../utils/paginator-intl';

type StatusFilter = 'SEMUA' | StatusLoan;
type JenisFilter = 'SEMUA' | JenisJaminan;

interface LoanRow extends Loan {
  namaCustomer: string;
  laciKode: string;
  isBorrowed: boolean;
  jaminanList: Jaminan[];
  jaminanSummary: string;
  jaminanSearchText: string;
}

@Component({
  selector: 'app-loan-list',
  providers: [
    provideNativeDateAdapter(),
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
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatNativeDateModule,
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

        <mat-form-field class="jenis-field" subscriptSizing="dynamic">
          <mat-label>Kabinet / Laci</mat-label>
          <mat-select [ngModel]="laciFilter()" (ngModelChange)="onLaciChange($event)">
            <mat-option value="SEMUA">Semua Laci</mat-option>
            @for (laci of laciOptions(); track laci.laci) {
              <mat-option [value]="laci.laci">
                {{ laci.kabinet === 'Lainnya' ? laci.label : laci.kabinet + ' · ' + laci.label }}
              </mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field class="date-field" subscriptSizing="dynamic">
          <mat-label>Dari Tanggal</mat-label>
          <input
            matInput
            [matDatepicker]="dpFrom"
            [ngModel]="dateFrom()"
            (ngModelChange)="onDateFromChange($event)"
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
            (ngModelChange)="onDateToChange($event)"
          />
          <mat-datepicker-toggle matIconSuffix [for]="dpTo" />
          <mat-datepicker #dpTo />
        </mat-form-field>

        @if (hasExtraFilters()) {
          <button matButton="text" type="button" (click)="resetFilters()">Reset Filter</button>
        }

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
                  <div class="status-stack">
                    <span class="status-badge" [class.neutral]="l.status === 'LUNAS'">
                      {{ l.status }}
                    </span>
                    @if (l.isBorrowed) {
                      <span class="status-badge borrowed-chip">DIPINJAM</span>
                    }
                  </div>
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
                        {{ auth.isAdmin() ? 'Tandai Lunas' : 'Ajukan Lunas' }}
                      </button>
                    }
                    <button
                      matIconButton
                      type="button"
                      [attr.aria-label]="auth.isAdmin() ? 'Hapus berkas' : 'Ajukan hapus berkas'"
                      [matTooltip]="auth.isAdmin() ? 'Hapus berkas' : 'Ajukan hapus berkas ke Admin'"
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
      .date-field {
        flex: 0 1 165px;
      }
      .status-stack {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .borrowed-chip {
        background: #e0e7ff;
        color: #3730a3;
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
  private slotSvc = inject(SlotService);
  private borrowSvc = inject(BorrowService);
  private editReqSvc = inject(EditRequestService);
  readonly auth = inject(AuthService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private route = inject(ActivatedRoute);

  readonly jenisJaminanList: JenisJaminan[] = ['SK 100', 'SK 80', 'SK Aktif', 'SK Taspen'];

  loans = signal<LoanRow[]>([]);
  laciOptions = signal<LaciSummary[]>([]);
  loading = signal(true);
  searchQuery = signal('');
  statusFilter = signal<StatusFilter>('SEMUA');
  jenisFilter = signal<JenisFilter>('SEMUA');
  laciFilter = signal<string>('SEMUA');
  dateFrom = signal<Date | null>(null);
  dateTo = signal<Date | null>(null);
  filteredCount = signal(0);

  activeCount = computed(() => this.loans().filter((l) => l.status === 'AKTIF').length);
  settledCount = computed(() => this.loans().filter((l) => l.status === 'LUNAS').length);
  hasExtraFilters = computed(
    () =>
      this.laciFilter() !== 'SEMUA' ||
      this.jenisFilter() !== 'SEMUA' ||
      !!this.dateFrom() ||
      !!this.dateTo() ||
      !!this.searchQuery().trim(),
  );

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
      const { q, status, jenis, laci, fromMs, toMs } = JSON.parse(filterJson) as {
        q: string;
        status: StatusFilter;
        jenis: JenisFilter;
        laci: string;
        fromMs: number | null;
        toMs: number | null;
      };
      if (status !== 'SEMUA' && row.status !== status) return false;
      if (jenis !== 'SEMUA' && !row.jaminanList.some((j) => j.jenis === jenis)) return false;
      if (laci !== 'SEMUA' && row.laciKode !== laci) return false;
      if (fromMs !== null || toMs !== null) {
        const d = new Date(row.tanggalPerjanjianKredit).getTime();
        if (Number.isNaN(d)) return false;
        if (fromMs !== null && d < fromMs) return false;
        if (toMs !== null && d > toMs) return false;
      }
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
      const [loans, cifs, allJaminan, slots, activeBorrows] = await Promise.all([
        this.loanSvc.getAll(),
        this.cifSvc.getAll(),
        this.loanSvc.getAllJaminan?.() ?? Promise.resolve([]),
        this.slotSvc.getAll().catch(() => []),
        this.borrowSvc.getActive().catch(() => []),
      ]);
      const cifMap = new Map(cifs.map((c) => [c.cif, c.nama]));
      const slotLaciMap = new Map(slots.map((s) => [s.kode, s.laci]));
      const borrowedSet = new Set(activeBorrows.map((b) => b.loanId));
      this.laciOptions.set(buildLaciSummaries(slots));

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
            laciKode: loan.slotKode ? (slotLaciMap.get(loan.slotKode) ?? '') : '',
            isBorrowed: loan.id ? borrowedSet.has(loan.id) : false,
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

  onLaciChange(laci: string | undefined): void {
    this.laciFilter.set(laci ?? 'SEMUA');
    this.applyFilter();
  }

  onDateFromChange(d: Date | null): void {
    this.dateFrom.set(d);
    this.applyFilter();
  }

  onDateToChange(d: Date | null): void {
    this.dateTo.set(d);
    this.applyFilter();
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('SEMUA');
    this.jenisFilter.set('SEMUA');
    this.laciFilter.set('SEMUA');
    this.dateFrom.set(null);
    this.dateTo.set(null);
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
    const isAdmin = this.auth.isAdmin();
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: isAdmin ? 'Tandai Pinjaman Lunas' : 'Ajukan Pelunasan Berkas',
            message: isAdmin
              ? 'Pinjaman akan ditandai LUNAS dan berkas dilepas dari lokasi penyimpanan fisik.'
              : 'Pengajuan pelunasan akan dikirim ke Admin untuk disetujui sebelum slot dikosongkan.',
            details: [
              `No. Pinjaman: ${l.numberLoan}`,
              `CIF: ${l.cif}${l.namaCustomer !== l.cif ? ` (${l.namaCustomer})` : ''}`,
              ...(l.slotKode ? [`Slot ${l.slotKode} akan dikosongkan kembali`] : []),
            ],
            reasonLabel: isAdmin ? 'Alasan pelunasan (opsional)' : 'Alasan pelunasan (wajib)',
            reasonPlaceholder: 'Mis. Pelunasan normal / dipercepat',
            confirmLabel: isAdmin ? 'Tandai Lunas' : 'Kirim ke Admin',
            icon: 'task_alt',
            required: !isAdmin,
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed) return;

    try {
      if (isAdmin) {
        await this.loanSvc.markLunas(l.id!, result.reason);
        this.snack.open('Pinjaman LUNAS. Slot dikosongkan.', 'OK', { duration: 3000 });
        await this.refresh();
      } else {
        await this.editReqSvc.submitActionForApproval({
          requestType: 'LUNAS',
          loanId: l.id!,
          cif: l.cif,
          numberLoan: l.numberLoan,
          namaCustomer: l.namaCustomer,
          slotKode: l.slotKode,
          requestedByName: this.auth.currentUser()?.displayName ?? '',
          reason: result.reason ?? '',
        });
        this.snack.open('Pengajuan pelunasan dikirim ke Admin untuk persetujuan.', 'OK', {
          duration: 4500,
        });
      }
    } catch (error) {
      this.snack.open(errorMessage(error), 'OK', { duration: 4000 });
    }
  }

  async hapus(l: LoanRow) {
    const isAdmin = this.auth.isAdmin();
    const isActive = l.status === 'AKTIF' && !!l.slotKode;
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: isAdmin ? 'Hapus Berkas Pinjaman' : 'Ajukan Hapus Berkas',
            message: isAdmin
              ? 'Berkas pinjaman dan seluruh dokumen jaminannya akan dihapus secara permanen dari arsip.'
              : 'Pengajuan penghapusan berkas akan dikirim ke Admin untuk ditinjau dan disetujui.',
            details: [
              `No. Pinjaman: ${l.numberLoan}`,
              `CIF: ${l.cif}${l.namaCustomer !== l.cif ? ` (${l.namaCustomer})` : ''}`,
              ...(isActive
                ? [`Slot ${l.slotKode} akan dikosongkan dan ruang di laci kembali tersedia`]
                : []),
            ],
            reasonLabel: isAdmin ? 'Alasan penghapusan (opsional)' : 'Alasan penghapusan (wajib)',
            reasonPlaceholder: 'Mis. Duplikat input atau berkas batal',
            confirmLabel: isAdmin ? 'Hapus Berkas' : 'Kirim ke Admin',
            tone: 'warn',
            icon: 'delete',
            required: !isAdmin,
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed) return;

    try {
      if (isAdmin) {
        await this.loanSvc.deleteLoan(l.id!, result.reason);
        this.snack.open(
          isActive ? 'Berkas dihapus. Ruang di laci kembali tersedia.' : 'Berkas berhasil dihapus.',
          'OK',
          { duration: 3000 },
        );
        await this.refresh();
      } else {
        await this.editReqSvc.submitActionForApproval({
          requestType: 'HAPUS',
          loanId: l.id!,
          cif: l.cif,
          numberLoan: l.numberLoan,
          namaCustomer: l.namaCustomer,
          slotKode: l.slotKode,
          requestedByName: this.auth.currentUser()?.displayName ?? '',
          reason: result.reason ?? '',
        });
        this.snack.open('Pengajuan penghapusan berkas dikirim ke Admin untuk persetujuan.', 'OK', {
          duration: 4500,
        });
      }
    } catch (error) {
      this.snack.open(errorMessage(error), 'OK', { duration: 4000 });
    }
  }

  private applyFilter(): void {
    const f = this.dateFrom();
    const t = this.dateTo();
    const fromMs = f ? new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime() : null;
    const toMs = t
      ? new Date(t.getFullYear(), t.getMonth(), t.getDate(), 23, 59, 59, 999).getTime()
      : null;

    this.dataSource.filter = JSON.stringify({
      q: this.searchQuery().trim().toLowerCase(),
      status: this.statusFilter(),
      jenis: this.jenisFilter(),
      laci: this.laciFilter(),
      fromMs,
      toMs,
    });
    this.filteredCount.set(this.dataSource.filteredData.length);
    this.dataSource.paginator?.firstPage();
  }
}
