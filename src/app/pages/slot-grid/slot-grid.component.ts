import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Slot } from '../../models';
import { LoanService } from '../../services/loan.service';
import { SlotService } from '../../services/slot.service';
import { errorMessage } from '../../utils/error-message';

type SlotFilter = 'SEMUA' | 'KOSONG' | 'TERISI';

interface SlotDisplay extends Slot {
  loanNumber?: string;
}

interface LaciGroup {
  laci: string;
  allSlots: SlotDisplay[];
  visibleSlots: SlotDisplay[];
  occupiedCount: number;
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
            Kelola laci dan rak fisik. Klik slot terisi untuk membuka detail pinjaman, atau slot
            kosong untuk input berkas.
          </p>
        </div>
        <a matButton="filled" routerLink="/loans/new">
          <mat-icon>add</mat-icon>
          Input Berkas
        </a>
      </div>

      <section class="m3-card-elevated add-card">
        <h2 class="section-title">Tambah Laci / Rak Baru</h2>
        <div class="add-bar">
          <mat-form-field>
            <mat-label>Nama Laci</mat-label>
            <input matInput [(ngModel)]="newLaci" placeholder="A" aria-label="Nama Laci Baru" />
            <mat-hint>Contoh: A, B, C atau L1</mat-hint>
          </mat-form-field>

          <mat-form-field>
            <mat-label>Jumlah Rak</mat-label>
            <input
              matInput
              type="number"
              min="1"
              max="200"
              [(ngModel)]="newRakCount"
              aria-label="Jumlah Rak"
            />
            <mat-hint>1 sampai 200 rak per laci</mat-hint>
          </mat-form-field>

          <button matButton="filled" type="button" [disabled]="busy()" (click)="tambahLaci()">
            <mat-icon>add</mat-icon>
            Tambah Rak
          </button>
        </div>
      </section>

