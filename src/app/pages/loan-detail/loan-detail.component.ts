import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ConfirmDialogComponent } from '../../components/confirm-dialog/confirm-dialog.component';
import { LoanDetail, LoanService } from '../../services/loan.service';
import { errorMessage } from '../../utils/error-message';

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
      <a matButton="text" routerLink="/loans" class="back-link">
        <mat-icon>arrow_back</mat-icon> Daftar Pinjaman
      </a>

      @if (loading()) {
        <div class="m3-card-elevated loading-card">
          <mat-progress-bar mode="indeterminate" />
          <p class="muted-text">Memuat detail pinjaman…</p>
        </div>
      } @else if (error()) {
        <div class="m3-callout error">
          <div class="m3-callout-body">
            <mat-icon>error_outline</mat-icon>
            <span>{{ error() }}</span>
          </div>
        </div>
      } @else if (detail(); as d) {
        <section class="m3-card-elevated hero-card">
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
            @if (d.loan.status === 'AKTIF') {
              <button matButton="tonal" type="button" (click)="markLunas(d)">
                <mat-icon>task_alt</mat-icon>
                Tandai Lunas
              </button>
            }
          </div>
        </section>

        <div class="detail-grid">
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
                  <span class="field-label">Rak</span>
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

        <section class="jaminan-section">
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
        flex-wrap: wrap;
        align-items: center;
        gap: 20px;
      }
      .hero-plafon {
        display: flex;
        flex-direction: column;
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
    `,
  ],
})
export class LoanDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private loanSvc = inject(LoanService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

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

  async markLunas(d: LoanDetail): Promise<void> {
    if (!d.loan.id) return;
    const confirmed = await firstValueFrom(
      this.dialog
        .open(ConfirmDialogComponent, {
          width: '420px',
          data: {
            title: 'Tandai Pinjaman Lunas',
            message: 'Pinjaman akan ditandai LUNAS dan slot penyimpanan akan dikosongkan kembali.',
            details: [
              `No. Pinjaman: ${d.loan.numberLoan}`,
              ...(d.loan.slotKode ? [`Slot ${d.loan.slotKode} akan dilepas`] : []),
            ],
            confirmLabel: 'Tandai Lunas',
            icon: 'task_alt',
          },
        })
        .afterClosed(),
    );
    if (!confirmed) return;

    try {
      await this.loanSvc.markLunas(d.loan.id);
      this.snack.open('Pinjaman LUNAS. Slot dikosongkan.', 'OK', { duration: 3000 });
      await this.load(d.loan.id);
    } catch (err: unknown) {
      this.snack.open(errorMessage(err), 'OK', { duration: 4000 });
    }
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
