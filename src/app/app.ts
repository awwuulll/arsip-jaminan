import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { MatIconButton } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { AuthService } from './services/auth.service';
import { EditRequestService } from './services/edit-request.service';

interface NavItem {
  link: string;
  icon: string;
  label: string;
  showBadge?: boolean;
}

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    MatIconButton,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatToolbarModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent {
  private router = inject(Router);
  private breakpointObserver = inject(BreakpointObserver);
  private destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService);
  readonly editReqSvc = inject(EditRequestService);

  currentUrl = signal(this.router.url);
  isMobile = signal(false);
  sidenavOpened = signal(true);

  isLoginRoute = computed(() => {
    const path = this.currentUrl().split('?')[0].split('#')[0];
    return path === '/login';
  });

  readonly navItems: NavItem[] = [
    { link: '/dashboard', icon: 'dashboard', label: 'Dashboard' },
    { link: '/cif', icon: 'groups', label: 'Nasabah (CIF)' },
    { link: '/loans', icon: 'description', label: 'Daftar Pinjaman' },
    { link: '/loans/new', icon: 'add_box', label: 'Input Berkas' },
    { link: '/peminjaman', icon: 'assignment_return', label: 'Peminjaman' },
    { link: '/slots', icon: 'inventory_2', label: 'Lokasi Laci' },
    { link: '/riwayat', icon: 'history', label: 'Riwayat Aktivitas' },
    { link: '/backup', icon: 'backup', label: 'Backup & Restore' },
  ];

  readonly adminNavItems: NavItem[] = [
    { link: '/approvals', icon: 'fact_check', label: 'Persetujuan', showBadge: true },
    { link: '/users', icon: 'manage_accounts', label: 'Kelola User' },
  ];

  constructor() {
    this.breakpointObserver
      .observe('(max-width: 959.98px)')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => {
        this.isMobile.set(state.matches);
        this.sidenavOpened.set(!state.matches);
      });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
        if (this.isMobile()) {
          this.sidenavOpened.set(false);
        }
        if (this.auth.isAdmin()) {
          void this.editReqSvc.refreshPendingCount().catch(() => 0);
        }
      });

    this.destroyRef.onDestroy(() => {
      this.auth.destroy();
    });

    void this.bootstrapAuth();
  }

  private async bootstrapAuth(): Promise<void> {
    try {
      await this.auth.init();
      if (this.auth.isAdmin()) {
        await this.editReqSvc.refreshPendingCount();
      }
    } catch {
      // Abaikan kegagalan inisialisasi di lingkungan pengujian terbatas
    }
  }

  toggleSidenav(): void {
    this.sidenavOpened.update((open) => !open);
  }

  onNavClick(): void {
    if (this.isMobile()) {
      this.sidenavOpened.set(false);
    }
  }

  isNavActive(item: NavItem): boolean {
    const path = this.currentUrl().split('?')[0].split('#')[0];
    if (item.link === '/loans') {
      return path === '/loans' || (path.startsWith('/loans/') && path !== '/loans/new');
    }
    return path === item.link || path.startsWith(`${item.link}/`);
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    this.editReqSvc.pendingCount.set(0);
    await this.router.navigate(['/login']);
  }
}
