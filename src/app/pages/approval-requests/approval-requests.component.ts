import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  LoanDetailDialogComponent,
  LoanDetailDialogData,
} from '../../components/loan-detail-dialog/loan-detail-dialog.component';
import {
  ReasonDialogComponent,
  ReasonDialogResult,
} from '../../components/reason-dialog/reason-dialog.component';
import { EditRequest, EditRequestStatus } from '../../models';
import { AuthService } from '../../services/auth.service';
import { EditRequestService } from '../../services/edit-request.service';
import { LoanService } from '../../services/loan.service';
import { errorMessage } from '../../utils/error-message';

type RequestFilter = 'ALL' | EditRequestStatus;

const STATUS_LABELS: Record<EditRequestStatus, string> = {
  PENDING: 'MENUNGGU',
  APPROVED: 'DISETUJUI',
  REJECTED: 'DITOLAK',
  USED: 'SELESAI',
};

@Component({
  selector: 'app-approval-requests',
  imports: [DatePipe, MatDialogModule, MatIconModule, MatSnackBarModule],
  template: `
    <div class="page-shell approvals-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Persetujuan Admin</h1>
          <p class="page-subtitle">
            Tinjau pengajuan <strong>edit, pindah laci, pelunasan, dan hapus berkas</strong> dari
            staf. Saat ditolak, catatan perbaikan wajib diisi.
          </p>
        </div>
      </div>

      <div class="filter-bar">
        @for (opt of filterOptions; track opt.value) {
          <button
            type="button"
            class="filter-btn"
            [class.active]="filter() === opt.value"
            (click)="filter.set(opt.value)"
          >
            <span>{{ opt.label }}</span>
            <span class="filter-count">{{ countByFilter(opt.value) }}</span>
          </button>
        }
      </div>

      @if (loading()) {
        <div class="m3-card-elevated empty-state">
          <p class="muted-text">Memuat daftar perubahan…</p>
        </div>
      } @else if (filteredRequests().length === 0) {
        <div class="m3-card-elevated empty-state">
          <span class="empty-icon">
            <mat-icon>fact_check</mat-icon>
          </span>
          <h3>Tidak ada pengajuan</h3>
          <p>Belum ada perubahan edit / pindah laci untuk filter ini.</p>
        </div>
      } @else {
        <div class="req-list">
          @for (req of filteredRequests(); track req.id ?? req.createdAt) {
            <article class="m3-card-elevated req-card">
              <div class="req-head">
                <div class="req-title-group">
                  <div class="req-top-row">
                    <span
                      class="type-pill"
                      [class.type-lunas]="req.requestType === 'LUNAS'"
                      [class.type-hapus]="req.requestType === 'HAPUS'"
                    >
                      {{ req.requestType === 'LUNAS' ? 'PELUNASAN' : req.requestType === 'HAPUS' ? 'HAPUS BERKAS' : 'EDIT / PINDAH' }}
                    </span>
                    <button type="button" class="loan-link" (click)="openLoanPreview(req)">
                      {{ req.numberLoan }}
                    </button>
                    <span class="cif-badge">CIF {{ req.cif }}</span>
                    @if (req.namaCustomer && req.namaCustomer !== req.cif) {
                      <span class="customer-name">{{ req.namaCustomer }}</span>
                    }
                  </div>
                  <div class="req-meta">
                    <span>
                      Diajukan oleh <strong>{{ req.requestedByName }}</strong>
                      (<code>{{ req.requestedBy }}</code>)
                    </span>
                    <span>·</span>
                    <span>{{ req.createdAt | date: 'dd MMM yyyy HH:mm' }}</span>
                  </div>
                </div>

                <span
                  class="status-badge"
                  [class.pending-badge]="req.status === 'PENDING'"
                  [class.approved-badge]="req.status === 'APPROVED'"
                  [class.rejected-badge]="req.status === 'REJECTED'"
                  [class.neutral]="req.status === 'USED'"
                >
                  {{ statusLabel(req.status) }}
                </span>
              </div>

              @if (req.changes && req.changes.length > 0) {
                <div class="diff-box">
                  <div class="diff-box-title">
                    Perbandingan Perubahan — {{ req.changes.length }} bagian berubah
                  </div>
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
              } @else {
                <div class="req-reason-box">
                  <span class="reason-label">Ringkasan Pengajuan:</span>
                  <p>{{ req.reason }}</p>
                </div>
              }

              @if (req.adminNote) {
                <div class="admin-note-box" [class.rejected]="req.status === 'REJECTED'">
                  <strong>
                    {{ req.status === 'REJECTED' ? 'Catatan Perbaikan' : 'Catatan Admin' }}
                    ({{ req.reviewedBy }}):
                  </strong>
                  <span>{{ req.adminNote }}</span>
                </div>
              }

              <div class="req-footer">
                <div class="req-timestamps">
                  @if (req.reviewedAt) {
                    <span>
                      Ditinjau {{ req.reviewedAt | date: 'dd MMM yyyy HH:mm' }} oleh
                      {{ req.reviewedBy }}
                    </span>
                  }
                </div>

                <div class="req-actions">
                  <button type="button" class="btn-outline" (click)="openLoanPreview(req)">
                    <mat-icon>visibility</mat-icon>
                    Lihat Berkas
                  </button>
                  @if (req.status === 'PENDING') {
                    <button
                      type="button"
                      class="btn-reject"
                      [disabled]="busy()"
                      (click)="reject(req)"
                    >
                      <mat-icon>close</mat-icon>
                      Tolak
                    </button>
                    <button
                      type="button"
                      class="btn-approve"
                      [disabled]="busy()"
                      (click)="approve(req)"
                    >
                      <mat-icon>check</mat-icon>
                      Setujui &amp; Terapkan
                    </button>
                  }
                </div>
              </div>
            </article>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .approvals-page {
        max-width: 1080px;
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .approvals-page .page-header {
        margin-bottom: 0;
      }
      .filter-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .filter-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 7px 14px;
        border-radius: 6px;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--ink-muted);
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
      }
      .filter-btn:hover {
        background: #f8fafc;
        color: var(--ink);
      }
      .filter-btn.active {
        background: var(--accent-soft);
        border-color: #bfdbfe;
        color: var(--accent);
      }
      .filter-count {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.7rem;
        padding: 1px 6px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.06);
      }
      .req-list {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .req-card {
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .req-head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .req-top-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
      }
      .type-pill {
        font-size: 0.68rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        background: #dbeafe;
        color: #1e40af;
      }
      .type-pill.type-lunas {
        background: #fef3c7;
        color: #92400e;
      }
      .type-pill.type-hapus {
        background: #fee2e2;
        color: #991b1b;
      }
      .loan-link {
        font-size: 1rem;
        font-weight: 700;
        color: var(--accent);
        background: transparent;
        border: none;
        padding: 0;
        cursor: pointer;
        text-decoration: none;
      }
      .loan-link:hover {
        text-decoration: underline;
      }
      .cif-badge {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.72rem;
        font-weight: 600;
        color: var(--ink-muted);
        background: #f1f5f9;
        border: 1px solid var(--border);
        padding: 2px 8px;
        border-radius: 4px;
      }
      .customer-name {
        font-size: 0.84rem;
        color: var(--ink);
        font-weight: 500;
      }
      .req-meta {
        margin-top: 4px;
        font-size: 0.78rem;
        color: var(--ink-muted);
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .req-meta code {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.74rem;
      }
      .status-badge.pending-badge {
        background: var(--warning-bg);
        color: var(--warning-text);
        border: 1px solid var(--warning-border);
      }
      .status-badge.approved-badge {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
      }
      .status-badge.rejected-badge {
        background: var(--error-bg);
        color: var(--error-text);
        border: 1px solid var(--error-border);
      }
      .req-reason-box {
        background: #f8fafc;
        border: 1px solid var(--border);
        border-radius: 6px;
        padding: 10px 14px;
      }
      .reason-label {
        font-size: 0.7rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--ink-light);
      }
      .req-reason-box p {
        margin: 3px 0 0;
        font-size: 0.84rem;
        color: var(--ink);
        line-height: 1.45;
      }
      .admin-note-box {
        font-size: 0.8rem;
        color: var(--ink-muted);
        background: #f8fafc;
        border: 1px solid var(--border);
        border-radius: 6px;
        padding: 8px 12px;
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .admin-note-box.rejected {
        background: var(--error-bg);
        border-color: var(--error-border);
        color: var(--error-text);
      }
      .req-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-top: 8px;
        border-top: 1px solid var(--border);
      }
      .req-timestamps {
        font-size: 0.75rem;
        color: var(--ink-light);
      }
      .req-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .btn-outline,
      .btn-reject,
      .btn-approve {
        height: 36px;
        padding: 0 14px;
        border-radius: 6px;
        font-size: 0.8rem;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        text-decoration: none;
        cursor: pointer;
      }
      .btn-outline mat-icon,
      .btn-reject mat-icon,
      .btn-approve mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .btn-outline {
        background: var(--surface);
        border: 1px solid var(--border);
        color: var(--ink);
      }
      .btn-outline:hover {
        background: #f8fafc;
      }
      .btn-reject {
        background: var(--surface);
        border: 1px solid var(--error-border);
        color: var(--error-text);
      }
      .btn-reject:hover:not(:disabled) {
        background: var(--error-bg);
      }
      .btn-approve {
        background: var(--accent);
        border: none;
        color: #ffffff;
      }
      .btn-approve:hover:not(:disabled) {
        background: var(--accent-hover);
      }
      .btn-reject:disabled,
      .btn-approve:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    `,
  ],
})
export class ApprovalRequestsComponent implements OnInit {
  private editReqSvc = inject(EditRequestService);
  private loanSvc = inject(LoanService);
  private auth = inject(AuthService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

  requests = signal<EditRequest[]>([]);
  filter = signal<RequestFilter>('PENDING');
  loading = signal(true);
  busy = signal(false);

  readonly filterOptions: { value: RequestFilter; label: string }[] = [
    { value: 'PENDING', label: 'Menunggu' },
    { value: 'APPROVED', label: 'Disetujui' },
    { value: 'REJECTED', label: 'Ditolak' },
    { value: 'ALL', label: 'Semua' },
  ];

  filteredRequests = computed(() => {
    const f = this.filter();
    const list = this.requests();
    if (f === 'ALL') return list;
    return list.filter((r) => r.status === f);
  });

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  countByFilter(f: RequestFilter): number {
    if (f === 'ALL') return this.requests().length;
    return this.requests().filter((r) => r.status === f).length;
  }

  statusLabel(status: EditRequestStatus): string {
    return STATUS_LABELS[status];
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    try {
      const list = await this.editReqSvc.getAll();
      this.requests.set(list);
      await this.editReqSvc.refreshPendingCount();
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal memuat daftar perubahan.'), 'OK', { duration: 4000 });
    } finally {
      this.loading.set(false);
    }
  }

  openLoanPreview(req: EditRequest): void {
    this.dialog.open<LoanDetailDialogComponent, LoanDetailDialogData>(LoanDetailDialogComponent, {
      width: '680px',
      maxWidth: '95vw',
      panelClass: 'loan-modal-panel',
      data: {
        loanId: req.loanId,
        numberLoan: req.numberLoan,
        cif: req.cif,
      },
    });
  }

  async approve(req: EditRequest): Promise<void> {
    const admin = this.auth.currentUser();
    if (!admin || !req.id || this.busy()) return;
    const reqType = req.requestType ?? 'EDIT';
    const actionLabel =
      reqType === 'LUNAS'
        ? 'Pelunasan'
        : reqType === 'HAPUS'
          ? 'Penghapusan Berkas'
          : 'Perubahan';

    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: `Setujui ${actionLabel} ${req.numberLoan}`,
            message: `Pengajuan ${actionLabel.toLowerCase()} dari ${req.requestedByName} pada berkas CIF ${req.cif} akan langsung diterapkan ke data arsip.`,
            reasonLabel: 'Catatan admin (opsional)',
            reasonPlaceholder: 'Mis. Sudah diverifikasi sesuai berkas fisik',
            confirmLabel: 'Setujui & Terapkan',
            tone: reqType === 'HAPUS' ? 'warn' : 'primary',
            icon: 'check_circle',
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed) return;

    this.busy.set(true);
    try {
      if (reqType === 'LUNAS') {
        await this.loanSvc.markLunas(req.loanId, req.reason);
      } else if (reqType === 'HAPUS') {
        await this.loanSvc.deleteLoan(req.loanId, req.reason);
      } else if (req.afterPayload) {
        await this.loanSvc.updateLoan(req.loanId, {
          ...req.afterPayload,
          namaCustomer: req.afterPayload.namaCustomer || undefined,
        });
      }
      await this.editReqSvc.markApproved(req.id, admin.username, result.reason);
      await this.refresh();
      this.snack.open(`${actionLabel} ${req.numberLoan} disetujui dan telah diterapkan.`, 'OK', {
        duration: 3500,
      });
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal menerapkan pengajuan.'), 'OK', { duration: 4500 });
    } finally {
      this.busy.set(false);
    }
  }

  async reject(req: EditRequest): Promise<void> {
    const admin = this.auth.currentUser();
    if (!admin || !req.id || this.busy()) return;
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '460px',
          data: {
            title: `Tolak Perubahan ${req.numberLoan}`,
            message: `Perubahan dari ${req.requestedByName} untuk CIF ${req.cif} akan ditolak dan tidak diterapkan. Berikan catatan agar user dapat memperbaikinya.`,
            reasonLabel: 'Catatan perbaikan (wajib)',
            reasonPlaceholder: 'Jelaskan bagian mana yang perlu diperbaiki oleh user',
            confirmLabel: 'Tolak Perubahan',
            tone: 'warn',
            icon: 'block',
            required: true,
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed || !result.reason?.trim()) return;

    this.busy.set(true);
    try {
      await this.editReqSvc.rejectRequest(req.id, admin.username, result.reason);
      await this.refresh();
      this.snack.open(`Perubahan ${req.numberLoan} ditolak dengan catatan perbaikan.`, 'OK', {
        duration: 3500,
      });
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal menolak perubahan.'), 'OK', { duration: 4000 });
    } finally {
      this.busy.set(false);
    }
  }
}
