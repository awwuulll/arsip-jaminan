import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { LoanDetail, LoanService } from '../../services/loan.service';
import { errorMessage } from '../../utils/error-message';

export interface LoanDetailDialogData {
  loanId: number;
  numberLoan: string;
  cif: string;
}

@Component({
  selector: 'app-loan-detail-dialog',
  imports: [CurrencyPipe, DatePipe, RouterLink, MatDialogModule, MatIconModule, MatProgressBarModule],
  template: `
    <div class="dlg-shell">
      <div class="dlg-head">
        <div class="dlg-title-group">
          <span class="dlg-icon" aria-hidden="true">
            <mat-icon>description</mat-icon>
          </span>
          <div>
            <div class="title-row">
              <h2 class="dlg-title">{{ data.numberLoan }}</h2>
              @if (detail(); as d) {
                <span
                  class="status-pill"
                  [class.aktif]="d.loan.status === 'AKTIF'"
                  [class.lunas]="d.loan.status === 'LUNAS'"
                >
                  {{ d.loan.status }}
                </span>
              }
            </div>
            <p class="dlg-subtitle">CIF {{ data.cif }} · Pratinjau Berkas Arsip</p>
          </div>
        </div>
        <button
          type="button"
          class="btn-close"
          aria-label="Tutup modal"
          (click)="dialogRef.close()"
        >
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading()) {
        <div class="dlg-loading">
          <mat-progress-bar mode="indeterminate" />
          <p>Memuat detail berkas…</p>
        </div>
      } @else if (error()) {
        <div class="dlg-error" role="alert">
          <mat-icon>error_outline</mat-icon>
          <span>{{ error() }}</span>
        </div>
      } @else if (detail(); as d) {
        <div class="dlg-body">
          <section class="info-section">
            <h3 class="sec-label">Data Nasabah &amp; Pinjaman</h3>
            <div class="info-grid">
              <div class="info-item">
                <span class="k">Nomor CIF</span>
                <span class="v mono">{{ d.loan.cif }}</span>
              </div>
              <div class="info-item">
                <span class="k">Nama Customer</span>
                <span class="v">{{ d.cif?.nama || '-' }}</span>
              </div>
              <div class="info-item">
                <span class="k">Nomor Pinjaman</span>
                <span class="v mono">{{ d.loan.numberLoan }}</span>
              </div>
              <div class="info-item">
                <span class="k">Nama Kreditur</span>
                <span class="v">{{ d.loan.namaKreditur }}</span>
              </div>
              <div class="info-item">
                <span class="k">Nomor Perjanjian</span>
                <span class="v mono">{{ d.loan.nomorPerjanjianKredit }}</span>
              </div>
              <div class="info-item">
                <span class="k">Tanggal Perjanjian</span>
                <span class="v">{{ d.loan.tanggalPerjanjianKredit | date: 'dd MMM yyyy' }}</span>
              </div>
              <div class="info-item">
                <span class="k">Plafon</span>
                <span class="v strong">
                  {{ d.loan.plafon | currency: 'IDR' : 'symbol' : '1.0-0' }}
                </span>
              </div>
              <div class="info-item">
                <span class="k">Lokasi Penyimpanan</span>
                <span class="v">
                  @if (d.loan.status === 'LUNAS') {
                    <span class="muted">Sudah LUNAS (slot dikosongkan)</span>
                  } @else if (d.loan.slotKode) {
                    <span class="slot-chip">{{ d.loan.slotKode }}</span>
                  } @else {
                    <span class="muted">-</span>
                  }
                </span>
              </div>
              @if (d.loan.tanggalLunas) {
                <div class="info-item">
                  <span class="k">Tanggal Lunas</span>
                  <span class="v">{{ d.loan.tanggalLunas | date: 'dd MMM yyyy' }}</span>
                </div>
              }
            </div>
          </section>

          <section class="info-section">
            <h3 class="sec-label">Dokumen Jaminan ({{ d.jaminan.length }})</h3>
            @if (d.jaminan.length === 0) {
              <p class="muted">Belum ada dokumen jaminan tercatat.</p>
            } @else {
              <div class="table-wrap">
                <table class="j-table">
                  <thead>
                    <tr>
                      <th>Jenis</th>
                      <th>Nama</th>
                      <th>Nomor</th>
                      <th>Tanggal SK</th>
                      <th>Berkas</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (j of d.jaminan; track j.id ?? $index) {
                      <tr>
                        <td><span class="jenis-chip">{{ j.jenis }}</span></td>
                        <td>{{ j.nama }}</td>
                        <td class="mono">{{ j.nomor }}</td>
                        <td>{{ j.tanggalSk | date: 'dd MMM yyyy' }}</td>
                        <td>
                          <span
                            class="berkas-pill"
                            [class.asli]="j.jenisBerkas === 'ASLI'"
                            [class.copy]="j.jenisBerkas === 'COPY'"
                          >
                            {{ j.jenisBerkas }}
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        </div>
      }

      <div class="dlg-foot">
        <a
          class="btn-link-full"
          [routerLink]="['/loans', data.loanId]"
          (click)="dialogRef.close()"
        >
          <mat-icon>open_in_new</mat-icon>
          Buka Halaman Detail
        </a>
        <button type="button" class="btn-primary" (click)="dialogRef.close()">Tutup</button>
      </div>
    </div>
  `,
  styles: [
    `
      .dlg-shell {
        display: flex;
        flex-direction: column;
        max-height: 85vh;
        background: var(--surface, #fff);
        color: var(--ink, #0f172a);
      }
      .dlg-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 20px 24px 16px;
        border-bottom: 1px solid var(--border, #e2e8f0);
      }
      .dlg-title-group {
        display: flex;
        align-items: flex-start;
        gap: 12px;
      }
      .dlg-icon {
        width: 40px;
        height: 40px;
        border-radius: 8px;
        background: var(--accent-soft, #eff6ff);
        color: var(--accent, #1e40af);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .dlg-title {
        margin: 0;
        font-size: 1.1rem;
        font-weight: 700;
        letter-spacing: -0.01em;
      }
      .dlg-subtitle {
        margin: 2px 0 0;
        font-size: 0.78rem;
        color: var(--ink-muted, #64748b);
      }
      .status-pill {
        font-size: 0.68rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        letter-spacing: 0.04em;
      }
      .status-pill.aktif {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
      }
      .status-pill.lunas {
        background: #fffbeb;
        color: #b45309;
        border: 1px solid #fde68a;
      }
      .btn-close {
        width: 32px;
        height: 32px;
        border: 1px solid transparent;
        border-radius: 6px;
        background: transparent;
        color: var(--ink-muted, #64748b);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .btn-close:hover {
        background: #f1f5f9;
        color: var(--ink, #0f172a);
      }
      .dlg-loading {
        padding: 24px;
        text-align: center;
        color: var(--ink-muted, #64748b);
        font-size: 0.85rem;
      }
      .dlg-loading p {
        margin: 12px 0 0;
      }
      .dlg-error {
        margin: 20px 24px;
        padding: 12px 14px;
        border-radius: 8px;
        background: var(--error-bg, #fef2f2);
        border: 1px solid var(--error-border, #fecaca);
        color: var(--error-text, #b91c1c);
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.84rem;
      }
      .dlg-body {
        padding: 18px 24px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .sec-label {
        margin: 0 0 10px;
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.7rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--ink-muted, #64748b);
      }
      .info-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px 16px;
        background: #f8fafc;
        border: 1px solid var(--border, #e2e8f0);
        border-radius: 8px;
        padding: 14px 16px;
      }
      .info-item {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .k {
        font-size: 0.72rem;
        color: var(--ink-muted, #64748b);
      }
      .v {
        font-size: 0.86rem;
        font-weight: 500;
        color: var(--ink, #0f172a);
        word-break: break-word;
      }
      .v.strong {
        font-weight: 700;
        color: var(--accent, #1e40af);
      }
      .mono {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.8rem;
      }
      .slot-chip {
        display: inline-block;
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.76rem;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 4px;
        background: var(--accent-soft, #eff6ff);
        color: var(--accent, #1e40af);
        border: 1px solid #bfdbfe;
      }
      .muted {
        color: var(--ink-muted, #64748b);
        font-size: 0.82rem;
      }
      .table-wrap {
        overflow-x: auto;
        border: 1px solid var(--border, #e2e8f0);
        border-radius: 8px;
      }
      .j-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.82rem;
      }
      .j-table th {
        text-align: left;
        padding: 9px 12px;
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.66rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--ink-muted, #64748b);
        background: #f8fafc;
        border-bottom: 1px solid var(--border, #e2e8f0);
      }
      .j-table td {
        padding: 10px 12px;
        border-bottom: 1px solid var(--border, #e2e8f0);
      }
      .j-table tbody tr:last-child td {
        border-bottom: none;
      }
      .jenis-chip {
        font-size: 0.72rem;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 4px;
        background: #f1f5f9;
        color: #334155;
        white-space: nowrap;
      }
      .berkas-pill {
        font-size: 0.68rem;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 4px;
      }
      .berkas-pill.asli {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
      }
      .berkas-pill.copy {
        background: #f1f5f9;
        color: #475569;
        border: 1px solid #cbd5e1;
      }
      .dlg-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 24px 18px;
        border-top: 1px solid var(--border, #e2e8f0);
      }
      .btn-link-full {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--accent, #1e40af);
        text-decoration: none;
      }
      .btn-link-full mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .btn-link-full:hover {
        text-decoration: underline;
      }
      .btn-primary {
        height: 36px;
        padding: 0 18px;
        border: none;
        border-radius: 6px;
        background: var(--accent, #1e40af);
        color: #fff;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
      }
      .btn-primary:hover {
        background: var(--accent-hover, #1e3a8a);
      }
      @media (max-width: 600px) {
        .info-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class LoanDetailDialogComponent implements OnInit {
  private loanSvc = inject(LoanService);
  readonly dialogRef = inject(MatDialogRef<LoanDetailDialogComponent>);
  readonly data = inject<LoanDetailDialogData>(MAT_DIALOG_DATA);

  detail = signal<LoanDetail | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.detail.set(await this.loanSvc.getDetail(this.data.loanId));
    } catch (err: unknown) {
      this.error.set(errorMessage(err, 'Gagal memuat detail berkas.'));
    } finally {
      this.loading.set(false);
    }
  }
}
