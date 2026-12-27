import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { EditRequest, EditRequestStatus } from '../../models';
import { AuthService } from '../../services/auth.service';
import { BackupService } from '../../services/backup.service';
import { DashboardService, DashboardStats } from '../../services/dashboard.service';
import { EditRequestService } from '../../services/edit-request.service';
import { errorMessage } from '../../utils/error-message';

const BACKUP_REMINDER_DAYS = 7;

const REQ_LABELS: Record<EditRequestStatus, string> = {
  PENDING: 'MENUNGGU',
  APPROVED: 'DISETUJUI',
  REJECTED: 'DITOLAK',
  USED: 'DIGUNAKAN',
};

@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, DatePipe, RouterLink, MatIconModule, MatProgressBarModule],
  template: `
    <div class="page-shell dash-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Dashboard</h1>
          <p class="page-subtitle">
            Ringkasan arsip jaminan, kapasitas penyimpanan, dan status permintaan perubahan.
          </p>
        </div>
        <a class="btn-primary-v2" routerLink="/loans/new">
          <mat-icon>add</mat-icon>
          <span>Input Berkas</span>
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

      @if (auth.isAdmin() && pendingCount() > 0) {
        <div class="m3-callout pending-callout">
          <div class="m3-callout-body">
            <mat-icon>fact_check</mat-icon>
            <span>
              Ada <strong>{{ pendingCount() }} permintaan edit / pindah laci</strong> dari user
              biasa yang menunggu persetujuan Anda.
            </span>
          </div>
          <a class="callout-btn-primary" routerLink="/approvals">
            <mat-icon>arrow_forward</mat-icon>
            Tinjau Permintaan
          </a>
        </div>
      }

      @if (backupWarning(); as warning) {
        <div class="m3-callout">
          <div class="m3-callout-body">
            <mat-icon>warning</mat-icon>
            <span>{{ warning }}</span>
          </div>
          <a class="callout-btn" routerLink="/backup">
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
            <span class="stat-icon warn">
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

      @if (auth.isAdmin()) {
        <section class="m3-card-elevated admin-strip">
          <div class="admin-strip-info">
            <span class="stat-icon primary">
              <mat-icon>admin_panel_settings</mat-icon>
            </span>
            <div>
              <h2>Panel Super User (Admin)</h2>
              <p>
                {{ userCount() }} user biasa terdaftar · {{ pendingCount() }} permintaan edit
                menunggu persetujuan.
              </p>
            </div>
          </div>
          <div class="admin-strip-actions">
            <a class="btn-outline-v2" routerLink="/approvals">
              <mat-icon>fact_check</mat-icon>
              Persetujuan Edit
            </a>
            <a class="btn-outline-v2" routerLink="/users">
              <mat-icon>manage_accounts</mat-icon>
              Kelola User
            </a>
          </div>
        </section>
      } @else {
        <section class="m3-card-elevated panel-card user-req-panel">
          <div class="panel-head">
            <div>
              <h2 class="section-title">Status Permintaan Edit Saya</h2>
              <p class="panel-desc">
                Riwayat pengajuan izin edit / pindah laci Anda (1× simpan per persetujuan admin).
              </p>
            </div>
            <a class="link-v2" routerLink="/loans">Daftar Pinjaman</a>
          </div>

          @if (myRequests().length === 0) {
            <p class="muted-note">
              Belum ada pengajuan izin edit. Buka detail berkas pinjaman lalu klik
              <strong>Ajukan Izin Edit</strong> bila perlu mengubah data atau memindahkan laci.
            </p>
          } @else {
            <div class="req-mini-list">
              @for (req of myRequests(); track req.id ?? req.createdAt) {
                <a class="req-mini-item" [routerLink]="['/loans', req.loanId]">
                  <div class="req-mini-main">
                    <strong>{{ req.numberLoan }} · CIF {{ req.cif }}</strong>
                    <span>{{ req.reason }} · {{ req.createdAt | date: 'dd MMM HH:mm' }}</span>
                  </div>
                  <span
                    class="status-badge"
                    [class.warn]="req.status === 'PENDING'"
                    [class.approved]="req.status === 'APPROVED'"
                    [class.danger]="req.status === 'REJECTED'"
                    [class.neutral]="req.status === 'USED'"
                  >
                    {{ reqLabel(req.status) }}
                  </span>
                </a>
              }
            </div>
          }
        </section>
      }

      <div class="overview-grid">
        <section class="m3-card-elevated panel-card">
          <div class="panel-head">
            <div>
              <h2 class="section-title">Portofolio &amp; Kapasitas</h2>
              <p class="panel-desc">Total nilai plafon aktif dan okupansi rak arsip.</p>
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
              <span class="mono-num">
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
                <a class="btn-outline-v2" routerLink="/slots">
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
              <p class="panel-desc">5 pencatatan arsip kredit terakhir.</p>
            </div>
            <a class="link-v2" routerLink="/loans">Lihat Semua</a>
          </div>

          @if (loading()) {
            <p class="muted-note">Memuat ringkasan…</p>
          } @else if (stats().recentLoans.length === 0) {
            <div class="empty-state compact-empty">
              <span class="empty-icon">
                <mat-icon>folder_open</mat-icon>
              </span>
              <h3>Belum ada arsip pinjaman</h3>
              <p>Mulai dengan membuat slot penyimpanan lalu input berkas jaminan pertama.</p>
              <a class="btn-outline-v2" routerLink="/loans/new">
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
                    <span>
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
              <p class="panel-desc">
                Jumlah dokumen jaminan pada pinjaman aktif ({{ totalJaminanAktif() }} dokumen).
              </p>
            </div>
            <span class="stat-icon warn">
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
                  <span class="tabular-nums">
                    Asli: {{ item.asli }} · Copy: {{ item.copy }}
                  </span>
                </div>
                <div class="jenis-meta">
                  <span class="jenis-total mono-num">{{ item.total }}</span>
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
              <p class="panel-desc">Laci dengan keterisian &ge; 80% atau sudah penuh.</p>
            </div>
            <a class="link-v2" routerLink="/slots">Kelola Laci</a>
          </div>

          @if (loading()) {
            <p class="muted-note">Memeriksa kapasitas laci…</p>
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
                  Tambahkan Filing Cabinet di halaman Lokasi Penyimpanan untuk mulai menyimpan
                  berkas.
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
                      <span>{{ laci.kabinet }} · {{ laci.label }}</span>
                    </div>
                    <span
                      class="status-badge"
                      [class.danger]="laci.isFull"
                      [class.warn]="!laci.isFull"
                    >
                      {{ laci.isFull ? 'PENUH' : 'HAMPIR PENUH' }}
                    </span>
                  </div>
                  <div class="capacity-head">
                    <span class="muted-note tabular-nums">
                      {{ laci.occupiedCount }} / {{ laci.capacity }} berkas
                    </span>
                    <strong class="mono-num">{{ laci.occupancyPct }}%</strong>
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
      .dash-page {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .dash-page .page-header,
      .dash-page .m3-callout {
        margin-bottom: 0;
      }
      .btn-primary-v2 {
        height: 40px;
        padding: 0 18px;
        border-radius: 6px;
        background: var(--accent);
        color: #ffffff;
        font-size: 0.85rem;
        font-weight: 600;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
      }
      .btn-primary-v2 mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .btn-primary-v2:hover {
        background: var(--accent-hover);
      }
      .btn-outline-v2 {
        height: 36px;
        padding: 0 14px;
        border-radius: 6px;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--ink);
        font-size: 0.8rem;
        font-weight: 600;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
      }
      .btn-outline-v2 mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .btn-outline-v2:hover {
        background: #f8fafc;
      }
      .pending-callout {
        background: var(--accent-soft);
        border-color: #bfdbfe;
        color: var(--accent);
      }
      .pending-callout .m3-callout-body mat-icon {
        color: var(--accent);
      }
      .callout-btn,
      .callout-btn-primary {
        font-size: 0.78rem;
        font-weight: 600;
        padding: 7px 14px;
        border-radius: 6px;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
      }
      .callout-btn mat-icon,
      .callout-btn-primary mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .callout-btn {
        background: #ffffff;
        border: 1px solid var(--warning-border);
        color: var(--warning-text);
      }
      .callout-btn-primary {
        background: var(--accent);
        color: #ffffff;
      }
      .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
        gap: 14px;
      }
      .stat-card {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 18px 20px;
        border-radius: var(--radius);
        text-decoration: none;
        background: var(--surface);
        color: var(--ink);
        border: 1px solid var(--border);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
        transition:
          border-color 150ms ease,
          background-color 150ms ease;
      }
      .stat-card:hover {
        border-color: #bfdbfe;
        background: #fbfcfe;
      }
      .stat-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .stat-icon {
        width: 38px;
        height: 38px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: #f1f5f9;
        color: var(--ink-muted);
      }
      .stat-icon mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
      .stat-icon.primary {
        background: var(--accent-soft);
        color: var(--accent);
      }
      .stat-icon.warn {
        background: var(--warning-bg);
        color: var(--warning-icon);
      }
      .stat-icon.neutral {
        background: #ecfdf5;
        color: #059669;
      }
      .stat-arrow {
        color: var(--ink-light);
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .stat-label {
        font-size: 0.76rem;
        font-weight: 500;
        color: var(--ink-muted);
        margin-top: 6px;
      }
      .stat-value {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 1.55rem;
        font-weight: 600;
        color: var(--ink);
        line-height: 1.15;
      }
      .admin-strip {
        padding: 18px 22px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }
      .admin-strip-info {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .admin-strip-info h2 {
        margin: 0;
        font-size: 0.95rem;
        font-weight: 700;
        color: var(--ink);
      }
      .admin-strip-info p {
        margin: 2px 0 0;
        font-size: 0.8rem;
        color: var(--ink-muted);
      }
      .admin-strip-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .overview-grid,
      .insights-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        gap: 20px;
      }
      .panel-card {
        padding: 22px 24px;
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
        margin: 3px 0 0;
        font-size: 0.78rem;
        color: var(--ink-muted);
      }
      .link-v2 {
        font-size: 0.78rem;
        font-weight: 600;
        color: var(--accent);
        text-decoration: none;
        white-space: nowrap;
      }
      .link-v2:hover {
        text-decoration: underline;
      }
      .muted-note {
        margin: 0;
        font-size: 0.82rem;
        color: var(--ink-muted);
      }
      .plafon-box {
        padding: 16px 18px;
        border-radius: 8px;
        background: #f8fafc;
        border: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .plafon-label {
        font-size: 0.74rem;
        font-weight: 500;
        color: var(--ink-muted);
      }
      .plafon-value {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 1.45rem;
        font-weight: 600;
        color: var(--accent);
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
        font-size: 0.82rem;
        color: var(--ink);
      }
      .mono-num {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-weight: 600;
      }
      .capacity-cta {
        margin-top: 6px;
      }
      .recent-list,
      .jenis-list,
      .req-mini-list,
      .laci-alert-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .recent-item,
      .jenis-row,
      .req-mini-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 11px 14px;
        border-radius: 6px;
        text-decoration: none;
        color: var(--ink);
        background: #f8fafc;
        border: 1px solid var(--border);
      }
      .recent-item:hover,
      .jenis-row:hover,
      .req-mini-item:hover {
        background: var(--accent-soft);
        border-color: #bfdbfe;
      }
      .recent-main,
      .jenis-main,
      .req-mini-main {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .recent-main span,
      .jenis-main span,
      .req-mini-main span {
        font-size: 0.76rem;
        color: var(--ink-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .recent-meta,
      .jenis-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .slot-chip {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        padding: 3px 8px;
        border-radius: 4px;
        font-size: 0.7rem;
        font-weight: 600;
        background: #ffffff;
        border: 1px solid var(--border);
        color: var(--ink);
      }
      .jenis-total {
        font-size: 1rem;
        color: var(--accent);
      }
      .compact-empty {
        padding: 24px 16px;
      }
      .laci-alert-item {
        padding: 12px 14px;
        border-radius: 6px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        background: #f8fafc;
        border: 1px solid var(--border);
      }
      .laci-alert-item.full {
        border-color: var(--error-border);
        background: var(--error-bg);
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
        font-size: 0.76rem;
        color: var(--ink-muted);
      }
      .status-badge.danger {
        background: var(--error-bg);
        color: var(--error-text);
        border: 1px solid var(--error-border);
      }
      .status-badge.warn {
        background: var(--warning-bg);
        color: var(--warning-text);
        border: 1px solid var(--warning-border);
      }
      .status-badge.approved {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
      }
      .bar-danger {
        --mat-progress-bar-active-indicator-color: var(--error-text);
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  private dashboardSvc = inject(DashboardService);
  private backupSvc = inject(BackupService);
  readonly auth = inject(AuthService);
  private editReqSvc = inject(EditRequestService);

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
  pendingCount = signal(0);
  userCount = signal(0);
  myRequests = signal<EditRequest[]>([]);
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

  reqLabel(status: EditRequestStatus): string {
    return REQ_LABELS[status];
  }

  async ngOnInit() {
    this.checkBackupReminder();
    try {
      const stats = await this.dashboardSvc.getStats();
      this.stats.set(stats);

      if (this.auth.isAdmin()) {
        const [pending, users] = await Promise.all([
          this.editReqSvc.refreshPendingCount().catch(() => 0),
          this.auth.countRegularUsers().catch(() => 0),
        ]);
        this.pendingCount.set(pending);
        this.userCount.set(users);
      } else {
        const user = this.auth.currentUser();
        if (user) {
          const list = await this.editReqSvc.getByUser(user.username).catch(() => []);
          this.myRequests.set(list.slice(0, 5));
        }
      }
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
