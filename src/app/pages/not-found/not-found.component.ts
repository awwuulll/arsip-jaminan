import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <div class="page-shell">
      <div class="m3-card-elevated empty-state not-found-card">
        <span class="empty-icon">
          <mat-icon>search_off</mat-icon>
        </span>
        <p class="code">404</p>
        <h2>Halaman tidak ditemukan</h2>
        <p class="muted">
          Alamat <code>{{ url }}</code> tidak dikenal. Mungkin tautannya salah ketik atau sudah
          berubah.
        </p>
        <a matButton="filled" routerLink="/dashboard">
          <mat-icon>dashboard</mat-icon>
          Kembali ke Dashboard
        </a>
      </div>
    </div>
  `,
  styles: [
    `
      .not-found-card {
        max-width: 560px;
        margin: 40px auto;
        padding: 40px 24px;
      }
      .code {
        margin: 0;
        font: var(--mat-sys-display-medium);
        font-weight: 700;
        color: var(--mat-sys-outline);
      }
      h2 {
        margin: 4px 0 8px;
        font: var(--mat-sys-headline-small);
        color: var(--mat-sys-on-surface);
      }
      .muted {
        color: var(--mat-sys-on-surface-variant);
        line-height: 1.6;
        margin-bottom: 12px;
      }
      code {
        background: var(--mat-sys-surface-container-highest);
        border-radius: 6px;
        padding: 2px 8px;
        word-break: break-all;
      }
    `,
  ],
})
export class NotFoundComponent {
  private router = inject(Router);
  url = this.router.url;
}
