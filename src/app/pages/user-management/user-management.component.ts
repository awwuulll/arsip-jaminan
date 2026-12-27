import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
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
    FormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  template: `
    <div class="page-shell users-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Kelola User</h1>
          <p class="page-subtitle">
            Buat ID pengguna dan password untuk user biasa, atur status aktif, atau reset password.
          </p>
        </div>
      </div>

      <section class="m3-card-elevated panel-card">
        <div class="panel-header">
          <div>
            <h2 class="section-title">Buat User Biasa Baru</h2>
            <p class="section-desc">
              User biasa dapat mengakses semua menu arsip kecuali Kelola User dan Persetujuan Edit.
              Untuk edit/pindah laci, user harus mengajukan persetujuan admin.
            </p>
          </div>
        </div>

        <form (ngSubmit)="createUser()" class="create-grid">
          <div class="v2-field">
            <label class="v2-label" for="new-username">
              ID Pengguna <span class="star">*</span>
            </label>
            <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
              <input
                id="new-username"
                name="username"
                matInput
                [(ngModel)]="newUsername"
                placeholder="Mis. staff01"
                autocomplete="off"
              />
            </mat-form-field>
          </div>

          <div class="v2-field">
            <label class="v2-label" for="new-display">
              Nama Lengkap <span class="star">*</span>
            </label>
            <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
              <input
                id="new-display"
                name="displayName"
                matInput
                [(ngModel)]="newDisplayName"
                placeholder="Mis. Andi Pratama"
                autocomplete="off"
              />
            </mat-form-field>
          </div>

          <div class="v2-field">
            <label class="v2-label" for="new-password">
              Password <span class="star">*</span>
            </label>
            <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
              <input
                id="new-password"
                name="password"
                matInput
                [type]="showPassword() ? 'text' : 'password'"
                [(ngModel)]="newPassword"
                placeholder="Minimal 4 karakter"
                autocomplete="new-password"
              />
              <button
                type="button"
                matSuffix
                class="toggle-eye"
                (click)="showPassword.set(!showPassword())"
                aria-label="Tampilkan atau sembunyikan password"
              >
                <mat-icon>{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
              </button>
            </mat-form-field>
          </div>

          <div class="submit-wrap">
            <button
              type="submit"
              class="btn-primary"
              [disabled]="
                busy() || !newUsername.trim() || !newDisplayName.trim() || newPassword.length < 4
              "
            >
              <mat-icon>person_add</mat-icon>
              <span>Buat User</span>
            </button>
          </div>
        </form>
      </section>

      <section class="table-card">
        <div class="table-card-head">
          <div>
            <h2 class="section-title">Daftar Akun Pengguna ({{ users().length }})</h2>
            <p class="section-desc">Password disimpan dalam bentuk hash terenkripsi (SHA-256 + salt).</p>
          </div>
        </div>

        <div class="table-scroll">
          <table class="v2-table">
            <thead>
              <tr>
                <th>ID Pengguna</th>
                <th>Nama Lengkap</th>
                <th>Peran</th>
                <th>Status</th>
                <th>Dibuat</th>
                <th class="col-actions">Aksi</th>
              </tr>
            </thead>
            <tbody>
              @for (user of users(); track user.id ?? user.username) {
                <tr>
                  <td>
                    <span class="mono-id">{{ user.username }}</span>
                  </td>
                  <td>
                    <strong>{{ user.displayName }}</strong>
                  </td>
                  <td>
                    <span
                      class="status-badge"
                      [class.neutral]="user.role === 'USER'"
                    >
                      {{ user.role === 'ADMIN' ? 'SUPER USER' : 'USER BIASA' }}
                    </span>
                  </td>
                  <td>
                    <span
                      class="status-badge"
                      [class.active-badge]="user.active"
                      [class.inactive-badge]="!user.active"
                    >
                      {{ user.active ? 'AKTIF' : 'NONAKTIF' }}
                    </span>
                  </td>
                  <td class="muted-cell">{{ user.createdAt | date: 'dd MMM yyyy' }}</td>
                  <td class="col-actions">
                    <div class="row-actions">
                      <button
                        type="button"
                        class="icon-btn"
                        matTooltip="Reset password"
                        [disabled]="busy()"
                        (click)="resetPassword(user)"
                      >
                        <mat-icon>key</mat-icon>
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
      }
      .panel-card {
        padding: 24px;
      }
      .panel-header .section-title,
      .table-card-head .section-title {
        margin: 0;
      }
      .section-desc {
        margin: 3px 0 0;
        font-size: 0.78rem;
        color: var(--ink-muted);
      }
      .create-grid {
        margin-top: 18px;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
        gap: 14px;
        align-items: start;
      }
      .submit-wrap {
        padding-top: 20px;
      }
      .btn-primary {
        height: 40px;
        padding: 0 18px;
        border: none;
        border-radius: 6px;
        background: var(--accent);
        color: #ffffff;
        font-size: 0.85rem;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        white-space: nowrap;
        cursor: pointer;
      }
      .btn-primary mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .btn-primary:hover:not(:disabled) {
        background: var(--accent-hover);
      }
      .btn-primary:disabled {
        background: #e2e8f0;
        color: #94a3b8;
        cursor: not-allowed;
      }
      .toggle-eye {
        border: none;
        background: transparent;
        color: var(--ink-muted);
        display: inline-flex;
        align-items: center;
        padding: 4px;
        cursor: pointer;
      }
      .toggle-eye mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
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
        background: var(--error-bg);
        color: var(--error-text);
        border: 1px solid var(--error-border);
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
      @media (max-width: 900px) {
        .create-grid {
          grid-template-columns: 1fr;
        }
        .submit-wrap {
          padding-top: 0;
        }
        .btn-primary {
          width: 100%;
          justify-content: center;
        }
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
  showPassword = signal(false);

  newUsername = '';
  newDisplayName = '';
  newPassword = '';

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

  async createUser(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const created = await this.auth.createUser({
        username: this.newUsername,
        displayName: this.newDisplayName,
        password: this.newPassword,
      });
      this.newUsername = '';
      this.newDisplayName = '';
      this.newPassword = '';
      await this.refresh();
      this.snack.open(`User "${created.username}" berhasil dibuat.`, 'OK', { duration: 3500 });
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal membuat user.'), 'OK', { duration: 5000 });
    } finally {
      this.busy.set(false);
    }
  }

  async resetPassword(user: AppUser): Promise<void> {
    if (!user.id || this.busy()) return;
    const result = await firstValueFrom(
      this.dialog
        .open<ReasonDialogComponent, unknown, ReasonDialogResult>(ReasonDialogComponent, {
          width: '440px',
          data: {
            title: `Reset Password: ${user.username}`,
            message: `Masukkan password baru (minimal 4 karakter) untuk akun ${user.displayName}.`,
            reasonLabel: 'Password Baru',
            reasonPlaceholder: 'Minimal 4 karakter',
            confirmLabel: 'Simpan Password',
            icon: 'key',
          },
        })
        .afterClosed(),
    );
    if (!result?.confirmed) return;
    const nextPassword = result.reason ?? '';
    if (nextPassword.length < 4) {
      this.snack.open('Password baru minimal 4 karakter.', 'OK', { duration: 4000 });
      return;
    }

    this.busy.set(true);
    try {
      await this.auth.updateUser(user.id, { newPassword: nextPassword });
      this.snack.open(`Password untuk "${user.username}" berhasil diperbarui.`, 'OK', {
        duration: 3500,
      });
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal mereset password.'), 'OK', { duration: 5000 });
    } finally {
      this.busy.set(false);
    }
  }

  async toggleActive(user: AppUser): Promise<void> {
    if (!user.id || this.busy()) return;
    this.busy.set(true);
    try {
      await this.auth.updateUser(user.id, { active: !user.active });
      await this.refresh();
      this.snack.open(
        `Akun "${user.username}" berhasil ${!user.active ? 'diaktifkan' : 'dinonaktifkan'}.`,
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
    if (!user.id || this.busy()) return;
    const confirmed = await firstValueFrom(
      this.dialog
        .open(ConfirmDialogComponent, {
          width: '420px',
          data: {
            title: `Hapus User "${user.username}"`,
            message: `Akun ${user.displayName} (${user.username}) akan dihapus permanen dan tidak bisa login lagi.`,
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
      await this.auth.deleteUser(user.id);
      await this.refresh();
      this.snack.open(`User "${user.username}" berhasil dihapus.`, 'OK', { duration: 3000 });
    } catch (err: unknown) {
      this.snack.open(errorMessage(err, 'Gagal menghapus user.'), 'OK', { duration: 4000 });
    } finally {
      this.busy.set(false);
    }
  }
}
