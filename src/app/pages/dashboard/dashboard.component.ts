import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BackupService } from '../../services/backup.service';
import { DashboardService, DashboardStats } from '../../services/dashboard.service';
import { errorMessage } from '../../utils/error-message';

const BACKUP_REMINDER_DAYS = 7;

@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule],
  template: `
    <div class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Dashboard</h1>
          <p class="page-subtitle">Ringkasan arsip jaminan dan kapasitas penyimpanan berkas.</p>
        </div>
        <a matButton="filled" routerLink="/loans/new">
          <mat-icon>add</mat-icon>
          Input Berkas
        </a>
      </div>

      @if (error()) {
        <div class="m3-callout error">
          <div class="m3-callout-body">
            <mat-icon>error_outline</mat-icon>
            <span>{{ error() }}</span>
          </div>
        </div>
      }

      @if (backupWarning(); as warning) {
        <div class="m3-callout">
          <div class="m3-callout-body">
            <mat-icon>warning</mat-icon>
            <span>{{ warning }}</span>
          </div>
          <a matButton="tonal" routerLink="/backup">
            <mat-icon>backup</mat-icon>
            Buka Backup
          </a>
        </div>
      }

      <div class="stats-grid">
        <a class="stat-card" routerLink="/loans">
          <div class="stat-top">
            <span class="stat-icon">
              <mat-icon>people</mat-icon>
            </span>
            <mat-icon class="stat-arrow">chevron_right</mat-icon>
          </div>
          <span class="stat-label">Total CIF</span>
          <span class="stat-value tabular-nums">{{ stats().cif }}</span>
        </a>

        <a class="stat-card" routerLink="/loans" [queryParams]="{ status: 'AKTIF' }">
          <div class="stat-top">
            <span class="stat-icon primary">
              <mat-icon>assignment</mat-icon>
            </span>
            <mat-icon class="stat-arrow">chevron_right</mat-icon>
          </div>
          <span class="stat-label">Pinjaman Aktif</span>
          <span class="stat-value tabular-nums">{{ stats().aktif }}</span>
        </a>

        <a class="stat-card" routerLink="/loans" [queryParams]="{ status: 'LUNAS' }">
          <div class="stat-top">
            <span class="stat-icon neutral">
              <mat-icon>task_alt</mat-icon>
            </span>
            <mat-icon class="stat-arrow">chevron_right</mat-icon>
          </div>
          <span class="stat-label">Pinjaman Lunas</span>
          <span class="stat-value tabular-nums">{{ stats().lunas }}</span>
        </a>

        <a class="stat-card" routerLink="/slots" [queryParams]="{ filter: 'TERISI' }">
          <div class="stat-top">
            <span class="stat-icon tertiary">
              <mat-icon>inventory_2</mat-icon>
            </span>
            <mat-icon class="stat-arrow">chevron_right</mat-icon>
          </div>
          <span class="stat-label">Slot Terpakai</span>
          <span class="stat-value tabular-nums">{{ stats().terpakai }}</span>
        </a>

        <a class="stat-card" routerLink="/slots" [queryParams]="{ filter: 'KOSONG' }">
          <div class="stat-top">
            <span class="stat-icon">
              <mat-icon>inbox</mat-icon>
            </span>
            <mat-icon class="stat-arrow">chevron_right</mat-icon>
          </div>
          <span class="stat-label">Slot Kosong</span>
          <span class="stat-value tabular-nums">{{ stats().kosong }}</span>
        </a>
      </div>

      <div class="overview-grid">
        <section class="m3-card-elevated panel-card">
          <div class="panel-head">
            <div>
              <h2 class="section-title">Portofolio &amp; Kapasitas</h2>
              <p class="muted-text panel-desc">Total nilai plafon aktif dan okupansi rak arsip.</p>
            </div>
            <span class="stat-icon primary">
              <mat-icon>account_balance_wallet</mat-icon>
            </span>
          </div>

          <div class="plafon-box">
            <span class="plafon-label">Total Plafon Pinjaman Aktif</span>
            <strong class="plafon-value tabular-nums">
              {{ stats().totalPlafonAktif | currency: 'IDR' : 'symbol' : '1.0-0' }}
            </strong>
          </div>

          <div class="capacity-box">
            <div class="capacity-head">
              <span>Okupansi Slot Penyimpanan</span>
              <span class="tabular-nums">
                @if (totalSlots() > 0) {
                  {{ stats().terpakai }} / {{ totalSlots() }} slot ({{ slotOccupancyPct() }}%)
                } @else {
                  Belum ada slot dibuat
                }
              </span>
            </div>
            <mat-progress-bar mode="determinate" [value]="slotOccupancyPct()" />
            @if (totalSlots() === 0) {
              <div class="capacity-cta">
                <a matButton="outlined" routerLink="/slots">
                  <mat-icon>add</mat-icon>
                  Buat Laci &amp; Rak
                </a>
              </div>
            }
          </div>
        </section>

        <section class="m3-card-elevated panel-card">
          <div class="panel-head">
            <div>
              <h2 class="section-title">Pinjaman Terbaru</h2>
              <p class="muted-text panel-desc">5 pencatatan arsip kredit terakhir.</p>
            </div>
            <a matButton="text" routerLink="/loans">Lihat Semua</a>
          </div>

          @if (loading()) {
            <p class="muted-text">Memuat ringkasan…</p>
          } @else if (stats().recentLoans.length === 0) {
            <div class="empty-state compact-empty">
              <span class="empty-icon">
                <mat-icon>folder_open</mat-icon>
              </span>
              <h3>Belum ada arsip pinjaman</h3>
              <p>Mulai dengan membuat slot penyimpanan lalu input berkas jaminan pertama.</p>
              <a matButton="tonal" routerLink="/loans/new">
                <mat-icon>add</mat-icon>
                Input Berkas Pertama
              </a>
            </div>
          } @else {
            <div class="recent-list">
              @for (loan of stats().recentLoans; track loan.id) {
                <a class="recent-item" [routerLink]="['/loans', loan.id]">
                  <div class="recent-main">
                    <strong>{{ loan.numberLoan }}</strong>
                    <span class="muted-text">
                      {{ loan.cif }}
                      @if (loan.namaCustomer && loan.namaCustomer !== loan.cif) {
                        · {{ loan.namaCustomer }}
                      }
                    </span>
                  </div>
                  <div class="recent-meta">
                    <span class="status-badge" [class.neutral]="loan.status === 'LUNAS'">
                      {{ loan.status }}
                    </span>
                    @if (loan.slotKode) {
                      <span class="slot-chip">{{ loan.slotKode }}</span>
                    }
                  </div>
                </a>
              }
            </div>
          }
        </section>
      </div>

      <div class="insights-grid">
        <section class="m3-card-elevated panel-card">
          <div class="panel-head">
            <div>
              <h2 class="section-title">Ringkasan Jenis Jaminan</h2>
              <p class="muted-text panel-desc">
                Jumlah dokumen jaminan pada pinjaman aktif ({{ totalJaminanAktif() }} dokumen).
              </p>
            </div>
            <span class="stat-icon tertiary">
              <mat-icon>description</mat-icon>
            </span>
          </div>

          <div class="jenis-list">
            @for (item of stats().jaminanByJenis; track item.jenis) {
              <a
                class="jenis-row"
                routerLink="/loans"
                [queryParams]="{ jenis: item.jenis }"
              >
                <div class="jenis-main">
                  <strong>{{ item.jenis }}</strong>
                  <span class="muted-text tabular-nums">
                    Asli: {{ item.asli }} · Copy: {{ item.copy }}
                  </span>
                </div>
                <div class="jenis-meta">
                  <span class="jenis-total tabular-nums">{{ item.total }}</span>
                  <mat-icon class="stat-arrow">chevron_right</mat-icon>
                </div>
              </a>
            }
          </div>
        </section>

        <section class="m3-card-elevated panel-card">
          <div class="panel-head">
            <div>
              <h2 class="section-title">Laci Hampir Penuh</h2>
              <p class="muted-text panel-desc">
                Laci dengan keterisian &ge; 80% atau sudah penuh.
              </p>
            </div>
            <a matButton="text" routerLink="/slots">Kelola Laci</a>
          </div>

          @if (loading()) {
            <p class="muted-text">Memeriksa kapasitas laci…</p>
          } @else if (stats().nearlyFullLaci.length === 0) {
            <div class="empty-state compact-empty">
              <span class="empty-icon">
                <mat-icon>check_circle</mat-icon>
              </span>
              <h3>
                @if (totalSlots() === 0) {
                  Belum ada laci dibuat
                } @else {
                  Semua laci masih longgar
                }
              </h3>
              <p>
                @if (totalSlots() === 0) {
                  Tambahkan Filing Cabinet di halaman Lokasi Arsip untuk mulai menyimpan berkas.
                } @else {
                  Belum ada laci yang mencapai 80% kapasitas.
                }
              </p>
            </div>
          } @else {
            <div class="laci-alert-list">
              @for (laci of stats().nearlyFullLaci; track laci.laci) {
                <div class="laci-alert-item" [class.full]="laci.isFull">
                  <div class="laci-alert-top">
                    <div class="laci-alert-title">
                      <strong>{{ laci.laci }}</strong>
                      <span class="muted-text">{{ laci.kabinet }} · {{ laci.label }}</span>
                    </div>
                    <span class="status-badge" [class.danger]="laci.isFull" [class.warn]="!laci.isFull">
                      {{ laci.isFull ? 'PENUH' : 'HAMPIR PENUH' }}
                    </span>
                  </div>
                  <div class="capacity-head">
                    <span class="muted-text tabular-nums">
                      {{ laci.occupiedCount }} / {{ laci.capacity }} berkas
                    </span>
                    <strong class="tabular-nums">{{ laci.occupancyPct }}%</strong>
                  </div>
                  <mat-progress-bar
                    mode="determinate"
                    [value]="laci.occupancyPct"
                    [class.bar-danger]="laci.isFull"
                  />
                </div>
              }
            </div>
          }
        </section>
      </div>
    </div>
  `,
  styles: [
    `
      .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
        gap: 16px;
        margin-bottom: 24px;
      }
      .stat-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 18px 20px;
        border-radius: 16px;
        text-decoration: none;
        background: var(--mat-sys-surface-container-low);
        color: var(--mat-sys-on-surface);
        border: 1px solid var(--mat-sys-outline-variant);
        transition:
          background-color 150ms ease,
          border-color 150ms ease,
          transform 150ms ease;
      }
      .stat-card:hover {
        background: var(--mat-sys-surface-container);
        border-color: var(--mat-sys-primary);
        transform: translateY(-1px);
      }
      .stat-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .stat-icon {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--mat-sys-secondary-container);
        color: var(--mat-sys-on-secondary-container);
      }
      .stat-icon.primary {
        background: var(--mat-sys-primary-container);
        color: var(--mat-sys-on-primary-container);
      }
      .stat-icon.tertiary {
        background: var(--mat-sys-tertiary-container);
        color: var(--mat-sys-on-tertiary-container);
      }
      .stat-icon.neutral {
        background: var(--mat-sys-surface-container-highest);
        color: var(--mat-sys-on-surface-variant);
      }
      .stat-arrow {
        color: var(--mat-sys-on-surface-variant);
      }
      .stat-label {
        font: var(--mat-sys-label-large);
        color: var(--mat-sys-on-surface-variant);
        margin-top: 4px;
      }
      .stat-value {
        font: var(--mat-sys-headline-medium);
        font-weight: 700;
        color: var(--mat-sys-on-surface);
      }
      .overview-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        gap: 20px;
      }
      .panel-card {
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .panel-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .panel-head .section-title {
        margin: 0;
      }
      .panel-desc {
        margin: 4px 0 0;
        font: var(--mat-sys-body-small);
      }
      .plafon-box {
        padding: 16px;
        border-radius: 12px;
        background: var(--mat-sys-surface-container);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .plafon-label {
        font: var(--mat-sys-label-medium);
        color: var(--mat-sys-on-surface-variant);
      }
      .plafon-value {
        font: var(--mat-sys-headline-small);
        font-weight: 700;
        color: var(--mat-sys-primary);
      }
      .capacity-box {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .capacity-head {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font: var(--mat-sys-body-medium);
      }
      .capacity-cta {
        margin-top: 4px;
      }
      .recent-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .recent-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 14px;
        border-radius: 12px;
        text-decoration: none;
        color: var(--mat-sys-on-surface);
        background: var(--mat-sys-surface-container-low);
        border: 1px solid transparent;
        transition:
          background-color 150ms ease,
          border-color 150ms ease;
      }
      .recent-item:hover {
        background: var(--mat-sys-surface-container);
        border-color: var(--mat-sys-outline-variant);
      }
      .recent-main {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .recent-main span {
        font: var(--mat-sys-body-small);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .recent-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .slot-chip {
        padding: 4px 10px;
        border-radius: 999px;
        font: var(--mat-sys-label-small);
        font-weight: 600;
        background: var(--mat-sys-surface-container-highest);
        color: var(--mat-sys-on-surface);
      }
      .compact-empty {
        padding: 24px 16px;
      }
      .insights-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        gap: 20px;
        margin-top: 20px;
      }
      .jenis-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .jenis-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 14px;
        border-radius: 12px;
        text-decoration: none;
        color: var(--mat-sys-on-surface);
        background: var(--mat-sys-surface-container-low);
        border: 1px solid transparent;
        transition:
          background-color 150ms ease,
          border-color 150ms ease;
      }
      .jenis-row:hover {
        background: var(--mat-sys-surface-container);
        border-color: var(--mat-sys-outline-variant);
      }
      .jenis-main {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .jenis-main span {
        font: var(--mat-sys-body-small);
      }
      .jenis-meta {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .jenis-total {
        font: var(--mat-sys-title-medium);
        font-weight: 700;
        color: var(--mat-sys-primary);
      }
      .laci-alert-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .laci-alert-item {
        padding: 12px 14px;
        border-radius: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        background: var(--mat-sys-surface-container-low);
        border: 1px solid var(--mat-sys-outline-variant);
      }
      .laci-alert-item.full {
        border-color: var(--mat-sys-error);
        background: color-mix(in srgb, var(--mat-sys-error-container) 35%, transparent);
      }
      .laci-alert-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .laci-alert-title {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .laci-alert-title span {
        font: var(--mat-sys-body-small);
      }
      .status-badge.danger {
        background: var(--mat-sys-error-container);
        color: var(--mat-sys-on-error-container);
      }
      .status-badge.warn {
        background: var(--mat-sys-tertiary-container);
        color: var(--mat-sys-on-tertiary-container);
      }
      .bar-danger {
        --mat-progress-bar-active-indicator-color: var(--mat-sys-error);
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  private dashboardSvc = inject(DashboardService);
  private backupSvc = inject(BackupService);

  stats = signal<DashboardStats>({
    cif: 0,
    aktif: 0,
    lunas: 0,
    terpakai: 0,
    kosong: 0,
    totalPlafonAktif: 0,
    recentLoans: [],
    jaminanByJenis: [],
    nearlyFullLaci: [],
  });
  loading = signal(true);
  error = signal<string | null>(null);
  backupWarning = signal<string | null>(null);

  totalSlots = computed(() => this.stats().terpakai + this.stats().kosong);
  slotOccupancyPct = computed(() => {
    const total = this.totalSlots();
    return total > 0 ? Math.round((this.stats().terpakai / total) * 100) : 0;
  });
  totalJaminanAktif = computed(() =>
    this.stats().jaminanByJenis.reduce((sum, item) => sum + item.total, 0),
  );

  async ngOnInit() {
    this.checkBackupReminder();
    try {
      this.stats.set(await this.dashboardSvc.getStats());
    } catch (err: unknown) {
      this.error.set(errorMessage(err, 'Gagal memuat ringkasan dashboard.'));
    } finally {
      this.loading.set(false);
    }
  }

  private checkBackupReminder(): void {
    const iso = this.backupSvc.lastBackupAt();
    if (!iso) {
      this.backupWarning.set(
        'Anda belum pernah mengunduh backup dari browser ini. Unduh cadangan secara berkala untuk menghindari kehilangan arsip.',
      );
      return;
    }
    const last = new Date(iso);
    if (Number.isNaN(last.getTime())) return;
    const ageDays = (Date.now() - last.getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays > BACKUP_REMINDER_DAYS) {
      this.backupWarning.set(
        `Backup terakhir dilakukan ${Math.floor(ageDays)} hari lalu. Disarankan memperbarui salinan cadangan.`,
      );
    }
  }
}
