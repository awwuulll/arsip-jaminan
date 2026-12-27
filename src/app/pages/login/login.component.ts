import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '../../services/auth.service';
import { EditRequestService } from '../../services/edit-request.service';
import { errorMessage } from '../../utils/error-message';

@Component({
  selector: 'app-login',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatIconModule],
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
          <p>Gunakan ID pengguna dan password yang diberikan oleh Admin.</p>
        </div>

        @if (error()) {
          <div class="alert-error" role="alert">
            <mat-icon>error_outline</mat-icon>
            <span>{{ error() }}</span>
          </div>
        }

        <form (ngSubmit)="submit()" class="login-form">
          <div class="v2-field">
            <label class="v2-label" for="login-username">
              ID Pengguna <span class="star">*</span>
            </label>
            <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
              <input
                id="login-username"
                name="username"
                matInput
                [(ngModel)]="username"
                placeholder="Contoh: admin atau staff01"
                autocomplete="username"
                required
              />
            </mat-form-field>
          </div>

          <div class="v2-field">
            <label class="v2-label" for="login-password">
              Password <span class="star">*</span>
            </label>
            <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
              <input
                id="login-password"
                name="password"
                matInput
                [type]="showPassword() ? 'text' : 'password'"
                [(ngModel)]="password"
                placeholder="Masukkan password"
                autocomplete="current-password"
                required
              />
              <button
                type="button"
                matSuffix
                class="toggle-eye"
                (click)="showPassword.set(!showPassword())"
                [attr.aria-label]="showPassword() ? 'Sembunyikan password' : 'Tampilkan password'"
              >
                <mat-icon>{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
              </button>
            </mat-form-field>
          </div>

          <button type="submit" class="btn-login" [disabled]="submitting() || !username.trim() || !password">
            <mat-icon>login</mat-icon>
            <span>{{ submitting() ? 'Memverifikasi…' : 'Masuk' }}</span>
          </button>
        </form>

        @if (showDefaultHint()) {
          <div class="default-hint">
            <mat-icon>info_outline</mat-icon>
            <span>
              Akun awal Admin: <code>admin</code> / <code>admin123</code> (disarankan segera
              mengganti password di menu Kelola User).
            </span>
          </div>
        }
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
      .login-form {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .toggle-eye {
        border: none;
        background: transparent;
        color: var(--ink-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 4px;
        cursor: pointer;
      }
      .toggle-eye mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .btn-login {
        height: 42px;
        margin-top: 4px;
        border: none;
        border-radius: 6px;
        background: var(--accent);
        color: #ffffff;
        font-size: 0.88rem;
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
      .default-hint code {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.72rem;
        background: #e2e8f0;
        color: var(--ink);
        padding: 1px 5px;
        border-radius: 4px;
      }
    `,
  ],
})
export class LoginComponent implements OnInit {
  private auth = inject(AuthService);
  private editReqSvc = inject(EditRequestService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  username = '';
  password = '';
  showPassword = signal(false);
  submitting = signal(false);
  error = signal<string | null>(null);
  showDefaultHint = signal(false);

  async ngOnInit(): Promise<void> {
    await this.auth.init();
    this.showDefaultHint.set(await this.auth.hasOnlyDefaultAdmin());
  }

  async submit(): Promise<void> {
    if (this.submitting()) return;
    this.error.set(null);
    this.submitting.set(true);
    try {
      await this.auth.login(this.username, this.password);
      await this.editReqSvc.refreshPendingCount().catch(() => 0);
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      if (returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('/login')) {
        await this.router.navigateByUrl(returnUrl);
      } else {
        await this.router.navigate(['/dashboard']);
      }
    } catch (err: unknown) {
      this.error.set(errorMessage(err, 'Gagal masuk. Periksa kembali ID dan password Anda.'));
    } finally {
      this.submitting.set(false);
    }
  }
}
