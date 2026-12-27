import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConfirmDialogComponent } from '../../components/confirm-dialog/confirm-dialog.component';
import { EditLaciCapacityDialogComponent } from '../../components/edit-laci-capacity-dialog/edit-laci-capacity-dialog.component';
import {
  LoanDetailDialogComponent,
  LoanDetailDialogData,
} from '../../components/loan-detail-dialog/loan-detail-dialog.component';
import {
  CAPACITY_PER_LACI,
  LACI_PER_CABINET,
  MAX_CAPACITY_PER_LACI,
  Slot,
} from '../../models';
import { AuthService } from '../../services/auth.service';
import { CifService } from '../../services/cif.service';
import { LoanService } from '../../services/loan.service';
import {
  SlotService,
  compareNatural,
  formatLaciLabel,
  resolveKabinet,
} from '../../services/slot.service';
import { errorMessage } from '../../utils/error-message';

type SlotFilter = 'SEMUA' | 'KOSONG' | 'TERISI';

const MAX_LACI_PER_CABINET = 20;
const MAX_SEARCH_RESULTS = 50;

interface SlotDisplay extends Slot {
  kabinetName: string;
  laciLabel: string;
  loanNumber?: string;
  namaCustomer?: string;
  searchText: string;
}

interface LaciGroup {
  laci: string;
  kabinet: string;
  label: string;
  allSlots: SlotDisplay[];
  visibleSlots: SlotDisplay[];
  occupiedCount: number;
  capacity: number;
  isFull: boolean;
  occupancyPct: number;
}

interface KabinetGroup {
  kabinet: string;
  title: string;
  laciGroups: LaciGroup[];
  totalOccupied: number;
  totalCapacity: number;
  occupancyPct: number;
}

