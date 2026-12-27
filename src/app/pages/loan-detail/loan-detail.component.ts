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
  BorrowDialogComponent,
  BorrowDialogData,
  BorrowDialogResult,
} from '../../components/borrow-dialog/borrow-dialog.component';
import {
  ReasonDialogComponent,
  ReasonDialogResult,
} from '../../components/reason-dialog/reason-dialog.component';
import { AuditAction, AuditLog, BorrowRecord, EditRequest } from '../../models';
import { AuditService } from '../../services/audit.service';
import { AuthService } from '../../services/auth.service';
import { BorrowService, isBorrowOverdue } from '../../services/borrow.service';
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
  PINJAM: 'Peminjaman',
  KEMBALI: 'Pengembalian',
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
              } @else {
                <button matButton="outlined" type="button" disabled>
                  <mat-icon>hourglass_top</mat-icon>
                  Menunggu Approval
                </button>
              }
              @if (d.loan.status === 'AKTIF' && !activeBorrow()) {
                <button matButton="outlined" type="button" (click)="borrowFile(d)">
                  <mat-icon>assignment_return</mat-icon>
                  Pinjamkan Berkas
                </button>
              }
              @if (d.loan.status === 'AKTIF' && canSubmitAction()) {
                <button matButton="tonal" type="button" (click)="markLunas(d)">
                  <mat-icon>task_alt</mat-icon>
                  {{ auth.isAdmin() ? 'Tandai Lunas' : 'Ajukan Lunas' }}
                </button>
              }
              @if (canSubmitAction()) {
                <button matButton="outlined" type="button" class="delete-btn" (click)="hapus(d)">
                  <mat-icon>delete</mat-icon>
                  {{ auth.isAdmin() ? 'Hapus' : 'Ajukan Hapus' }}
                </button>
              }
            </div>
          </div>
        </section>

        @if (activeBorrow(); as br) {
          <div class="m3-callout borrow-banner no-print" [class.error]="isOverdue(br)">
            <div class="m3-callout-body">
              <mat-icon>{{ isOverdue(br) ? 'warning' : 'assignment_return' }}</mat-icon>
              <span>
                Berkas sedang <strong>dipinjam oleh {{ br.borrowerName }}</strong>
                ({{ br.borrowerUnit }}) · Jatuh tempo
                <strong>{{ br.dueDate | date: 'dd MMM yyyy' }}</strong>
                @if (isOverdue(br)) {
                  — <strong>LEWAT JATUH TEMPO</strong>
                }
                <br />
                <small>Keperluan: {{ br.purpose }}</small>
              </span>
            </div>
            <button matButton="filled" type="button" (click)="returnFile(br)">
              <mat-icon>assignment_turned_in</mat-icon>
              Catat Pengembalian
            </button>
          </div>
        }

        @if (!auth.isAdmin() && editRequest(); as req) {
          @if (req.status === 'PENDING') {
            <div class="pending-banner no-print">
              <mat-progress-bar mode="indeterminate" />
              <div class="pending-banner-content">
                <div class="m3-callout-body">
                  <mat-icon>hourglass_top</mat-icon>
                  <span>
                    @if (req.requestType === 'LUNAS') {
                      Pengajuan <strong>Pelunasan</strong> Anda sedang
                      <strong>menunggu persetujuan Admin</strong>.
                    } @else if (req.requestType === 'HAPUS') {
                      Pengajuan <strong>Hapus Berkas</strong> Anda sedang
                      <strong>menunggu persetujuan Admin</strong>.
                    } @else {
                      Perubahan Anda sedang <strong>menunggu persetujuan Admin</strong>. Data berkas
                      akan diperbarui otomatis setelah disetujui.
                    }
                  </span>
                </div>
                @if (req.changes && req.changes.length > 0) {
                  <div class="diff-box">
                    <div class="diff-box-title">Perubahan yang Diajukan (Sebelum vs. Sesudah)</div>
                    <div class="diff-scroll">
                      <table class="diff-table">
                        <thead>
                          <tr>
                            <th>Bagian</th>
                            <th>Sebelum</th>
                            <th>Sesudah</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (item of req.changes; track item.label) {
                            <tr>
                              <td class="diff-field">{{ item.label }}</td>
                              <td class="diff-before">{{ item.before }}</td>
                              <td class="diff-after">{{ item.after }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                }
              </div>
            </div>
          } @else if (req.status === 'REJECTED') {
            <div class="m3-callout error no-print">
              <div class="m3-callout-body">
                <mat-icon>block</mat-icon>
                <span>
                  Perubahan sebelumnya ditolak oleh <strong>{{ req.reviewedBy }}</strong>.
                  @if (req.adminNote) {
                    Perlu diperbaiki: <strong>{{ req.adminNote }}</strong>.
                  }
                  Silakan klik <strong>Edit / Pindah Laci</strong> untuk memperbaiki dan mengirim
                  ulang.
                </span>
              </div>
            </div>
          } @else if (req.status === 'APPROVED') {
            <div class="m3-callout approval-approved no-print">
              <div class="m3-callout-body">
                <mat-icon>check_circle</mat-icon>
                <span>
                  Perubahan terakhir Anda telah disetujui dan diterapkan oleh
                  <strong>{{ req.reviewedBy }}</strong>.
                  @if (req.adminNote) {
                    (Catatan: {{ req.adminNote }})
                  }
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
                  @if (log.actorName || log.actorEmail) {
                    <p class="audit-reason">
                      Petugas: {{ log.actorName || log.actorEmail }}
                      @if (log.actorName && log.actorEmail && log.actorName !== log.actorEmail) {
                        ({{ log.actorEmail }})
                      }
                    </p>
                  }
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
      .pending-banner {
        border: 1px solid var(--warning-border);
        border-radius: var(--radius);
        background: var(--warning-bg);
        overflow: hidden;
        margin-bottom: 20px;
      }
      .pending-banner-content {
        padding: 14px 18px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        color: var(--warning-text);
      }
      .approval-approved {
        background: #ecfdf5;
        border-color: #a7f3d0;
        color: #065f46;
      }
      .approval-approved .m3-callout-body mat-icon {
        color: #059669;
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
      .borrow-banner {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 16px;
        background: #eef2ff;
        border-color: #c7d2fe;
        color: #312e81;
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
  private borrowSvc = inject(BorrowService);
  readonly auth = inject(AuthService);
  private editReqSvc = inject(EditRequestService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

  detail = signal<LoanDetail | null>(null);
  logs = signal<AuditLog[]>([]);
  activeBorrow = signal<BorrowRecord | null>(null);
  editRequest = signal<EditRequest | null>(null);
  error = signal<string | null>(null);
  loading = signal(true);
  jaminanCols = ['jenis', 'nama', 'nomor', 'tanggalSk', 'jenisBerkas'];

  canEditDirectly(): boolean {
    return this.auth.isAdmin() || this.editRequest()?.status !== 'PENDING';
  }

  canSubmitAction(): boolean {
    return this.auth.isAdmin() || this.editRequest()?.status !== 'PENDING';
  }

  isOverdue(rec: BorrowRecord): boolean {
    return isBorrowOverdue(rec);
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

  async borrowFile(d: LoanDetail): Promise<void> {
    if (!d.loan.id) return;
    const res = await firstValueFrom(
      this.dialog
        .open<BorrowDialogComponent, BorrowDialogData, BorrowDialogResult>(BorrowDialogComponent, {
          width: '500px',
          maxWidth: '95vw',
          data: {
            numberLoan: d.loan.numberLoan,
            cif: d.loan.cif,
            namaCustomer: d.cif?.nama,
            slotKode: d.loan.slotKode,
          },
        })
        .afterClosed(),
    );
    if (!res) return;

    try {
      await this.borrowSvc.borrowLoan({
        loanId: d.loan.id,
        numberLoan: d.loan.numberLoan,
        cif: d.loan.cif,
        namaCustomer: d.cif?.nama,
        slotKode: d.loan.slotKode,
        borrowerName: res.borrowerName,
        borrowerUnit: res.borrowerUnit,
        purpose: res.purpose,
        dueDate: res.dueDate,
        createdByName: this.auth.currentUser()?.displayName,
      });
      this.snack.open(`Peminjaman berkas ${d.loan.numberLoan} berhasil dicatat.`, 'OK', {
        duration: 3500,
      });
      await this.load(d.loan.id);
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal mencatat peminjaman berkas.'), 'OK', {
        duration: 4500,
      });
    }
  }

  async returnFile(br: BorrowRecord): Promise<void> {
    if (!br.id) return;
    const res = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: 'Catat Pengembalian Berkas',
            message: `Pastikan berkas ${br.numberLoan} dari ${br.borrowerName} sudah kembali lengkap.`,
            reasonLabel: 'Catatan pengembalian (opsional)',
            reasonPlaceholder: 'Mis. Berkas lengkap dan tersimpan kembali',
            confirmLabel: 'Konfirmasi Kembali',
            icon: 'assignment_turned_in',
          },
        })
        .afterClosed(),
    );
    if (!res?.confirmed) return;

    try {
      await this.borrowSvc.returnLoan({ borrowId: br.id, returnNote: res.reason });
      this.snack.open('Pengembalian berkas berhasil dicatat.', 'OK', { duration: 3000 });
      await this.load(br.loanId);
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal mencatat pengembalian berkas.'), 'OK', {
        duration: 4500,
      });
    }
  }

  async markLunas(d: LoanDetail): Promise<void> {
    if (!d.loan.id) return;
    const isAdmin = this.auth.isAdmin();
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: isAdmin ? 'Tandai Pinjaman Lunas' : 'Ajukan Pelunasan Berkas',
            message: isAdmin
              ? 'Pinjaman akan ditandai LUNAS dan slot penyimpanan akan dikosongkan kembali.'
              : 'Pengajuan pelunasan akan dikirim ke Admin untuk disetujui sebelum slot dikosongkan.',
            details: [
              `No. Pinjaman: ${d.loan.numberLoan}`,
              ...(d.loan.slotKode ? [`Slot ${d.loan.slotKode} akan dilepas`] : []),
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
        await this.loanSvc.markLunas(d.loan.id, result.reason);
        this.snack.open('Pinjaman LUNAS. Slot dikosongkan.', 'OK', { duration: 3000 });
      } else {
        await this.editReqSvc.submitActionForApproval({
          requestType: 'LUNAS',
          loanId: d.loan.id,
          cif: d.loan.cif,
          numberLoan: d.loan.numberLoan,
          namaCustomer: d.cif?.nama,
          slotKode: d.loan.slotKode,
          requestedByName: this.auth.currentUser()?.displayName ?? '',
          reason: result.reason ?? '',
        });
        this.snack.open('Pengajuan pelunasan dikirim ke Admin untuk persetujuan.', 'OK', {
          duration: 4500,
        });
      }
      await this.load(d.loan.id);
    } catch (err: unknown) {
      this.snack.open(errorMessage(err), 'OK', { duration: 4000 });
    }
  }

  async hapus(d: LoanDetail): Promise<void> {
    if (!d.loan.id) return;
    const isAdmin = this.auth.isAdmin();
    const isActive = d.loan.status === 'AKTIF' && !!d.loan.slotKode;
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
              `No. Pinjaman: ${d.loan.numberLoan}`,
              ...(isActive
                ? [`Slot ${d.loan.slotKode} akan dikosongkan dan ruang di laci kembali tersedia`]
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
        await this.loanSvc.deleteLoan(d.loan.id, result.reason);
        this.snack.open(
          isActive ? 'Berkas dihapus. Ruang di laci kembali tersedia.' : 'Berkas berhasil dihapus.',
          'OK',
          { duration: 3000 },
        );
        await this.router.navigate(['/loans']);
      } else {
        await this.editReqSvc.submitActionForApproval({
          requestType: 'HAPUS',
          loanId: d.loan.id,
          cif: d.loan.cif,
          numberLoan: d.loan.numberLoan,
          namaCustomer: d.cif?.nama,
          slotKode: d.loan.slotKode,
          requestedByName: this.auth.currentUser()?.displayName ?? '',
          reason: result.reason ?? '',
        });
        this.snack.open('Pengajuan penghapusan berkas dikirim ke Admin untuk persetujuan.', 'OK', {
          duration: 4500,
        });
        await this.load(d.loan.id);
      }
    } catch (err: unknown) {
      this.snack.open(errorMessage(err), 'OK', { duration: 4000 });
    }
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const user = this.auth.currentUser();
      const [detail, auditLogs, borrows, req] = await Promise.all([
        this.loanSvc.getDetail(id),
        this.auditSvc.getByLoan(id).catch(() => []),
        this.borrowSvc.getByLoan(id).catch(() => []),
        user && user.role !== 'ADMIN'
          ? this.editReqSvc
              .getPendingForLoan(id)
              .then((p) => p ?? this.editReqSvc.getLatestForLoanAndUser(id, user.username))
              .catch(() => null)
          : Promise.resolve(null),
      ]);
      this.detail.set(detail);
      this.logs.set(auditLogs);
      this.activeBorrow.set(borrows.find((b) => b.status === 'DIPINJAM') ?? null);
      this.editRequest.set(req);
    } catch (error: unknown) {
      this.detail.set(null);
      this.logs.set([]);
      this.activeBorrow.set(null);
      this.editRequest.set(null);
      this.error.set(errorMessage(error, 'Gagal memuat detail pinjaman.'));
    } finally {
      this.loading.set(false);
    }
  }
}
