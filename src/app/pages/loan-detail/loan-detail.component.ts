import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import {
  ReasonDialogComponent,
  ReasonDialogResult,
} from '../../components/reason-dialog/reason-dialog.component';
import { AuditAction, AuditLog, EditRequest } from '../../models';
import { AuditService } from '../../services/audit.service';
import { AuthService } from '../../services/auth.service';
import { EditRequestService } from '../../services/edit-request.service';
import { LoanDetail, LoanService } from '../../services/loan.service';
import { formatLaciLabel, resolveKabinet } from '../../services/slot.service';
import { errorMessage } from '../../utils/error-message';

const ACTION_LABELS: Record<AuditAction, string> = {
  INPUT: 'Input Berkas',
  EDIT: 'Edit Data',
  PINDAH_LACI: 'Pindah Laci',
  LUNAS: 'Pelunasan',
  HAPUS: 'Hapus Berkas',
};

@Component({
  selector: 'app-loan-detail',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatTableModule,
  ],
  template: `
    <div class="page-shell">
      <a matButton="text" routerLink="/loans" class="back-link no-print">
        <mat-icon>arrow_back</mat-icon> Daftar Pinjaman
      </a>

      @if (loading()) {
        <div class="m3-card-elevated loading-card no-print">
          <mat-progress-bar mode="indeterminate" />
          <p class="muted-text">Memuat detail pinjaman…</p>
        </div>
      } @else if (error()) {
        <div class="m3-callout error no-print">
          <div class="m3-callout-body">
            <mat-icon>error_outline</mat-icon>
            <span>{{ error() }}</span>
          </div>
        </div>
      } @else if (detail(); as d) {
        <!-- Label khusus untuk cetak map berkas -->
        <div class="print-only print-label">
          <div class="print-label-top">
            <span class="print-brand">ARSIP JAMINAN</span>
            <span class="print-status">{{ d.loan.status }}</span>
          </div>
          <div class="print-slot-box">
            <div class="print-slot-caption">LOKASI PENYIMPANAN</div>
            <div class="print-slot-code">{{ d.slot?.kode || d.loan.slotKode || '-' }}</div>
            @if (d.slot; as slot) {
              <div class="print-slot-sub">
                {{ formatLocation(slot.kabinet, slot.laci) }}
              </div>
            }
          </div>
          <div class="print-grid">
            <div>
              <span class="print-meta-label">NO. PINJAMAN</span>
              <strong class="print-meta-value">{{ d.loan.numberLoan }}</strong>
            </div>
            <div>
              <span class="print-meta-label">CIF</span>
              <strong class="print-meta-value">{{ d.loan.cif }}</strong>
            </div>
            <div>
              <span class="print-meta-label">NASABAH</span>
              <strong class="print-meta-value">{{ d.cif?.nama ?? '-' }}</strong>
            </div>
            <div>
              <span class="print-meta-label">KREDITUR</span>
              <strong class="print-meta-value">{{ d.loan.namaKreditur }}</strong>
            </div>
            <div>
              <span class="print-meta-label">NO. PERJANJIAN</span>
              <strong class="print-meta-value">{{ d.loan.nomorPerjanjianKredit }}</strong>
            </div>
            <div>
              <span class="print-meta-label">TGL PERJANJIAN</span>
              <strong class="print-meta-value">
                {{ d.loan.tanggalPerjanjianKredit | date: 'dd MMM yyyy' }}
              </strong>
            </div>
          </div>
          <div class="print-jaminan">
            <div class="print-meta-label">DOKUMEN JAMINAN ({{ d.jaminan.length }})</div>
            <ul>
              @for (j of d.jaminan; track j.id ?? j.nomor) {
                <li>
                  <strong>{{ j.jenis }}</strong> — {{ j.nomor }} ({{ j.jenisBerkas }}) · {{ j.nama }}
                </li>
              }
            </ul>
          </div>
        </div>

        <section class="m3-card-elevated hero-card no-print">
          <div class="hero-main">
            <div class="hero-title-row">
              <h1 class="page-title">{{ d.loan.numberLoan }}</h1>
              <span class="status-badge" [class.neutral]="d.loan.status === 'LUNAS'">
                {{ d.loan.status }}
              </span>
            </div>
            <p class="page-subtitle">
              CIF {{ d.loan.cif }}
              @if (d.cif?.nama && d.cif?.nama !== d.loan.cif) {
                · {{ d.cif?.nama }}
              }
              · Kreditur {{ d.loan.namaKreditur }}
            </p>
          </div>

          <div class="hero-actions">
            <div class="hero-plafon">
              <span class="field-label">Plafon Pinjaman</span>
              <strong class="tabular-nums">
                {{ d.loan.plafon | currency: 'IDR' : 'symbol' : '1.0-0' }}
              </strong>
            </div>
            <div class="action-buttons">
              <button matButton="outlined" type="button" (click)="printLabel()">
                <mat-icon>print</mat-icon>
                Cetak Label
              </button>
              @if (canEditDirectly()) {
                <a matButton="outlined" [routerLink]="['/loans', d.loan.id, 'edit']">
                  <mat-icon>edit</mat-icon>
                  Edit / Pindah Laci
                </a>
              } @else if (editRequest()?.status === 'PENDING') {
                <button matButton="outlined" type="button" disabled>
                  <mat-icon>hourglass_top</mat-icon>
                  Menunggu Approval
                </button>
              } @else {
                <button matButton="outlined" type="button" (click)="requestEdit(d)">
                  <mat-icon>edit_note</mat-icon>
                  Ajukan Izin Edit
                </button>
              }
              @if (d.loan.status === 'AKTIF') {
                <button matButton="tonal" type="button" (click)="markLunas(d)">
                  <mat-icon>task_alt</mat-icon>
                  Tandai Lunas
                </button>
              }
              <button matButton="outlined" type="button" class="delete-btn" (click)="hapus(d)">
                <mat-icon>delete</mat-icon>
                Hapus
              </button>
            </div>
          </div>
        </section>

        @if (!auth.isAdmin() && editRequest(); as req) {
          @if (req.status === 'APPROVED') {
            <div class="m3-callout approval-approved no-print">
              <div class="m3-callout-body">
                <mat-icon>check_circle</mat-icon>
                <span>
                  Izin edit disetujui oleh <strong>{{ req.reviewedBy }}</strong>. Anda dapat
                  mengedit/memindahkan laci berkas ini <strong>1 kali simpan perubahan</strong>.
                  @if (req.adminNote) {
                    (Catatan: {{ req.adminNote }})
                  }
                </span>
              </div>
              <a matButton="filled" [routerLink]="['/loans', d.loan.id, 'edit']">
                <mat-icon>edit</mat-icon>
                Edit Sekarang
              </a>
            </div>
          } @else if (req.status === 'PENDING') {
            <div class="m3-callout no-print">
              <div class="m3-callout-body">
                <mat-icon>hourglass_top</mat-icon>
                <span>
                  Pengajuan izin edit/pindah laci Anda sedang
                  <strong>menunggu persetujuan Admin</strong>. Alasan: "{{ req.reason }}"
                </span>
              </div>
            </div>
          } @else if (req.status === 'REJECTED') {
            <div class="m3-callout error no-print">
              <div class="m3-callout-body">
                <mat-icon>block</mat-icon>
                <span>
                  Pengajuan edit sebelumnya ditolak oleh {{ req.reviewedBy }}.
                  @if (req.adminNote) {
                    Catatan: {{ req.adminNote }}.
                  }
                  Anda dapat mengajukan ulang bila diperlukan.
                </span>
              </div>
            </div>
          } @else if (req.status === 'USED') {
            <div class="m3-callout approval-used no-print">
              <div class="m3-callout-body">
                <mat-icon>info_outline</mat-icon>
                <span>
                  Izin edit sebelumnya sudah digunakan saat menyimpan perubahan. Ajukan izin baru
                  ke Admin jika perlu mengedit kembali.
                </span>
              </div>
            </div>
          }
        }

        <div class="detail-grid no-print">
          <section class="m3-card-elevated section-card">
            <h2 class="section-title">Informasi Pinjaman</h2>
            <div class="fields">
              <div class="field">
                <span class="field-label">CIF</span>
                <span class="field-value">{{ d.loan.cif }}</span>
              </div>
              <div class="field">
                <span class="field-label">Nama CIF</span>
                <span class="field-value">{{ d.cif?.nama ?? '-' }}</span>
              </div>
              <div class="field">
                <span class="field-label">Kreditur</span>
                <span class="field-value">{{ d.loan.namaKreditur }}</span>
              </div>
              <div class="field">
                <span class="field-label">Plafon</span>
                <span class="field-value tabular-nums">
                  {{ d.loan.plafon | currency: 'IDR' : 'symbol' : '1.0-0' }}
                </span>
              </div>
              <div class="field">
                <span class="field-label">Tanggal Perjanjian</span>
                <span class="field-value">
                  {{ d.loan.tanggalPerjanjianKredit | date: 'dd MMM yyyy' }}
                </span>
              </div>
              <div class="field">
                <span class="field-label">Nomor Perjanjian</span>
                <span class="field-value">{{ d.loan.nomorPerjanjianKredit }}</span>
              </div>
              <div class="field">
                <span class="field-label">Dicatat</span>
                <span class="field-value">{{ d.loan.createdAt | date: 'dd MMM yyyy HH:mm' }}</span>
              </div>
              @if (d.loan.status === 'LUNAS' && d.loan.tanggalLunas) {
                <div class="field">
                  <span class="field-label">Tanggal Lunas</span>
                  <span class="field-value">{{ d.loan.tanggalLunas | date: 'dd MMM yyyy' }}</span>
                </div>
              }
            </div>
          </section>

          <section class="m3-card-elevated section-card">
            <div class="section-head">
              <h2 class="section-title">Lokasi Penyimpanan</h2>
              <a matButton="text" routerLink="/slots">Peta Rak</a>
            </div>

            @if (d.loan.status === 'LUNAS') {
              <div class="released-box">
                <mat-icon>info</mat-icon>
                <p>
                  @if (d.loan.slotKode) {
                    Pinjaman sudah lunas; slot {{ d.loan.slotKode }} telah dilepas.
                  } @else {
                    Pinjaman sudah lunas; tidak ada slot aktif.
                  }
                </p>
              </div>
            } @else if (d.slot; as slot) {
              <div class="fields">
                <div class="field">
                  <span class="field-label">Slot</span>
                  <span class="field-value">{{ slot.kode }}</span>
                </div>
                <div class="field">
                  <span class="field-label">Laci</span>
                  <span class="field-value">{{ slot.laci }}</span>
                </div>
                <div class="field">
                  <span class="field-label">Urutan</span>
                  <span class="field-value">{{ slot.rak }}</span>
                </div>
                <div class="field">
                  <span class="field-label">Status Slot</span>
                  <span class="field-value">{{ slot.status }}</span>
                </div>
              </div>
            } @else {
              <p class="muted-text">Tidak ada slot tercatat untuk pinjaman ini.</p>
            }
          </section>
        </div>

        <section class="jaminan-section no-print">
          <h2 class="section-title">Daftar Jaminan ({{ d.jaminan.length }})</h2>
          @if (d.jaminan.length === 0) {
            <div class="m3-card-elevated empty-state">
              <span class="empty-icon">
                <mat-icon>description</mat-icon>
              </span>
              <h3>Belum ada jaminan</h3>
              <p>Belum ada jaminan yang tercatat untuk pinjaman ini.</p>
            </div>
          } @else {
            <div class="table-card">
              <div class="table-scroll">
                <table mat-table [dataSource]="d.jaminan">
                  <ng-container matColumnDef="jenis">
                    <th mat-header-cell *matHeaderCellDef>Jenis</th>
                    <td mat-cell *matCellDef="let j">{{ j.jenis }}</td>
                  </ng-container>
                  <ng-container matColumnDef="nama">
                    <th mat-header-cell *matHeaderCellDef>Nama</th>
                    <td mat-cell *matCellDef="let j">{{ j.nama }}</td>
                  </ng-container>
                  <ng-container matColumnDef="nomor">
                    <th mat-header-cell *matHeaderCellDef>Nomor</th>
                    <td mat-cell *matCellDef="let j">{{ j.nomor }}</td>
                  </ng-container>
                  <ng-container matColumnDef="tanggalSk">
                    <th mat-header-cell *matHeaderCellDef>Tanggal SK</th>
                    <td mat-cell *matCellDef="let j">{{ j.tanggalSk | date: 'dd MMM yyyy' }}</td>
                  </ng-container>
                  <ng-container matColumnDef="jenisBerkas">
                    <th mat-header-cell *matHeaderCellDef>Berkas</th>
                    <td mat-cell *matCellDef="let j">
                      <span class="status-badge" [class.neutral]="j.jenisBerkas === 'COPY'">
                        {{ j.jenisBerkas }}
                      </span>
                    </td>
                  </ng-container>

                  <tr mat-header-row *matHeaderRowDef="jaminanCols"></tr>
                  <tr mat-row *matRowDef="let row; columns: jaminanCols"></tr>
                </table>
              </div>
            </div>
          }
        </section>

        <section class="audit-section no-print">
          <div class="section-head">
            <h2 class="section-title">Riwayat Aktivitas Berkas ({{ logs().length }})</h2>
            <a matButton="text" routerLink="/riwayat">Lihat Semua Riwayat</a>
          </div>

          @if (logs().length === 0) {
            <div class="m3-card section-card muted-text">
              Belum ada catatan riwayat perubahan untuk berkas ini.
            </div>
          } @else {
            <div class="m3-card-elevated audit-list">
              @for (log of logs(); track log.id ?? log.createdAt) {
                <div class="audit-item">
                  <div class="audit-top">
                    <span
                      class="status-badge"
                      [class.neutral]="log.action === 'LUNAS'"
                      [class.tertiary]="log.action === 'PINDAH_LACI'"
                      [class.warn-badge]="log.action === 'HAPUS'"
                    >
                      {{ actionLabel(log.action) }}
                    </span>
                    <small class="muted-text">{{ log.createdAt | date: 'dd MMM yyyy HH:mm' }}</small>
                  </div>
                  <p class="audit-summary">{{ log.summary }}</p>
                  @if (log.reason) {
                    <p class="audit-reason">Catatan: {{ log.reason }}</p>
                  }
                </div>
              }
            </div>
          }
        </section>
      }
    </div>
  `,
  styles: [
    `
      .back-link {
        margin-bottom: 12px;
      }
      .loading-card {
        overflow: hidden;
      }
      .loading-card p {
        margin: 16px 20px;
      }
      .hero-card {
        padding: 24px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        margin-bottom: 20px;
      }
      .hero-title-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
      }
      .hero-actions {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 12px;
      }
      .action-buttons {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .hero-plafon {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
      }
      .hero-plafon strong {
        font: var(--mat-sys-title-large);
        color: var(--mat-sys-primary);
      }
      .detail-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 20px;
        margin-bottom: 24px;
      }
      .section-card {
        padding: 20px;
      }
      .section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .section-head .section-title {
        margin: 0;
      }
      .fields {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
        gap: 12px;
      }
      .field {
        background: var(--mat-sys-surface-container);
        border-radius: 12px;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .field-label {
        color: var(--mat-sys-on-surface-variant);
        font: var(--mat-sys-label-small);
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .field-value {
        font: var(--mat-sys-body-large);
        font-weight: 500;
        color: var(--mat-sys-on-surface);
        word-break: break-word;
      }
      .released-box {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 16px;
        border-radius: 12px;
        background: var(--mat-sys-surface-container);
        color: var(--mat-sys-on-surface-variant);
      }
      .released-box p {
        margin: 0;
        line-height: 1.5;
      }
      .delete-btn {
        color: var(--mat-sys-error);
        --mat-button-outlined-outline-color: var(--mat-sys-error);
      }
      .audit-section {
        margin-top: 24px;
      }
      .audit-list {
        padding: 8px 20px;
      }
      .audit-item {
        padding: 14px 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      .audit-item:last-child {
        border-bottom: none;
      }
      .audit-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 6px;
      }
      .audit-summary {
        margin: 0;
        font: var(--mat-sys-body-medium);
      }
      .audit-reason {
        margin: 4px 0 0;
        font: var(--mat-sys-body-small);
        color: var(--mat-sys-on-surface-variant);
        font-style: italic;
      }
      .warn-badge {
        background: var(--mat-sys-error-container);
        color: var(--mat-sys-on-error-container);
      }
      .approval-approved {
        background: #ecfdf5;
        border-color: #a7f3d0;
        color: #065f46;
      }
      .approval-approved .m3-callout-body mat-icon {
        color: #059669;
      }
      .approval-used {
        background: #f8fafc;
        border-color: var(--border);
        color: var(--ink-muted);
      }
      .approval-used .m3-callout-body mat-icon {
        color: var(--ink-muted);
      }
      /* Styling label cetak */
      .print-label {
        border: 2px solid #000;
        border-radius: 10px;
        padding: 20px;
        max-width: 14cm;
        margin: 0 auto;
        font-family: 'Roboto', Arial, sans-serif;
        color: #000;
      }
      .print-label-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1.5px solid #000;
        padding-bottom: 8px;
        margin-bottom: 14px;
      }
      .print-brand {
        font-size: 14px;
        font-weight: 700;
        letter-spacing: 0.08em;
      }
      .print-status {
        font-size: 12px;
        font-weight: 700;
        padding: 2px 10px;
        border: 1.5px solid #000;
        border-radius: 999px;
      }
      .print-slot-box {
        text-align: center;
        border: 2px solid #000;
        border-radius: 8px;
        padding: 12px;
        margin-bottom: 14px;
      }
      .print-slot-caption {
        font-size: 10px;
        letter-spacing: 0.1em;
        font-weight: 700;
      }
      .print-slot-code {
        font-size: 30px;
        font-weight: 700;
        margin: 2px 0;
      }
      .print-slot-sub {
        font-size: 12px;
      }
      .print-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px 14px;
        margin-bottom: 14px;
      }
      .print-meta-label {
        display: block;
        font-size: 9px;
        letter-spacing: 0.06em;
        color: #444;
      }
      .print-meta-value {
        font-size: 13px;
      }
      .print-jaminan {
        border-top: 1px dashed #000;
        padding-top: 10px;
      }
      .print-jaminan ul {
        margin: 6px 0 0;
        padding-left: 18px;
        font-size: 12px;
      }
      @media (max-width: 767.98px) {
        .hero-actions,
        .hero-plafon {
          align-items: flex-start;
        }
      }
    `,
  ],
})
export class LoanDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private loanSvc = inject(LoanService);
  private auditSvc = inject(AuditService);
  readonly auth = inject(AuthService);
  private editReqSvc = inject(EditRequestService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

  detail = signal<LoanDetail | null>(null);
  logs = signal<AuditLog[]>([]);
  editRequest = signal<EditRequest | null>(null);
  error = signal<string | null>(null);
  loading = signal(true);
  jaminanCols = ['jenis', 'nama', 'nomor', 'tanggalSk', 'jenisBerkas'];

  canEditDirectly(): boolean {
    return this.auth.isAdmin() || this.editRequest()?.status === 'APPROVED';
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      if (!Number.isFinite(id) || id <= 0) {
        this.detail.set(null);
        this.loading.set(false);
        this.error.set('Nomor pinjaman pada alamat tidak valid.');
        return;
      }
      void this.load(id);
    });
  }

  actionLabel(action: AuditAction): string {
    return ACTION_LABELS[action] ?? action;
  }

  formatLocation(kabinet: string | undefined, laci: string): string {
    const resolved = resolveKabinet({ kabinet, laci });
    const label = formatLaciLabel(laci, resolved);
    return resolved === 'Lainnya' ? label : `Filing Cabinet ${resolved} · ${label}`;
  }

  printLabel(): void {
    window.print();
  }

  async markLunas(d: LoanDetail): Promise<void> {
    if (!d.loan.id) return;
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: 'Tandai Pinjaman Lunas',
            message: 'Pinjaman akan ditandai LUNAS dan slot penyimpanan akan dikosongkan kembali.',
            details: [
              `No. Pinjaman: ${d.loan.numberLoan}`,
              ...(d.loan.slotKode ? [`Slot ${d.loan.slotKode} akan dilepas`] : []),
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
      await this.loanSvc.markLunas(d.loan.id, result.reason);
      this.snack.open('Pinjaman LUNAS. Slot dikosongkan.', 'OK', { duration: 3000 });
      await this.load(d.loan.id);
    } catch (err: unknown) {
      this.snack.open(errorMessage(err), 'OK', { duration: 4000 });
    }
  }

  async hapus(d: LoanDetail): Promise<void> {
    if (!d.loan.id) return;
    const isActive = d.loan.status === 'AKTIF' && !!d.loan.slotKode;
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: 'Hapus Berkas Pinjaman',
            message:
              'Berkas pinjaman dan seluruh dokumen jaminannya akan dihapus secara permanen dari arsip.',
            details: [
              `No. Pinjaman: ${d.loan.numberLoan}`,
              ...(isActive
                ? [`Slot ${d.loan.slotKode} akan dikosongkan dan ruang di laci kembali tersedia`]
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
      await this.loanSvc.deleteLoan(d.loan.id, result.reason);
      this.snack.open(
        isActive ? 'Berkas dihapus. Ruang di laci kembali tersedia.' : 'Berkas berhasil dihapus.',
        'OK',
        { duration: 3000 },
      );
      await this.router.navigate(['/loans']);
    } catch (err: unknown) {
      this.snack.open(errorMessage(err), 'OK', { duration: 4000 });
    }
  }

  async requestEdit(d: LoanDetail): Promise<void> {
    const user = this.auth.currentUser();
    if (!user || !d.loan.id) return;
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: 'Ajukan Izin Edit / Pindah Laci',
            message: `Kirim permintaan ke Admin untuk mengedit atau memindahkan laci berkas CIF ${d.loan.cif} (${d.loan.numberLoan}).`,
            reasonLabel: 'Alasan perubahan (wajib)',
            reasonPlaceholder: 'Mis. Koreksi nomor SK atau pindah ke laci baru',
            confirmLabel: 'Kirim Permintaan',
            icon: 'edit_note',
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed) return;
    if (!result.reason?.trim()) {
      this.snack.open('Alasan perubahan wajib diisi.', 'OK', { duration: 3500 });
      return;
    }

    try {
      const req = await this.editReqSvc.createRequest({
        loanId: d.loan.id,
        cif: d.loan.cif,
        numberLoan: d.loan.numberLoan,
        namaCustomer: d.cif?.nama,
        requestedBy: user.username,
        requestedByName: user.displayName,
        reason: result.reason,
      });
      this.editRequest.set(req);
      this.snack.open('Permintaan izin edit dikirim. Menunggu persetujuan Admin.', 'OK', {
        duration: 4000,
      });
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal mengirim permintaan.'), 'OK', { duration: 4000 });
    }
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const user = this.auth.currentUser();
      const [detail, auditLogs, req] = await Promise.all([
        this.loanSvc.getDetail(id),
        this.auditSvc.getByLoan(id).catch(() => []),
        user && user.role !== 'ADMIN'
          ? this.editReqSvc.getLatestForLoanAndUser(id, user.username).catch(() => null)
          : Promise.resolve(null),
      ]);
      this.detail.set(detail);
      this.logs.set(auditLogs);
      this.editRequest.set(req);
    } catch (error: unknown) {
      this.detail.set(null);
      this.logs.set([]);
      this.editRequest.set(null);
      this.error.set(errorMessage(error, 'Gagal memuat detail pinjaman.'));
    } finally {
      this.loading.set(false);
    }
  }
}
