import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { LoanDetail, LoanService } from '../../services/loan.service';
import { errorMessage } from '../../utils/error-message';

@Component({
  selector: 'app-loan-detail',
  imports: [CurrencyPipe, DatePipe, RouterLink, MatButtonModule, MatIconModule, MatTableModule],
  template: `
    <a mat-button routerLink="/loans" class="back">
      <mat-icon>arrow_back</mat-icon> Daftar Pinjaman
    </a>

    @if (loading()) {
      <p class="muted">Memuat detail pinjaman…</p>
    } @else if (error()) {
      <div class="error">
        <mat-icon>error_outline</mat-icon>
        <p>{{ error() }}</p>
      </div>
    } @else if (detail(); as d) {
      <div class="header">
        <h2>{{ d.loan.numberLoan }}</h2>
        <span class="status" [class.lunas]="d.loan.status === 'LUNAS'">{{ d.loan.status }}</span>
      </div>

      <section class="fields">
        <div class="field">
          <span class="label">CIF</span><span class="value">{{ d.loan.cif }}</span>
        </div>
        <div class="field">
          <span class="label">Nama CIF</span>
          <span class="value">{{ d.cif?.nama ?? '-' }}</span>
        </div>
        <div class="field">
          <span class="label">Kreditur</span><span class="value">{{ d.loan.namaKreditur }}</span>
        </div>
        <div class="field">
          <span class="label">Plafon</span>
          <span class="value">{{ d.loan.plafon | currency: 'IDR' : 'symbol' : '1.0-0' }}</span>
        </div>
        <div class="field">
          <span class="label">Tanggal Perjanjian</span>
          <span class="value">{{ d.loan.tanggalPerjanjianKredit | date: 'dd MMM yyyy' }}</span>
        </div>
        <div class="field">
          <span class="label">Nomor Perjanjian</span>
          <span class="value">{{ d.loan.nomorPerjanjianKredit }}</span>
        </div>
        <div class="field">
          <span class="label">Dicatat</span>
          <span class="value">{{ d.loan.createdAt | date: 'dd MMM yyyy HH:mm' }}</span>
        </div>
        @if (d.loan.status === 'LUNAS' && d.loan.tanggalLunas) {
          <div class="field">
            <span class="label">Tanggal Lunas</span>
            <span class="value">{{ d.loan.tanggalLunas | date: 'dd MMM yyyy' }}</span>
          </div>
        }
      </section>

      <h3>Lokasi Penyimpanan</h3>
      @if (d.slot; as slot) {
        <section class="fields">
          <div class="field">
            <span class="label">Slot</span><span class="value">{{ slot.kode }}</span>
          </div>
          <div class="field">
            <span class="label">Laci</span><span class="value">{{ slot.laci }}</span>
          </div>
          <div class="field">
            <span class="label">Rak</span><span class="value">{{ slot.rak }}</span>
          </div>
          <div class="field">
            <span class="label">Status Slot</span><span class="value">{{ slot.status }}</span>
          </div>
        </section>
      } @else {
        <p class="muted">Tidak ada slot tercatat untuk pinjaman ini.</p>
      }

      <h3>Jaminan ({{ d.jaminan.length }})</h3>
      @if (d.jaminan.length === 0) {
        <p class="muted">Belum ada jaminan yang tercatat.</p>
      } @else {
        <table
          mat-table
          [dataSource]="d.jaminan"
          style="width: 100%; box-shadow: var(--mat-sys-level1)"
        >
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
            <td mat-cell *matCellDef="let j">{{ j.jenisBerkas }}</td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="jaminanCols"></tr>
          <tr mat-row *matRowDef="let row; columns: jaminanCols"></tr>
        </table>
      }
    }
  `,
  styles: [
    `
      .back {
        margin-bottom: 8px;
      }
      .header {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .header h2 {
        margin: 0;
      }
      .status {
        background: var(--mat-sys-primary-container);
        color: var(--mat-sys-on-primary-container);
        border-radius: 999px;
        padding: 2px 12px;
        font-size: 12px;
        font-weight: 600;
      }
      .status.lunas {
        background: var(--mat-sys-surface-container-highest);
        color: var(--mat-sys-on-surface-variant);
      }
      .fields {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 16px;
        margin: 16px 0 24px;
        max-width: 1000px;
      }
      .field {
        background: var(--mat-sys-surface-container);
        color: var(--mat-sys-on-surface);
        border-radius: 10px;
        padding: 12px 16px;
        box-shadow: var(--mat-sys-level1);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .label {
        color: var(--mat-sys-on-surface-variant);
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .value {
        font-size: 16px;
        font-weight: 500;
      }
      .muted {
        color: var(--mat-sys-on-surface-variant);
      }
      .error {
        display: flex;
        align-items: center;
        gap: 12px;
        background: var(--mat-sys-error-container);
        color: var(--mat-sys-on-error-container);
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 8px;
        padding: 12px 16px;
      }
      .error p {
        margin: 0;
      }
    `,
  ],
})
export class LoanDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private loanSvc = inject(LoanService);

  detail = signal<LoanDetail | null>(null);
  error = signal<string | null>(null);
  loading = signal(true);
  jaminanCols = ['jenis', 'nama', 'nomor', 'tanggalSk', 'jenisBerkas'];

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

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.detail.set(await this.loanSvc.getDetail(id));
    } catch (error: unknown) {
      this.detail.set(null);
      this.error.set(errorMessage(error, 'Gagal memuat detail pinjaman.'));
    } finally {
      this.loading.set(false);
    }
  }
}
