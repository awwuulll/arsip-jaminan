import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { AppComponent } from './app';
import { AuthService, SessionUser } from './services/auth.service';
import { EditRequestService } from './services/edit-request.service';

@Component({ template: '' })
class DummyComponent {}

describe('AppComponent', () => {
  async function setup(user: SessionUser | null) {
    const currentUser = signal<SessionUser | null>(user);
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([
          { path: 'login', component: DummyComponent },
          { path: 'dashboard', component: DummyComponent },
          { path: 'loans', component: DummyComponent },
          { path: 'loans/new', component: DummyComponent },
          { path: 'loans/:id', component: DummyComponent },
          { path: 'slots', component: DummyComponent },
          { path: 'riwayat', component: DummyComponent },
          { path: 'backup', component: DummyComponent },
          { path: 'approvals', component: DummyComponent },
          { path: 'users', component: DummyComponent },
        ]),
        provideNoopAnimations(),
        {
          provide: AuthService,
          useValue: {
            currentUser,
            isLoggedIn: () => currentUser() !== null,
            isAdmin: () => currentUser()?.role === 'ADMIN',
            init: vi.fn(async () => undefined),
            logout: vi.fn(() => currentUser.set(null)),
          },
        },
        {
          provide: EditRequestService,
          useValue: {
            pendingCount: signal(2),
            refreshPendingCount: vi.fn(async () => 2),
          },
        },
      ],
    }).compileComponents();
  }

  it('should create the app', async () => {
    await setup({ userId: 1, username: 'admin', displayName: 'Super User', role: 'ADMIN' });
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('menampilkan 8 menu (termasuk menu admin) untuk Super User', async () => {
    await setup({ userId: 1, username: 'admin', displayName: 'Super User', role: 'ADMIN' });
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('mat-toolbar')?.textContent).toContain('Arsip Jaminan');
    expect(el.querySelectorAll('mat-nav-list a').length).toBe(8);
    expect(el.textContent).toContain('Kelola User');
    expect(el.textContent).toContain('Persetujuan Edit');
  });

  it('menyembunyikan menu Kelola User & Persetujuan Edit untuk user biasa', async () => {
    await setup({ userId: 2, username: 'staff1', displayName: 'Staff Satu', role: 'USER' });
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('mat-nav-list a').length).toBe(6);
    expect(el.textContent).not.toContain('Kelola User');
    expect(el.textContent).not.toContain('Persetujuan Edit');
  });

  it('menyorot Daftar Pinjaman saat membuka detail pinjaman, dan Input Berkas saat di /loans/new', async () => {
    await setup({ userId: 1, username: 'admin', displayName: 'Super User', role: 'ADMIN' });
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    await router.navigateByUrl('/loans/7');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const activeAfterDetail = Array.from(el.querySelectorAll('mat-nav-list a.active')).map((a) =>
      a.textContent?.trim(),
    );
    expect(activeAfterDetail).toHaveLength(1);
    expect(activeAfterDetail[0]).toContain('Daftar Pinjaman');

    await router.navigateByUrl('/loans/new');
    fixture.detectChanges();
    const activeAfterNew = Array.from(el.querySelectorAll('mat-nav-list a.active')).map((a) =>
      a.textContent?.trim(),
    );
    expect(activeAfterNew).toHaveLength(1);
    expect(activeAfterNew[0]).toContain('Input Berkas');
  });
});
