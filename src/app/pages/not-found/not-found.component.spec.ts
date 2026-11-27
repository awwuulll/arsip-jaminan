import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { NotFoundComponent } from './not-found.component';

describe('NotFoundComponent', () => {
  it('menampilkan halaman 404 untuk URL yang tidak dikenal', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });

    const harness = await RouterTestingHarness.create('/tidak-ada');
    const text = harness.routeNativeElement?.textContent ?? '';

    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(NotFoundComponent);
    expect(text).toContain('Halaman tidak ditemukan');
    expect(text).toContain('/tidak-ada');
  });

  it('menempatkan rute ** di urutan terakhir', () => {
    expect(routes[routes.length - 1].path).toBe('**');
  });
});
