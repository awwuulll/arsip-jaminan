import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConfirmDialogComponent } from '../../components/confirm-dialog/confirm-dialog.component';
import {
  ReasonDialogComponent,
  ReasonDialogResult,
} from '../../components/reason-dialog/reason-dialog.component';
import { AppUser } from '../../models';
import { AuthService } from '../../services/auth.service';
import { errorMessage } from '../../utils/error-message';

@Component({
  selector: 'app-user-management',
  imports: [
    DatePipe,
    MatDialogModule,
    MatIconModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  template: `
    <div class="page-shell users-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Kelola User</h1>
          <p class="page-subtitle">
            Kelola akun Google yang diizinkan mengakses Arsip Jaminan di Cloud Firestore.
          </p>
        </div>
        <button type="button" class="btn-refresh" [disabled]="busy()" (click)="refresh()">
          <mat-icon>refresh</mat-icon>
          <span>Muat Ulang</span>
        </button>
      </div>

      <section class="m3-card-elevated panel-card info-panel">
        <mat-icon class="info-icon">info_outline</mat-icon>
        <div>
          <h2 class="section-title">Cara Menambahkan Staff Baru</h2>
          <p class="section-desc">
            Bagikan tautan aplikasi ini kepada staff. Saat staff menekan
            <strong>Masuk dengan Google</strong> pertama kali, akunnya akan muncul di tabel bawah
            dengan status <strong>MENUNGGU AKTIVASI</strong>. Klik tombol centang untuk
            mengaktifkan aksesnya.
          </p>
        </div>
      </section>

      <section class="table-card">
        <div class="table-card-head">
          <div>
            <h2 class="section-title">Daftar Akun Pengguna ({{ users().length }})</h2>
            <p class="section-desc">
              Autentikasi dikelola oleh Firebase Google Sign-In; peran & status disimpan di
              Firestore.
            </p>
          </div>
        </div>

        <div class="table-scroll">
          <table class="v2-table">
            <thead>
              <tr>
                <th>Email Google</th>
                <th>Nama Lengkap</th>
                <th>Peran</th>
                <th>Status</th>
                <th>Terdaftar</th>
                <th class="col-actions">Aksi</th>
              </tr>
            </thead>
            <tbody>
              @for (user of users(); track user.uid) {
                <tr>
                  <td>
                    <span class="mono-id">{{ user.email }}</span>
                  </td>
                  <td>
                    <strong>{{ user.displayName }}</strong>
                  </td>
                  <td>
                    <span class="status-badge" [class.neutral]="user.role === 'USER'">
                      {{ user.role === 'ADMIN' ? 'SUPER USER' : 'USER BIASA' }}
                    </span>
                  </td>
                  <td>
                    <span
                      class="status-badge"
                      [class.active-badge]="user.active"
                      [class.inactive-badge]="!user.active"
                    >
                      {{ user.active ? 'AKTIF' : 'MENUNGGU' }}
                    </span>
                  </td>
                  <td class="muted-cell">{{ user.createdAt | date: 'dd MMM yyyy' }}</td>
                  <td class="col-actions">
                    <div class="row-actions">
                      <button
                        type="button"
                        class="icon-btn"
                        matTooltip="Ubah nama lengkap"
                        [disabled]="busy()"
                        (click)="renameUser(user)"
                      >
                        <mat-icon>edit</mat-icon>
                      </button>
                      @if (user.role === 'USER') {
                        <button
                          type="button"
                          class="icon-btn"
                          [matTooltip]="user.active ? 'Nonaktifkan user' : 'Aktifkan user'"
                          [disabled]="busy()"
                          (click)="toggleActive(user)"
                        >
                          <mat-icon>{{ user.active ? 'block' : 'check_circle' }}</mat-icon>
                        </button>
                        <button
                          type="button"
                          class="icon-btn danger"
                          matTooltip="Hapus user"
                          [disabled]="busy()"
                          (click)="deleteUser(user)"
                        >
                          <mat-icon>delete_outline</mat-icon>
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
  styles: [
    `
      .users-page {
        max-width: 1080px;
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .users-page .page-header {
        margin-bottom: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
      }
      .btn-refresh {
        height: 38px;
        padding: 0 14px;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--surface);
        color: var(--ink);
        font-size: 0.84rem;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
      }
      .btn-refresh mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .btn-refresh:hover:not(:disabled) {
        background: var(--accent-soft);
        border-color: #bfdbfe;
        color: var(--accent);
      }
      .panel-card {
        padding: 18px 22px;
      }
      .info-panel {
        display: flex;
        align-items: flex-start;
        gap: 12px;
      }
      .info-icon {
        color: var(--accent);
        margin-top: 2px;
        flex-shrink: 0;
      }
      .section-title {
        margin: 0;
      }
      .section-desc {
        margin: 4px 0 0;
        font-size: 0.8rem;
        color: var(--ink-muted);
        line-height: 1.45;
      }
      .table-card-head {
        padding: 20px 24px 16px;
        border-bottom: 1px solid var(--border);
      }
      .v2-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.84rem;
      }
      .v2-table th {
        text-align: left;
        padding: 12px 16px;
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.68rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--ink-muted);
        background: #f8fafc;
        border-bottom: 1px solid var(--border);
      }
      .v2-table td {
        padding: 14px 16px;
        border-bottom: 1px solid var(--border);
        color: var(--ink);
        vertical-align: middle;
      }
      .v2-table tbody tr:last-child td {
        border-bottom: none;
      }
      .mono-id {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.78rem;
        font-weight: 600;
        background: #f1f5f9;
        border: 1px solid var(--border);
        padding: 3px 8px;
        border-radius: 4px;
      }
      .muted-cell {
        color: var(--ink-muted);
        font-size: 0.8rem;
      }
      .status-badge.active-badge {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
      }
      .status-badge.inactive-badge {
        background: #fffbeb;
        color: #92400e;
        border: 1px solid #fde68a;
      }
      .col-actions {
        text-align: right;
        width: 140px;
      }
      .row-actions {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
      }
      .icon-btn {
        width: 32px;
        height: 32px;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--surface);
        color: var(--ink-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .icon-btn mat-icon {
        font-size: 17px;
        width: 17px;
        height: 17px;
      }
      .icon-btn:hover:not(:disabled) {
        color: var(--accent);
        background: var(--accent-soft);
        border-color: #bfdbfe;
      }
      .icon-btn.danger:hover:not(:disabled) {
        color: var(--error-text);
        background: var(--error-bg);
        border-color: var(--error-border);
      }
      .icon-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
    `,
  ],
})
export class UserManagementComponent implements OnInit {
  private auth = inject(AuthService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

  users = signal<AppUser[]>([]);
  busy = signal(false);

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  async refresh(): Promise<void> {
    try {
      this.users.set(await this.auth.listUsers());
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal memuat daftar user.'), 'OK', { duration: 4000 });
    }
  }

  async renameUser(user: AppUser): Promise<void> {
    if (this.busy()) return;
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: `Ubah Nama: ${user.email}`,
            message: `Masukkan nama lengkap baru untuk ditampilkan pada akun ${user.email}.`,
            reasonLabel: 'Nama Lengkap',
            reasonPlaceholder: user.displayName,
            confirmLabel: 'Simpan Nama',
            icon: 'edit',
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed) return;
    const cleanName = result.reason?.trim() ?? '';
    if (!cleanName) {
      this.snack.open('Nama lengkap wajib diisi.', 'OK', { duration: 4000 });
      return;
    }

    this.busy.set(true);
    try {
      await this.auth.updateUser(user.uid, { displayName: cleanName });
      await this.refresh();
      this.snack.open(`Nama untuk "${user.email}" berhasil diperbarui.`, 'OK', {
        duration: 3500,
      });
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal memperbarui nama user.'), 'OK', { duration: 5000 });
    } finally {
      this.busy.set(false);
    }
  }

  async toggleActive(user: AppUser): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.auth.updateUser(user.uid, { active: !user.active });
      await this.refresh();
      this.snack.open(
        `Akun "${user.email}" berhasil ${!user.active ? 'diaktifkan' : 'dinonaktifkan'}.`,
        'OK',
        { duration: 3000 },
      );
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal mengubah status user.'), 'OK', { duration: 4000 });
    } finally {
      this.busy.set(false);
    }
  }

  async deleteUser(user: AppUser): Promise<void> {
    if (this.busy()) return;
    const confirmed = await firstValueFrom(
      this.dialog
        .open(ConfirmDialogComponent, {
          width: '420px',
          data: {
            title: `Hapus User "${user.email}"`,
            message: `Profil ${user.displayName} (${user.email}) akan dihapus dari daftar akses.`,
            confirmLabel: 'Hapus User',
            tone: 'warn',
            icon: 'delete',
          },
        })
        .afterClosed(),
    );
    if (!confirmed) return;

    this.busy.set(true);
    try {
      await this.auth.deleteUser(user.uid);
      await this.refresh();
      this.snack.open(`User "${user.email}" berhasil dihapus.`, 'OK', { duration: 3000 });
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal menghapus user.'), 'OK', { duration: 4000 });
    } finally {
      this.busy.set(false);
    }
  }
}
