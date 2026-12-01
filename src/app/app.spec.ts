import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { AppComponent } from './app';

@Component({ template: '' })
class DummyComponent {}

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([
          { path: 'dashboard', component: DummyComponent },
          { path: 'loans', component: DummyComponent },
          { path: 'loans/new', component: DummyComponent },
          { path: 'loans/:id', component: DummyComponent },
          { path: 'slots', component: DummyComponent },
          { path: 'backup', component: DummyComponent },
        ]),
        provideNoopAnimations(),
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the title and five navigation links', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('mat-toolbar')?.textContent).toContain('Arsip Jaminan');
    expect(el.querySelectorAll('mat-nav-list a').length).toBe(5);
  });

  it('menyorot Daftar Pinjaman saat membuka detail pinjaman, dan Input Berkas saat di /loans/new', async () => {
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