      @if (slots().length > 0) {
        <div class="toolbar-row">
          <mat-chip-listbox
            aria-label="Filter status slot"
            [value]="statusFilter()"
            (change)="onFilterChange($event.value)"
          >
            <mat-chip-option value="SEMUA">Semua ({{ slots().length }})</mat-chip-option>
            <mat-chip-option value="KOSONG">Kosong ({{ emptyCount() }})</mat-chip-option>
            <mat-chip-option value="TERISI">Terisi ({{ occupiedCount() }})</mat-chip-option>
          </mat-chip-listbox>
        </div>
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
          <h3>Belum ada laci penyimpanan</h3>
          <p>Tambahkan laci dan jumlah rak di formulir di atas untuk mulai menempatkan berkas.</p>
        </div>
      } @else if (visibleGroups().length === 0) {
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
        <div class="laci-list">
          @for (group of visibleGroups(); track group.laci) {
            <section class="m3-card-elevated laci-card">
              <div class="laci-head">
                <div>
                  <h2 class="section-title">Laci {{ group.laci }}</h2>
                  <p class="muted-text laci-sub">
                    {{ group.occupiedCount }} dari {{ group.allSlots.length }} rak terisi
                  </p>
                </div>
                <span class="status-badge" [class.neutral]="group.occupiedCount === 0">
                  {{ group.occupancyPct }}% terpakai
                </span>
              </div>

              <mat-progress-bar mode="determinate" [value]="group.occupancyPct" class="laci-bar" />

              <div class="rak-grid">
                @for (s of group.visibleSlots; track s.kode) {
                  @if (s.status === 'TERISI' && s.loanId) {
                    <a
                      class="rak terisi"
                      [routerLink]="['/loans', s.loanId]"
                      [matTooltip]="
                        'Pinjaman ' + (s.loanNumber || '#' + s.loanId) + ' · Klik untuk detail'
                      "
                    >
                      <span class="rak-top">
                        <strong>{{ s.kode }}</strong>
                        <mat-icon aria-hidden="true">folder_shared</mat-icon>
                      </span>
                      <small class="rak-cif">{{ s.cif }}</small>
                      @if (s.loanNumber) {
                        <small class="rak-loan">{{ s.loanNumber }}</small>
                      }
                    </a>
                  } @else {
                    <a
                      class="rak"
                      routerLink="/loans/new"
                      [queryParams]="{ slot: s.kode }"
                      matTooltip="Slot kosong · Klik untuk input berkas"
                    >
                      <span class="rak-top">
                        <strong>{{ s.kode }}</strong>
                        <mat-icon aria-hidden="true">add</mat-icon>
                      </span>
                      <small class="muted-text">Kosong</small>
                    </a>
                  }
                }
              </div>
            </section>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .add-card {
        padding: 20px;
        margin-bottom: 20px;
      }
      .add-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        align-items: flex-start;
      }
      .add-bar mat-form-field {
        flex: 1 1 200px;
        max-width: 260px;
      }
      .add-bar button {
        margin-top: 6px;
      }
      .toolbar-row {
        margin-bottom: 16px;
      }
      .loading-card {
        overflow: hidden;
      }
      .loading-card p {
        margin: 16px 20px;
      }
      .laci-list {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .laci-card {
        padding: 20px;
      }
      .laci-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .laci-head .section-title {
        margin: 0;
      }
      .laci-sub {
        margin: 2px 0 0;
        font: var(--mat-sys-body-small);
      }
      .laci-bar {
        margin: 12px 0 16px;
      }
      .rak-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
        gap: 10px;
      }
      .rak {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 6px;
        border: 1px dashed var(--mat-sys-outline);
        border-radius: 12px;
        padding: 12px;
        min-height: 82px;
        text-decoration: none;
        background: var(--mat-sys-surface-container-low);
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
    `,
  ],
})
export class SlotGridComponent implements OnInit {
  private slotSvc = inject(SlotService);
  private loanSvc = inject(LoanService);
  private snack = inject(MatSnackBar);
  private route = inject(ActivatedRoute);

  slots = signal<SlotDisplay[]>([]);
  statusFilter = signal<SlotFilter>('SEMUA');
  loading = signal(true);
  busy = signal(false);
  newLaci = 'A';
  newRakCount = 4;

  emptyCount = computed(() => this.slots().filter((s) => s.status === 'KOSONG').length);
  occupiedCount = computed(() => this.slots().filter((s) => s.status === 'TERISI').length);

  visibleGroups = computed<LaciGroup[]>(() => {
    const grouped: Record<string, SlotDisplay[]> = {};
    for (const s of this.slots()) {
      (grouped[s.laci] ??= []).push(s);
    }

    const filter = this.statusFilter();
    return Object.keys(grouped)
      .sort()
      .map((laci) => {
        const allSlots = [...grouped[laci]].sort((a, b) => a.rak - b.rak);
        const visibleSlots =
          filter === 'SEMUA' ? allSlots : allSlots.filter((s) => s.status === filter);
        const occupiedCount = allSlots.filter((s) => s.status === 'TERISI').length;
        const occupancyPct =
          allSlots.length > 0 ? Math.round((occupiedCount / allSlots.length) * 100) : 0;
        return { laci, allSlots, visibleSlots, occupiedCount, occupancyPct };
      })
      .filter((group) => group.visibleSlots.length > 0);
  });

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

  onFilterChange(value: SlotFilter | undefined): void {
    this.statusFilter.set(value ?? 'SEMUA');
  }

  async refresh() {
    this.loading.set(true);
    try {
      const [slots, loans] = await Promise.all([this.slotSvc.getAll(), this.loanSvc.getAll()]);
      const loanNumbers = new Map(loans.map((l) => [l.id, l.numberLoan]));
      this.slots.set(
        slots.map((s) => ({
          ...s,
          loanNumber: s.loanId ? loanNumbers.get(s.loanId) : undefined,
        })),
      );
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal memuat lokasi penyimpanan.'), 'OK', {
        duration: 5000,
      });
    } finally {
      this.loading.set(false);
    }
  }

  async tambahLaci() {
    if (this.busy()) return;
    const laci = this.newLaci.trim().toUpperCase();
    const count = Number(this.newRakCount);
    this.busy.set(true);
    try {
      const added = await this.slotSvc.seed(laci, count);
      await this.refresh();
      const message =
        added > 0
          ? `Berhasil menambah ${added} slot di laci ${laci}.`
          : `Semua slot laci ${laci} (1-${count}) sudah ada.`;
      this.snack.open(message, 'OK', { duration: 3000 });
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal menambah slot.'), 'OK', { duration: 5000 });
    } finally {
      this.busy.set(false);
    }
  }
}
