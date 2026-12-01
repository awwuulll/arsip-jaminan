import { registerLocaleData } from '@angular/common';
import localeId from '@angular/common/locales/id';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { BackupService } from '../../services/backup.service';
import { DashboardService } from '../../services/dashboard.service';
import { DashboardComponent } from './dashboard.component';

registerLocaleData(localeId, 'id-ID');

describe('DashboardComponent', () => {
  it('menampilkan statistik portofolio, pinjaman terbaru, dan pengingat backup', async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'id-ID' },
        {
          provide: DashboardService,
          useValue: {
            getStats: vi.fn(async () => ({
              cif: 3,
              aktif: 2,
              lunas: 1,
              terpakai: 2,
              kosong: 6,
              totalPlafonAktif: 25_000_000,
              recentLoans: [
                {
                  id: 1,
                  cif: 'C1',
                  namaCustomer: 'Budi Santoso',
                  numberLoan: 'L-2026-001',
                  namaKreditur: 'Bank A',
                  tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
                  nomorPerjanjianKredit: 'PK-1',
                  plafon: 10_000_000,
                  status: 'AKTIF' as const,
                  slotKode: 'A-1',
                  createdAt: new Date('2026-01-01T00:00:00.000Z'),
                },
              ],
            })),
          },
        },
        {
          provide: BackupService,
          useValue: {
            lastBackupAt: vi.fn(() => null),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Rp25.000.000');
    expect(text).toContain('2 / 8 slot (25%)');
    expect(text).toContain('L-2026-001');
    expect(text).toContain('Budi Santoso');
    expect(text).toContain('belum pernah mengunduh backup');
  });
});
