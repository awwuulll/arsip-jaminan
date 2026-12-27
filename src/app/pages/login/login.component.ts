import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../services/auth.service';
import { EditRequestService } from '../../services/edit-request.service';
import { errorMessage } from '../../utils/error-message';

@Component({
  selector: 'app-login',
  imports: [MatIconModule],
  template: `
    <div class="login-page">
      <div class="login-card">
        <div class="login-brand">
          <div class="brand-logo" aria-hidden="true">
            <mat-icon>folder_shared</mat-icon>
          </div>
          <div>
            <h1>Arsip Jaminan</h1>
            <p>Sistem Penyimpanan Berkas Kredit</p>
          </div>
        </div>

        <div class="login-intro">
          <h2>Masuk ke Akun</h2>
          <p>Gunakan akun Google resmi Anda untuk mengakses database cloud Arsip Jaminan.</p>
        </div>

        @if (error()) {
          <div class="alert-error" role="alert">
            <mat-icon>error_outline</mat-icon>
            <span>{{ error() }}</span>
          </div>
        }

        @if (auth.pendingApprovalUser(); as pending) {
          <div class="pending-box" role="status">
            <mat-icon>hourglass_top</mat-icon>
            <div>
              <strong>Menunggu Aktivasi Admin</strong>
              <p>
                Akun <code>{{ pending.email }}</code> ({{ pending.displayName }}) sudah terdaftar.
                Silakan hubungi Super User (Admin) untuk mengaktifkan akses Anda di menu
                <em>Kelola User</em>.
              </p>
              <button type="button" class="btn-link" (click)="logoutPending()">
                Keluar / ganti akun Google
              </button>
            </div>
          </div>
        }

        <button
          type="button"
          class="btn-login"
          [disabled]="submitting()"
          (click)="loginWithGoogle()"
        >
          <mat-icon>login</mat-icon>
          <span>{{ submitting() ? 'Menghubungkan…' : 'Masuk dengan Google' }}</span>
        </button>

        <div class="default-hint">
          <mat-icon>cloud_done</mat-icon>
          <span>
            Seluruh data pinjaman, jaminan, slot penyimpanan, dan riwayat aktivitas tersimpan
            secara terpusat di <strong>Cloud Firestore</strong>.
          </span>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .login-page {
        min-height: 100dvh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: var(--bg);
      }
      .login-card {
        width: 100%;
        max-width: 420px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 32px;
        box-shadow: 0 4px 16px rgba(15, 23, 42, 0.04);
        display: flex;
        flex-direction: column;
        gap: 22px;
      }
      .login-brand {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .brand-logo {
        width: 42px;
        height: 42px;
        border-radius: 8px;
        background: var(--accent);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .brand-logo mat-icon {
        font-size: 22px;
        width: 22px;
        height: 22px;
      }
      .login-brand h1 {
        margin: 0;
        font-size: 1.05rem;
        font-weight: 700;
        color: var(--ink);
        letter-spacing: -0.01em;
      }
      .login-brand p {
        margin: 2px 0 0;
        font-size: 0.76rem;
        color: var(--ink-muted);
      }
      .login-intro h2 {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--ink);
      }
      .login-intro p {
        margin: 4px 0 0;
        font-size: 0.84rem;
        color: var(--ink-muted);
        line-height: 1.45;
      }
      .alert-error {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 6px;
        background: var(--error-bg);
        border: 1px solid var(--error-border);
        color: var(--error-text);
        font-size: 0.8rem;
        font-weight: 500;
      }
      .alert-error mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        flex-shrink: 0;
      }
      .pending-box {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border-radius: 8px;
        background: #fffbeb;
        border: 1px solid #fde68a;
        color: #92400e;
        font-size: 0.8rem;
        line-height: 1.45;
      }
      .pending-box mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
        flex-shrink: 0;
        margin-top: 2px;
      }
      .pending-box strong {
        display: block;
        margin-bottom: 4px;
        font-weight: 700;
      }
      .pending-box p {
        margin: 0;
      }
      .pending-box code {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.74rem;
        background: #fef3c7;
        padding: 1px 4px;
        border-radius: 4px;
      }
      .btn-link {
        margin-top: 8px;
        border: none;
        background: transparent;
        color: #b45309;
        font-weight: 600;
        font-size: 0.78rem;
        padding: 0;
        text-decoration: underline;
        cursor: pointer;
      }
      .btn-login {
        height: 44px;
        border: none;
        border-radius: 6px;
        background: var(--accent);
        color: #ffffff;
        font-size: 0.9rem;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        cursor: pointer;
      }
      .btn-login mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .btn-login:hover:not(:disabled) {
        background: var(--accent-hover);
      }
      .btn-login:disabled {
        background: #e2e8f0;
        color: #94a3b8;
        cursor: not-allowed;
      }
      .default-hint {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        padding: 10px 12px;
        border-radius: 6px;
        background: #f8fafc;
        border: 1px solid var(--border);
        color: var(--ink-muted);
        font-size: 0.74rem;
        line-height: 1.45;
      }
      .default-hint mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        margin-top: 1px;
        flex-shrink: 0;
        color: var(--accent);
      }
    `,
  ],
})
export class LoginComponent implements OnInit {
  readonly auth = inject(AuthService);
  private editReqSvc = inject(EditRequestService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  submitting = signal(false);
  error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.auth.init();
    if (this.auth.isLoggedIn()) {
      await this.redirectAfterLogin();
    }
  }

  async loginWithGoogle(): Promise<void> {
    if (this.submitting()) return;
    this.error.set(null);
    this.submitting.set(true);
    try {
      await this.auth.loginWithGoogle();
      if (this.auth.isAdmin()) {
        await this.editReqSvc.refreshPendingCount().catch(() => 0);
      }
      await this.redirectAfterLogin();
    } catch (err: unknown) {
      this.error.set(errorMessage(err, 'Gagal masuk dengan Google. Silakan coba lagi.'));
    } finally {
      this.submitting.set(false);
    }
  }

  async logoutPending(): Promise<void> {
    await this.auth.logout();
    this.error.set(null);
  }

  private async redirectAfterLogin(): Promise<void> {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('/login')) {
      await this.router.navigateByUrl(returnUrl);
    } else {
      await this.router.navigate(['/dashboard']);
    }
  }
}