@Component({
  selector: 'app-slot-grid',
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } }],
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatChipsModule,
    MatDialogModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  template: `
    <div class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Lokasi Penyimpanan</h1>
          <p class="page-subtitle">
            Kelola Filing Cabinet sesuai jumlah laci dan kapasitas di kantor Anda. Laci yang sudah
            penuh tidak dapat dipilih lagi sampai ada berkas yang dihapus atau dilunasi.
          </p>
        </div>
        <a matButton="filled" routerLink="/loans/new">
          <mat-icon>add</mat-icon>
          Input Berkas
        </a>
      </div>

      @if (auth.isAdmin()) {
        <section class="m3-card-elevated add-card">
          <div class="add-header">
            <div>
              <h2 class="section-title">Tambah Filing Cabinet Baru</h2>
              <p class="muted-text add-desc">
                Atur nama kabinet, jumlah laci (1–{{ maxLaciPerCabinet }}), dan kapasitas berkas per
                laci (1–{{ maxCapacityPerLaci }}). Contoh: 4 laci × 60 berkas = 240 posisi.
              </p>
            </div>
          </div>
          <div class="add-bar">
            <div class="v2-field field-kabinet">
              <label class="v2-label" for="input-kabinet">Nama Filing Cabinet</label>
              <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
                <input
                  id="input-kabinet"
                  matInput
                  [(ngModel)]="newKabinet"
                  placeholder="FC1"
                  aria-label="Nama Filing Cabinet Baru"
                />
                <mat-hint>Contoh: FC1, FC2, atau KABINET-A</mat-hint>
              </mat-form-field>
            </div>

            <div class="v2-field field-num">
              <label class="v2-label" for="input-laci">Jumlah Laci</label>
              <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
                <input
                  id="input-laci"
                  matInput
                  type="number"
                  min="1"
                  [max]="maxLaciPerCabinet"
                  [(ngModel)]="newLaciCount"
                  aria-label="Jumlah Laci"
                />
                <mat-hint>1–{{ maxLaciPerCabinet }} laci</mat-hint>
              </mat-form-field>
            </div>

            <div class="v2-field field-num">
              <label class="v2-label" for="input-kapasitas">Kapasitas / Laci</label>
              <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
                <input
                  id="input-kapasitas"
                  matInput
                  type="number"
                  min="1"
                  [max]="maxCapacityPerLaci"
                  [(ngModel)]="newCapacityPerLaci"
                  aria-label="Kapasitas per Laci"
                />
                <mat-hint>1–{{ maxCapacityPerLaci }} berkas</mat-hint>
              </mat-form-field>
            </div>

            <div class="add-submit-wrap">
              <button class="btn-add-kabinet" type="button" [disabled]="busy()" (click)="tambahKabinet()">
                <mat-icon>inventory_2</mat-icon>
                <span>Tambah ({{ previewLaciCount() }} Laci × {{ previewCapacity() }})</span>
              </button>
            </div>
          </div>
          @if (previewTotal() > 0) {
            <div class="total-preview-row">
              <span class="total-preview">
                Total yang akan dibuat: <strong>{{ previewTotal() }} posisi berkas</strong>
              </span>
            </div>
          }
        </section>
      }

      @if (slots().length > 0) {
        <section class="m3-card search-toolbar">
          <mat-form-field class="search-field" subscriptSizing="dynamic">
            <mat-icon matPrefix>search</mat-icon>
            <mat-label>Cari CIF, nama, no. pinjaman, slot, atau nomor SK</mat-label>
            <input
              matInput
              [ngModel]="searchInput()"
              (ngModelChange)="onSearchInput($event)"
              placeholder="Mis. C-102, Budi Santoso, SK-80, atau FC1-L2"
              aria-label="Cari berkas di seluruh Filing Cabinet"
            />
            @if (searchInput()) {
              <button
                matIconButton
                matSuffix
                type="button"
                aria-label="Hapus pencarian"
                (click)="clearSearch()"
              >
                <mat-icon>close</mat-icon>
              </button>
            }
          </mat-form-field>

          <mat-chip-listbox
            aria-label="Filter status slot"
            [value]="statusFilter()"
            (change)="onFilterChange($event.value)"
          >
            <mat-chip-option value="SEMUA">Semua ({{ slots().length }})</mat-chip-option>
            <mat-chip-option value="KOSONG">Kosong ({{ emptyCount() }})</mat-chip-option>
            <mat-chip-option value="TERISI">Terisi ({{ occupiedCount() }})</mat-chip-option>
          </mat-chip-listbox>
        </section>

        @if (isSearching()) {
          <section class="m3-card-elevated search-results-card">
            <div class="search-results-head">
              <div>
                <h2 class="section-title">Hasil Pencarian</h2>
                <p class="muted-text search-sub">
                  @if (searchMatches().total === 0) {
                    Tidak ada berkas yang cocok dengan "{{ searchQuery() }}"
                  } @else if (searchMatches().truncated) {
                    Menampilkan {{ searchMatches().items.length }} dari
                    {{ searchMatches().total }} hasil cocok — persempit kata kunci untuk hasil lebih
                    spesifik.
                  } @else {
                    Ditemukan {{ searchMatches().total }} posisi cocok untuk "{{ searchQuery() }}"
                  }
                </p>
              </div>
              <button matButton="text" type="button" (click)="clearSearch()">Tutup</button>
            </div>

            @if (searchMatches().items.length > 0) {
              <div class="search-result-list">
                @for (item of searchMatches().items; track item.kode) {
                  @if (item.status === 'TERISI' && item.loanId) {
                    <button
                      type="button"
                      class="search-result-item"
                      (click)="openLoanDetail(item)"
                    >
                      <div class="result-main">
                        <strong>
                          {{ item.loanNumber || 'Pinjaman #' + item.loanId }}
                          @if (item.cif) {
                            <span class="result-cif">· CIF {{ item.cif }}</span>
                          }
                        </strong>
                        @if (item.namaCustomer && item.namaCustomer !== item.cif) {
                          <span class="muted-text">{{ item.namaCustomer }}</span>
                        }
                      </div>
                      <div class="result-meta">
                        <span class="loc-badge">
                          {{
                            item.kabinetName === 'Lainnya'
                              ? item.laciLabel
                              : item.kabinetName + ' · ' + item.laciLabel
                          }}
                        </span>
                        <span class="slot-code">{{ item.kode }}</span>
                      </div>
                    </button>
                  } @else {
                    <a
                      class="search-result-item empty-result"
                      routerLink="/loans/new"
                      [queryParams]="{ slot: item.kode }"
                    >
                      <div class="result-main">
                        <strong>{{ item.kode }}</strong>
                        <span class="muted-text">Posisi kosong — klik untuk input berkas</span>
                      </div>
                      <div class="result-meta">
                        <span class="loc-badge">
                          {{
                            item.kabinetName === 'Lainnya'
                              ? item.laciLabel
                              : item.kabinetName + ' · ' + item.laciLabel
                          }}
                        </span>
                        <span class="status-badge neutral">KOSONG</span>
                      </div>
                    </a>
                  }
                }
              </div>
            }
          </section>
        }
      }

      @if (loading()) {
        <div class="m3-card-elevated loading-card">
          <mat-progress-bar mode="indeterminate" />
          <p class="muted-text">Memuat peta lokasi penyimpanan…</p>
        </div>
      } @else if (slots().length === 0) {
        <div class="m3-card-elevated empty-state">
          <span class="empty-icon">
            <mat-icon>inventory_2</mat-icon>
          </span>
          <h3>Belum ada Filing Cabinet</h3>
          <p>
            @if (auth.isAdmin()) {
              Tambahkan Filing Cabinet di atas sesuai jumlah laci dan kapasitas berkas di kantor Anda.
            } @else {
              Hubungi Admin untuk menambahkan Filing Cabinet dan kapasitas laci penyimpanan.
            }
          </p>
        </div>
      } @else if (visibleCabinets().length === 0) {
        <div class="m3-card-elevated empty-state">
          <span class="empty-icon">
            <mat-icon>search_off</mat-icon>
          </span>
          <h3>Tidak ada slot dengan status {{ statusFilter() }}</h3>
          <button matButton="tonal" type="button" (click)="statusFilter.set('SEMUA')">
            Tampilkan Semua Slot
          </button>
        </div>
      } @else {
        <mat-accordion multi class="kabinet-accordion">
          @for (cab of visibleCabinets(); track cab.kabinet) {
            <mat-expansion-panel
              class="kabinet-panel"
              [expanded]="isCabinetExpanded(cab)"
              (opened)="setCabinetExpanded(cab.kabinet, true)"
              (closed)="setCabinetExpanded(cab.kabinet, false)"
            >
              <mat-expansion-panel-header class="kabinet-panel-header">
                <mat-panel-title class="kabinet-panel-title">
                  <mat-icon aria-hidden="true" class="kabinet-icon">inventory_2</mat-icon>
                  <span>{{ cab.title }}</span>
                </mat-panel-title>
                <mat-panel-description class="kabinet-panel-desc">
                  <span class="kabinet-meta">
                    {{ cab.laciGroups.length }} laci · {{ cab.totalOccupied }} /
                    {{ cab.totalCapacity }} berkas
                  </span>
                  <span
                    class="status-badge"
                    [class.neutral]="cab.totalOccupied === 0"
                    [class.full]="cab.totalCapacity > 0 && cab.totalOccupied >= cab.totalCapacity"
                  >
                    {{ cab.occupancyPct }}% terpakai
                  </span>
                  @if (auth.isAdmin()) {
                    <button
                      matIconButton
                      type="button"
                      class="delete-btn"
                      [disabled]="busy() || cab.totalOccupied > 0"
                      [attr.aria-label]="'Hapus ' + cab.title"
                      [matTooltip]="
                        cab.totalOccupied > 0
                          ? 'Kosongkan semua berkas aktif terlebih dahulu untuk menghapus'
                          : 'Hapus ' + cab.title
                      "
                      (click)="$event.stopPropagation(); hapusKabinet(cab)"
                    >
                      <mat-icon>delete</mat-icon>
                    </button>
                  }
                </mat-panel-description>
              </mat-expansion-panel-header>

              <ng-template matExpansionPanelContent>
                <div class="laci-list">
                  @for (group of cab.laciGroups; track group.laci) {
                    <section class="laci-card" [class.laci-full]="group.isFull">
                      <div class="laci-head">
                        <div>
                          <div class="laci-title-row">
                            <h3 class="section-title">{{ group.label }}</h3>
                            @if (group.label !== 'Laci ' + group.laci) {
                              <span class="laci-code">{{ group.laci }}</span>
                            }
                            @if (group.isFull) {
                              <span class="status-badge full">PENUH</span>
                            }
                          </div>
                          <p class="muted-text laci-sub">
                            {{ group.occupiedCount }} dari {{ group.capacity }} rak terisi
                            @if (group.isFull) {
                              · Hapus atau lunasi berkas untuk membuka ruang
                            } @else {
                              · Sisa {{ group.capacity - group.occupiedCount }} berkas
                            }
                          </p>
                        </div>

                        <div class="laci-actions">
                          <span
                            class="status-badge"
                            [class.neutral]="group.occupiedCount === 0"
                            [class.full]="group.isFull"
                          >
                            {{ group.occupancyPct }}% terpakai
                          </span>

                          @if (group.isFull) {
                            <button
                              matButton="outlined"
                              type="button"
                              disabled
                              matTooltip="Laci penuh. Hapus atau lunasi berkas di laci ini agar bisa dipilih kembali."
                            >
                              <mat-icon>block</mat-icon>
                              Penuh
                            </button>
                          } @else {
                            <a
                              matButton="tonal"
                              routerLink="/loans/new"
                              [queryParams]="{ laci: group.laci }"
                            >
                              <mat-icon>add</mat-icon>
                              Input
                            </a>
                          }

                          @if (auth.isAdmin()) {
                            <button
                              matIconButton
                              type="button"
                              class="edit-btn"
                              [disabled]="busy()"
                              [attr.aria-label]="'Ubah kapasitas ' + group.label"
                              matTooltip="Ubah kapasitas laci"
                              (click)="editKapasitasLaci(group)"
                            >
                              <mat-icon>tune</mat-icon>
                            </button>

                            <button
                              matIconButton
                              type="button"
                              class="delete-btn"
                              [disabled]="busy() || group.occupiedCount > 0"
                              [attr.aria-label]="'Hapus ' + group.label"
                              [matTooltip]="
                                group.occupiedCount > 0
                                  ? 'Kosongkan berkas aktif di laci ini sebelum menghapus'
                                  : 'Hapus ' + group.label
                              "
                              (click)="hapusLaci(group)"
                            >
                              <mat-icon>delete</mat-icon>
                            </button>
                          }
                        </div>
                      </div>

                      <mat-progress-bar
                        mode="determinate"
                        [value]="group.occupancyPct"
                        class="laci-bar"
                        [class.full-bar]="group.isFull"
                      />

                      @if (shouldShowToggle(group)) {
                        <div class="toggle-row">
                          <button matButton="text" type="button" (click)="toggleLaci(group.laci)">
                            <mat-icon>
                              {{ isExpanded(group) ? 'expand_less' : 'expand_more' }}
                            </mat-icon>
                            {{
                              isExpanded(group)
                                ? 'Sembunyikan daftar posisi'
                                : 'Lihat ' + group.visibleSlots.length + ' posisi berkas'
                            }}
                          </button>
                        </div>
                      }

                      @if (isExpanded(group)) {
                        <div class="rak-grid">
                          @for (s of group.visibleSlots; track s.kode) {
                            @if (s.status === 'TERISI' && s.loanId) {
                              <button
                                type="button"
                                class="rak terisi"
                                (click)="openLoanDetail(s)"
                                [matTooltip]="
                                  (s.namaCustomer ? s.namaCustomer + ' · ' : '') +
                                  'Pinjaman ' +
                                  (s.loanNumber || '#' + s.loanId) +
                                  ' · Klik untuk detail'
                                "
                              >
                                <span class="rak-top">
                                  <strong>{{ s.kode }}</strong>
                                  <mat-icon aria-hidden="true">folder_shared</mat-icon>
                                </span>
                                <small class="rak-cif">{{ s.cif }}</small>
                                @if (s.namaCustomer && s.namaCustomer !== s.cif) {
                                  <small class="rak-loan">{{ s.namaCustomer }}</small>
                                } @else if (s.loanNumber) {
                                  <small class="rak-loan">{{ s.loanNumber }}</small>
                                }
                              </button>
                            } @else {
                              <a
                                class="rak"
                                routerLink="/loans/new"
                                [queryParams]="{ slot: s.kode }"
                                [matTooltip]="
                                  group.isFull
                                    ? 'Laci sudah mencapai batas kapasitas ' +
                                      group.capacity +
                                      ' berkas'
                                    : 'Slot kosong · Klik untuk input berkas'
                                "
                                [class.rak-blocked]="group.isFull"
                                [attr.aria-disabled]="group.isFull ? 'true' : null"
                                (click)="group.isFull && $event.preventDefault()"
                              >
                                <span class="rak-top">
                                  <strong>{{ s.kode }}</strong>
                                  <mat-icon aria-hidden="true">
                                    {{ group.isFull ? 'block' : 'add' }}
                                  </mat-icon>
                                </span>
                                <small class="muted-text">
                                  {{ group.isFull ? 'Penuh' : 'Kosong' }}
                                </small>
                              </a>
                            }
                          }
                        </div>
                      }
                    </section>
                  }
                </div>
              </ng-template>
            </mat-expansion-panel>
          }
        </mat-accordion>
      }
    </div>
  `,
  styles: [
    `
      .add-card {
        padding: 24px;
        margin-bottom: 20px;
      }
      .add-header .section-title {
        margin: 0;
      }
      .add-desc {
        margin: 4px 0 18px;
        font-size: 0.8rem;
        line-height: 1.45;
      }
      .add-bar {
        display: grid;
        grid-template-columns: minmax(220px, 1.4fr) minmax(130px, 0.8fr) minmax(130px, 0.8fr) auto;
        gap: 16px;
        align-items: start;
      }
      .add-submit-wrap {
        padding-top: 20px;
      }
      .btn-add-kabinet {
        height: 40px;
        padding: 0 18px;
        border: none;
        border-radius: 6px;
        background: var(--accent);
        color: #ffffff;
        font-size: 0.85rem;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        white-space: nowrap;
        cursor: pointer;
      }
      .btn-add-kabinet mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .btn-add-kabinet:hover:not(:disabled) {
        background: var(--accent-hover);
      }
      .btn-add-kabinet:disabled {
        background: #e2e8f0;
        color: #94a3b8;
        cursor: not-allowed;
      }
      .total-preview-row {
        margin-top: 16px;
        padding-top: 12px;
        border-top: 1px solid var(--border);
      }
      .total-preview {
        margin: 0;
        font-size: 0.78rem;
        color: var(--ink-muted);
      }
      .total-preview strong {
        color: var(--ink);
        font-weight: 600;
      }
      @media (max-width: 900px) {
        .add-bar {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .field-kabinet,
        .add-submit-wrap {
          grid-column: 1 / -1;
        }
        .add-submit-wrap {
          padding-top: 0;
        }
        .btn-add-kabinet {
          width: 100%;
        }
      }
      @media (max-width: 520px) {
        .add-bar {
          grid-template-columns: 1fr;
        }
      }
      .search-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 16px;
      }
      .search-field {
        flex: 1 1 280px;
        max-width: 480px;
      }
      .search-results-card {
        padding: 18px 20px;
        margin-bottom: 20px;
      }
      .search-results-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .search-results-head .section-title {
        margin: 0;
      }
      .search-sub {
        margin: 2px 0 0;
        font: var(--mat-sys-body-small);
      }
      .search-result-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 420px;
        overflow-y: auto;
      }
      .search-result-item {
        width: 100%;
        font: inherit;
        text-align: left;
        cursor: pointer;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 14px;
        border-radius: 12px;
        text-decoration: none;
        background: var(--mat-sys-surface-container-low);
        border: 1px solid var(--mat-sys-outline-variant);
        color: var(--mat-sys-on-surface);
        transition:
          background-color 150ms ease,
          border-color 150ms ease;
      }
      .search-result-item:hover {
        background: var(--mat-sys-surface-container);
        border-color: var(--mat-sys-primary);
      }
      .result-main {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .result-cif {
        font-weight: 500;
        color: var(--mat-sys-on-surface-variant);
      }
      .result-meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
      }
      .loc-badge {
        padding: 3px 10px;
        border-radius: 999px;
        font: var(--mat-sys-label-small);
        font-weight: 600;
        background: var(--mat-sys-secondary-container);
        color: var(--mat-sys-on-secondary-container);
      }
      .slot-code {
        padding: 3px 10px;
        border-radius: 999px;
        font: var(--mat-sys-label-small);
        font-weight: 600;
        background: var(--mat-sys-primary-container);
        color: var(--mat-sys-on-primary-container);
      }
      .loading-card {
        overflow: hidden;
      }
      .loading-card p {
        margin: 16px 20px;
      }
      .kabinet-accordion {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .kabinet-panel {
        border-radius: 16px !important;
        border: 1px solid var(--mat-sys-outline-variant);
        box-shadow: var(--mat-sys-level1) !important;
        overflow: hidden;
      }
      .kabinet-panel::before {
        display: none;
      }
      .kabinet-panel-header {
        min-height: 68px;
        padding: 10px 20px;
      }
      .kabinet-panel-title {
        display: flex;
        align-items: center;
        gap: 10px;
        font: var(--mat-sys-title-medium);
        font-weight: 600;
        color: var(--mat-sys-on-surface);
      }
      .kabinet-icon {
        color: var(--mat-sys-primary);
      }
      .kabinet-panel-desc {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 10px;
        margin-right: 8px;
      }
      .kabinet-meta {
        font: var(--mat-sys-body-small);
        color: var(--mat-sys-on-surface-variant);
      }
      .edit-btn {
        color: var(--ink-muted);
      }
      .edit-btn:hover:not([disabled]) {
        color: var(--accent);
        background: var(--accent-soft);
      }
      .delete-btn {
        color: var(--mat-sys-error);
      }
      .delete-btn[disabled] {
        color: var(--mat-sys-on-surface-variant);
        opacity: 0.4;
      }
      .laci-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 4px 0 8px;
      }
      .laci-card {
        padding: 16px 18px;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 14px;
        background: var(--mat-sys-surface-container-low);
      }
      .laci-card.laci-full {
        border-color: var(--mat-sys-error);
      }
      .laci-head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .laci-title-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
      }
      .laci-head .section-title {
        margin: 0;
      }
      .laci-code {
        font: var(--mat-sys-label-small);
        color: var(--mat-sys-on-surface-variant);
        background: var(--mat-sys-surface-container-highest);
        padding: 2px 8px;
        border-radius: 6px;
      }
      .laci-sub {
        margin: 4px 0 0;
        font: var(--mat-sys-body-small);
      }
      .laci-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .status-badge.full {
        background: var(--mat-sys-error-container);
        color: var(--mat-sys-on-error-container);
      }
      .laci-bar {
        margin: 12px 0 6px;
      }
      .laci-bar.full-bar {
        --mat-progress-bar-active-indicator-color: var(--mat-sys-error);
      }
      .toggle-row {
        margin-top: 2px;
      }
      .rak-grid {
        margin-top: 10px;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
        gap: 10px;
      }
      .rak {
        width: 100%;
        font: inherit;
        text-align: left;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 6px;
        border: 1px dashed var(--mat-sys-outline);
        border-radius: 12px;
        padding: 12px;
        min-height: 82px;
        text-decoration: none;
        background: var(--mat-sys-surface-container-lowest);
        color: var(--mat-sys-on-surface);
        transition:
          background-color 150ms ease,
          border-color 150ms ease,
          transform 150ms ease;
      }
      .rak:hover {
        background: var(--mat-sys-surface-container);
        border-color: var(--mat-sys-primary);
        transform: translateY(-1px);
      }
      .rak.terisi {
        border-style: solid;
        border-color: var(--mat-sys-primary);
        background: var(--mat-sys-primary-container);
        color: var(--mat-sys-on-primary-container);
      }
      .rak.rak-blocked {
        opacity: 0.55;
        cursor: not-allowed;
        pointer-events: auto;
      }
      .rak.rak-blocked:hover {
        background: var(--mat-sys-surface-container-lowest);
        border-color: var(--mat-sys-outline);
        transform: none;
      }
      .rak-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .rak-top mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        opacity: 0.75;
      }
      .rak-cif,
      .rak-loan {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .rak-loan {
        opacity: 0.85;
      }
      @media (max-width: 639.98px) {
        .kabinet-panel-header {
          height: auto;
          padding: 12px 16px;
        }
        .kabinet-meta {
          display: none;
        }
      }
    `,
  ],
})
export class SlotGridComponent implements OnInit {
  readonly auth = inject(AuthService);
  private slotSvc = inject(SlotService);
  private loanSvc = inject(LoanService);
  private cifSvc = inject(CifService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  readonly maxLaciPerCabinet = MAX_LACI_PER_CABINET;
  readonly maxCapacityPerLaci = MAX_CAPACITY_PER_LACI;

  slots = signal<SlotDisplay[]>([]);
  statusFilter = signal<SlotFilter>('SEMUA');
  loading = signal(true);
  busy = signal(false);
  expandedCabinets = signal<Record<string, boolean>>({});
  expandedLaci = signal<Record<string, boolean>>({});

  searchInput = signal('');
  searchQuery = signal('');
  private searchSubject = new Subject<string>();

  newKabinet = 'FC1';
  newLaciCount = LACI_PER_CABINET;
  newCapacityPerLaci = CAPACITY_PER_LACI;

  isSearching = computed(() => this.searchQuery().trim().length > 0);
  emptyCount = computed(() => this.slots().filter((s) => s.status === 'KOSONG').length);
  occupiedCount = computed(() => this.slots().filter((s) => s.status === 'TERISI').length);

  searchMatches = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) {
      return { items: [] as SlotDisplay[], total: 0, truncated: false };
    }
    const filter = this.statusFilter();
    const allMatches: SlotDisplay[] = [];
    for (const s of this.slots()) {
      if (filter !== 'SEMUA' && s.status !== filter) continue;
      if (s.searchText.includes(q)) {
        allMatches.push(s);
      }
    }
    return {
      items: allMatches.slice(0, MAX_SEARCH_RESULTS),
      total: allMatches.length,
      truncated: allMatches.length > MAX_SEARCH_RESULTS,
    };
  });

  visibleGroups = computed<LaciGroup[]>(() => {
    const grouped: Record<string, SlotDisplay[]> = {};
    for (const s of this.slots()) {
      (grouped[s.laci] ??= []).push(s);
    }

    const filter = this.statusFilter();
    return Object.keys(grouped)
      .sort(compareNatural)
      .map((laci) => {
        const allSlots = [...grouped[laci]].sort((a, b) => a.rak - b.rak);
        const kabinet = resolveKabinet(allSlots[0]);
        const label = formatLaciLabel(laci, kabinet);
        const visibleSlots =
          filter === 'SEMUA' ? allSlots : allSlots.filter((s) => s.status === filter);
        const occupiedCount = allSlots.filter((s) => s.status === 'TERISI').length;
        const capacity = allSlots.length;
        const hasEmpty = allSlots.some((s) => s.status === 'KOSONG');
        const isFull = occupiedCount >= capacity || !hasEmpty;
        const occupancyPct =
          capacity > 0 ? Math.min(100, Math.round((occupiedCount / capacity) * 100)) : 0;
        return {
          laci,
          kabinet,
          label,
          allSlots,
          visibleSlots,
          occupiedCount,
          capacity,
          isFull,
          occupancyPct,
        };
      })
      .filter((group) => group.visibleSlots.length > 0);
  });

  visibleCabinets = computed<KabinetGroup[]>(() => {
    const byKabinet = new Map<string, LaciGroup[]>();
    for (const group of this.visibleGroups()) {
      const list = byKabinet.get(group.kabinet);
      if (list) list.push(group);
      else byKabinet.set(group.kabinet, [group]);
    }

    return [...byKabinet.entries()]
      .sort(([a], [b]) => {
        if (a === 'Lainnya') return 1;
        if (b === 'Lainnya') return -1;
        return compareNatural(a, b);
      })
      .map(([kabinet, laciGroups]) => {
        const totalOccupied = laciGroups.reduce((sum, g) => sum + g.occupiedCount, 0);
        const totalCapacity = laciGroups.reduce((sum, g) => sum + g.capacity, 0);
        const occupancyPct =
          totalCapacity > 0 ? Math.min(100, Math.round((totalOccupied / totalCapacity) * 100)) : 0;
        const title = kabinet === 'Lainnya' ? 'Laci Tambahan' : `Filing Cabinet ${kabinet}`;
        return { kabinet, title, laciGroups, totalOccupied, totalCapacity, occupancyPct };
      });
  });

  constructor() {
    this.searchSubject
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((q) => {
        this.searchQuery.set(q);
      });
  }

  async ngOnInit() {
    this.route.queryParamMap.subscribe((params) => {
      const filter = params.get('filter');
      if (filter === 'KOSONG' || filter === 'TERISI') {
        this.statusFilter.set(filter);
      } else {
        this.statusFilter.set('SEMUA');
      }
    });
    await this.refresh();
  }

  previewLaciCount(): number {
    const n = Number(this.newLaciCount);
    return Number.isInteger(n) && n >= 1 ? n : 0;
  }

  previewCapacity(): number {
    const n = Number(this.newCapacityPerLaci);
    return Number.isInteger(n) && n >= 1 ? n : 0;
  }

  previewTotal(): number {
    return this.previewLaciCount() * this.previewCapacity();
  }

  onSearchInput(value: string): void {
    this.searchInput.set(value);
    this.searchSubject.next(value);
  }

  clearSearch(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.searchSubject.next('');
  }

  onFilterChange(value: SlotFilter | undefined): void {
    this.statusFilter.set(value ?? 'SEMUA');
  }

  isCabinetExpanded(cab: KabinetGroup): boolean {
    const explicit = this.expandedCabinets()[cab.kabinet];
    if (explicit !== undefined) return explicit;
    return this.visibleCabinets().length === 1 && cab.totalCapacity <= 12;
  }

  setCabinetExpanded(kabinet: string, expanded: boolean): void {
    this.expandedCabinets.update((map) => {
      if (map[kabinet] === expanded) return map;
      return { ...map, [kabinet]: expanded };
    });
  }

  shouldShowToggle(group: LaciGroup): boolean {
    return group.allSlots.length > 12;
  }

  isExpanded(group: LaciGroup): boolean {
    const explicit = this.expandedLaci()[group.laci];
    if (explicit !== undefined) return explicit;
    if (this.statusFilter() === 'TERISI' && group.visibleSlots.length <= 12) return true;
    return group.allSlots.length <= 12;
  }

  toggleLaci(laci: string): void {
    const current = this.visibleGroups().find((g) => g.laci === laci);
    const next = current ? !this.isExpanded(current) : true;
    this.expandedLaci.update((map) => ({ ...map, [laci]: next }));
  }

  async refresh() {
    this.loading.set(true);
    try {
      const [slots, loans, cifs, allJaminan] = await Promise.all([
        this.slotSvc.getAll(),
        this.loanSvc.getAll(),
        this.cifSvc.getAll(),
        this.loanSvc.getAllJaminan?.() ?? Promise.resolve([]),
      ]);
      const loanNumbers = new Map(loans.map((l) => [l.id, l.numberLoan]));
      const cifNames = new Map(cifs.map((c) => [c.cif, c.nama]));
      const jaminanTextByLoan = new Map<number, string>();
      for (const j of allJaminan) {
        const prev = jaminanTextByLoan.get(j.loanId) ?? '';
        jaminanTextByLoan.set(j.loanId, `${prev} ${j.jenis} ${j.nama} ${j.nomor}`);
      }
      this.slots.set(
        slots.map((s) => {
          const kabinetName = resolveKabinet(s);
          const laciLabel = formatLaciLabel(s.laci, kabinetName);
          const loanNumber = s.loanId ? loanNumbers.get(s.loanId) : undefined;
          const namaCustomer = s.cif ? cifNames.get(s.cif) : undefined;
          const jaminanText = s.loanId ? (jaminanTextByLoan.get(s.loanId) ?? '') : '';
          const searchText = [
            s.kode,
            s.laci,
            kabinetName,
            laciLabel,
            s.cif ?? '',
            namaCustomer ?? '',
            loanNumber ?? '',
            jaminanText,
          ]
            .join(' ')
            .toLowerCase();
          return {
            ...s,
            kabinetName,
            laciLabel,
            loanNumber,
            namaCustomer,
            searchText,
          };
        }),
      );
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal memuat lokasi penyimpanan.'), 'OK', {
        duration: 5000,
      });
    } finally {
      this.loading.set(false);
    }
  }

  openLoanDetail(slot: SlotDisplay): void {
    if (!slot.loanId) return;
    this.dialog.open<LoanDetailDialogComponent, LoanDetailDialogData>(LoanDetailDialogComponent, {
      width: '680px',
      maxWidth: '95vw',
      panelClass: 'loan-modal-panel',
      data: {
        loanId: slot.loanId,
        numberLoan: slot.loanNumber || `Pinjaman #${slot.loanId}`,
        cif: slot.cif || '-',
      },
    });
  }

  async tambahKabinet() {
    if (!this.auth.isAdmin() || this.busy()) return;
    const kabinet = this.newKabinet.trim().toUpperCase().replace(/\s+/g, '-');
    const laciCount = Number(this.newLaciCount);
    const capacityPerLaci = Number(this.newCapacityPerLaci);
    this.busy.set(true);
    try {
      const res = await this.slotSvc.seedCabinet(kabinet, laciCount, capacityPerLaci);
      await this.refresh();
      const message =
        res.added > 0
          ? `Berhasil menambah Filing Cabinet ${kabinet} (${res.laciCount} laci × ${res.capacityPerLaci} berkas = ${res.added} posisi).`
          : `Filing Cabinet ${kabinet} (${res.laciCount} laci × ${res.capacityPerLaci} berkas) sudah tersedia.`;
      this.snack.open(message, 'OK', { duration: 4000 });
      this.suggestNextKabinet(kabinet);
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal menambah Filing Cabinet.'), 'OK', {
        duration: 5000,
      });
    } finally {
      this.busy.set(false);
    }
  }

  async editKapasitasLaci(group: LaciGroup) {
    if (!this.auth.isAdmin() || this.busy()) return;
    const newCapacity = await firstValueFrom(
      this.dialog
        .open(EditLaciCapacityDialogComponent, {
          width: '440px',
          maxWidth: '94vw',
          data: {
            laci: group.laci,
            label: group.label,
            currentCapacity: group.capacity,
            occupiedCount: group.occupiedCount,
          },
        })
        .afterClosed(),
    );
    if (newCapacity === undefined || newCapacity === group.capacity) return;

    this.busy.set(true);
    try {
      const res = await this.slotSvc.resizeLaci(group.laci, newCapacity);
      await this.refresh();
      const diffText =
        res.added > 0
          ? `+${res.added} posisi kosong`
          : res.removed > 0
            ? `-${res.removed} posisi kosong`
            : 'tidak ada perubahan';
      this.snack.open(
        `Kapasitas ${group.label} diubah dari ${res.previous} menjadi ${res.current} berkas (${diffText}).`,
        'OK',
        { duration: 4000 },
      );
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal mengubah kapasitas laci.'), 'OK', {
        duration: 5000,
      });
    } finally {
      this.busy.set(false);
    }
  }

  async hapusLaci(group: LaciGroup) {
    if (!this.auth.isAdmin() || this.busy() || group.occupiedCount > 0) return;
    const confirmed = await firstValueFrom(
      this.dialog
        .open(ConfirmDialogComponent, {
          width: '420px',
          data: {
            title: `Hapus ${group.label}`,
            message: `Seluruh ${group.allSlots.length} posisi kosong di ${group.label} (${group.laci}) akan dihapus.`,
            confirmLabel: 'Hapus Laci',
            tone: 'warn',
            icon: 'delete',
          },
        })
        .afterClosed(),
    );
    if (!confirmed) return;

    this.busy.set(true);
    try {
      const removed = await this.slotSvc.deleteLaci(group.laci);
      await this.refresh();
      this.snack.open(`${group.label} (${removed} posisi) berhasil dihapus.`, 'OK', {
        duration: 3000,
      });
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal menghapus laci.'), 'OK', { duration: 5000 });
    } finally {
      this.busy.set(false);
    }
  }

  async hapusKabinet(cab: KabinetGroup) {
    if (!this.auth.isAdmin() || this.busy() || cab.totalOccupied > 0) return;
    const confirmed = await firstValueFrom(
      this.dialog
        .open(ConfirmDialogComponent, {
          width: '420px',
          data: {
            title: `Hapus ${cab.title}`,
            message: `Seluruh ${cab.laciGroups.length} laci kosong (${cab.totalCapacity} posisi) di ${cab.title} akan dihapus.`,
            confirmLabel: 'Hapus',
            tone: 'warn',
            icon: 'delete',
          },
        })
        .afterClosed(),
    );
    if (!confirmed) return;

    this.busy.set(true);
    try {
      const removed = await this.slotSvc.deleteKabinet(cab.kabinet);
      await this.refresh();
      this.snack.open(`${cab.title} (${removed} posisi) berhasil dihapus.`, 'OK', {
        duration: 3000,
      });
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal menghapus Filing Cabinet.'), 'OK', {
        duration: 5000,
      });
    } finally {
      this.busy.set(false);
    }
  }

  private suggestNextKabinet(current: string): void {
    const match = /^(.*?)(\d+)$/.exec(current);
    if (match) {
      this.newKabinet = `${match[1]}${Number(match[2]) + 1}`;
    }
  }
}
