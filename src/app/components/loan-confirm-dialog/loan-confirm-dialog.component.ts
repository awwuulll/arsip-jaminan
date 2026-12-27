import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Jaminan } from '../../models';

export interface LoanConfirmDialogData {
  cif: string;
  namaCustomer: string;
  numberLoan: string;
  namaKreditur: string;
  tanggalPerjanjianKredit: Date;
  nomorPerjanjianKredit: string;
  plafon: number;
  slotKode: string;
  laciLabel?: string;
  jaminan: Omit<Jaminan, 'id' | 'loanId'>[];
}

@Component({
  selector: 'app-loan-confirm-dialog',
  imports: [CurrencyPipe, DatePipe, MatDialogModule, MatIconModule],
  template: `
    <div class="dlg-shell">
      <div class="dlg-head">
        <div class="dlg-title-group">
          <span class="dlg-icon" aria-hidden="true">
            <mat-icon>fact_check</mat-icon>
          </span>
          <div>
            <h2 class="dlg-title">Konfirmasi Simpan Berkas</h2>
            <p class="dlg-subtitle">
              Periksa kembali seluruh informasi di bawah sebelum menyimpan berkas jaminan.
            </p>
          </div>
        </div>
        <button
          type="button"
          class="btn-close"
          aria-label="Tutup konfirmasi"
          (click)="dialogRef.close(false)"
        >
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="dlg-body">
        <section class="info-section">
          <h3 class="sec-label">1. Data Nasabah (CIF)</h3>
          <div class="info-grid">
            <div class="info-item">
              <span class="k">Nomor CIF</span>
              <span class="v mono">{{ data.cif }}</span>
            </div>
            <div class="info-item">
              <span class="k">Nama Customer</span>
              <span class="v">{{ data.namaCustomer || '-' }}</span>
            </div>
          </div>
        </section>

        <section class="info-section">
          <h3 class="sec-label">2. Data Pinjaman &amp; Lokasi Rak</h3>
          <div class="info-grid">
            <div class="info-item">
              <span class="k">Nomor Pinjaman</span>
              <span class="v mono">{{ data.numberLoan }}</span>
            </div>
            <div class="info-item">
              <span class="k">Nama Kreditur</span>
              <span class="v">{{ data.namaKreditur }}</span>
            </div>
            <div class="info-item">
              <span class="k">Nomor Perjanjian</span>
              <span class="v mono">{{ data.nomorPerjanjianKredit }}</span>
            </div>
            <div class="info-item">
              <span class="k">Tanggal Perjanjian</span>
              <span class="v">{{ data.tanggalPerjanjianKredit | date: 'dd MMM yyyy' }}</span>
            </div>
            <div class="info-item">
              <span class="k">Plafon</span>
              <span class="v strong">
                {{ data.plafon | currency: 'IDR' : 'symbol' : '1.0-0' }}
              </span>
            </div>
            <div class="info-item">
              <span class="k">Slot Penyimpanan</span>
              <span class="v">
                <span class="slot-chip">{{ data.slotKode }}</span>
                @if (data.laciLabel) {
                  <span class="muted"> · {{ data.laciLabel }}</span>
                }
              </span>
            </div>
          </div>
        </section>

        <section class="info-section">
          <h3 class="sec-label">3. Dokumen Jaminan ({{ data.jaminan.length }})</h3>
          <div class="table-wrap">
            <table class="j-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Jenis</th>
                  <th>Nama</th>
                  <th>Nomor</th>
                  <th>Tanggal SK</th>
                  <th>Berkas</th>
                </tr>
              </thead>
              <tbody>
                @for (j of data.jaminan; track $index) {
                  <tr>
                    <td class="mono muted">{{ $index + 1 }}</td>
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
        </section>
      </div>

      <div class="dlg-foot">
        <button type="button" class="btn-outline" (click)="dialogRef.close(false)">
          <mat-icon>edit</mat-icon>
          Periksa Lagi
        </button>
        <button type="button" class="btn-primary" (click)="dialogRef.close(true)">
          <mat-icon>check_circle</mat-icon>
          Konfirmasi &amp; Simpan
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      .dlg-shell {
        display: flex;
        flex-direction: column;
        max-height: 86vh;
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
      .dlg-title {
        margin: 0;
        font-size: 1.08rem;
        font-weight: 700;
      }
      .dlg-subtitle {
        margin: 3px 0 0;
        font-size: 0.8rem;
        color: var(--ink-muted, #64748b);
      }
      .btn-close {
        width: 32px;
        height: 32px;
        border: none;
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
      .dlg-body {
        padding: 18px 24px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .sec-label {
        margin: 0 0 8px;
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
        padding: 12px 16px;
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
      .muted {
        color: var(--ink-muted, #64748b);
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
        justify-content: flex-end;
        gap: 10px;
        padding: 14px 24px 18px;
        border-top: 1px solid var(--border, #e2e8f0);
        flex-wrap: wrap;
      }
      .btn-outline,
      .btn-primary {
        height: 38px;
        padding: 0 16px;
        border-radius: 6px;
        font-size: 0.84rem;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
      }
      .btn-outline mat-icon,
      .btn-primary mat-icon {
        font-size: 17px;
        width: 17px;
        height: 17px;
      }
      .btn-outline {
        background: var(--surface, #fff);
        border: 1px solid var(--border, #e2e8f0);
        color: var(--ink, #0f172a);
      }
      .btn-outline:hover {
        background: #f8fafc;
      }
      .btn-primary {
        background: var(--accent, #1e40af);
        border: none;
        color: #fff;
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
export class LoanConfirmDialogComponent {
  readonly dialogRef = inject(MatDialogRef<LoanConfirmDialogComponent, boolean>);
  readonly data = inject<LoanConfirmDialogData>(MAT_DIALOG_DATA);
}
