import { registerLocaleData } from '@angular/common';
import localeId from '@angular/common/locales/id';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { BackupService } from '../../services/backup.service';
import { DashboardService } from '../../services/dashboard.service';
import { EditRequestService } from '../../services/edit-request.service';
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
              jaminanByJenis: [
                { jenis: 'SK 100', total: 3, asli: 2, copy: 1 },
                { jenis: 'SK 80', total: 1, asli: 1, copy: 0 },
                { jenis: 'SK Aktif', total: 0, asli: 0, copy: 0 },
                { jenis: 'SK Taspen', total: 0, asli: 0, copy: 0 },
              ],
              nearlyFullLaci: [
                {
                  laci: 'FC1-L1',
                  kabinet: 'FC1',
                  label: 'Laci 1',
                  totalSlots: 50,
                  capacity: 50,
                  occupiedCount: 45,
                  emptyCount: 5,
                  isFull: false,
                  occupancyPct: 90,
                  firstEmptyKode: 'FC1-L1-46',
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
        {
          provide: AuthService,
          useValue: {
            currentUser: () => ({
              userId: 1,
              username: 'admin',
              displayName: 'Super User',
              role: 'ADMIN',
            }),
            isAdmin: () => true,
            countRegularUsers: vi.fn(async () => 2),
          },
        },
        {
          provide: EditRequestService,
          useValue: {
            refreshPendingCount: vi.fn(async () => 1),
            getByUser: vi.fn(async () => []),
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
    expect(text).toContain('Ringkasan Jenis Jaminan');
    expect(text).toContain('SK 100');
    expect(text).toContain('Asli: 2 · Copy: 1');
    expect(text).toContain('Laci Hampir Penuh');
    expect(text).toContain('FC1-L1');
    expect(text).toContain('HAMPIR PENUH');
  });
});
