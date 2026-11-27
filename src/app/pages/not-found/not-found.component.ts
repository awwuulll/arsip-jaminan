import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, MatButtonModule],
  template: `
    <div class="wrapper">
      <p class="code">404</p>
      <h2>Halaman tidak ditemukan</h2>
      <p class="muted">
        Alamat <code>{{ url }}</code> tidak dikenal. Mungkin tautannya salah ketik atau sudah
        berubah.
      </p>
      <a mat-raised-button color="primary" routerLink="/dashboard"> Kembali ke Dashboard </a>
    </div>
  `,
  styles: [
    `
      .wrapper {
        max-width: 560px;
        margin: 48px auto;
        text-align: center;
      }
      .code {
        margin: 0;
        font-size: 72px;
        font-weight: 700;
        line-height: 1;
        color: var(--mat-sys-outline-variant);
      }
      h2 {
        margin: 8px 0 12px;
      }
      .muted {
        color: var(--mat-sys-on-surface-variant);
        line-height: 1.6;
        margin-bottom: 24px;
      }
      code {
        background: var(--mat-sys-surface-container-highest);
        border-radius: 4px;
        padding: 2px 6px;
        word-break: break-all;
      }
    `,
  ],
})
export class NotFoundComponent {
  private router = inject(Router);
  url = this.router.url;
}
