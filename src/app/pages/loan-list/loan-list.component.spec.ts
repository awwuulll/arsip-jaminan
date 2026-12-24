import { registerLocaleData } from '@angular/common';
import localeId from '@angular/common/locales/id';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CifService } from '../../services/cif.service';
import { LoanService } from '../../services/loan.service';
import { LoanListComponent } from './loan-list.component';

registerLocaleData(localeId, 'id-ID');

const LOANS = [
  {
    id: 1,
    cif: 'C1',
    numberLoan: 'L-001',
    namaKreditur: 'Bank A',
    tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
    nomorPerjanjianKredit: 'PK-1',
    plafon: 10_000_000,
    status: 'AKTIF' as const,
    slotKode: 'A-1',
    createdAt: new Date('2026-01-02T00:00:00.000Z'),
  },
  {
    id: 2,
    cif: 'C2',
    numberLoan: 'L-002',
    namaKreditur: 'Bank B',
    tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
    nomorPerjanjianKredit: 'PK-2',
    plafon: 5_000_000,
    status: 'LUNAS' as const,
    slotKode: 'A-2',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  },
];

describe('LoanListComponent', () => {
  async function create(markLunas = vi.fn(async () => undefined)) {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [LoanListComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'id-ID' },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
        {
          provide: LoanService,
          useValue: {
            getAll: vi.fn(async () => LOANS),
            getAllJaminan: vi.fn(async () => [
              {
                id: 10,
                loanId: 1,
                jenis: 'SK 100',
                nama: 'SK Budi',
                nomor: 'SK-XYZ-99',
                tanggalSk: '2026-01-01T00:00:00.000Z',
                jenisBerkas: 'ASLI',
              },
            ]),
            markLunas,
          },
        },
        {
          provide: CifService,
          useValue: {
            getAll: vi.fn(async () => [
              { cif: 'C1', nama: 'Budi Santoso', createdAt: new Date() },
              { cif: 'C2', nama: 'Siti Aminah', createdAt: new Date() },
            ]),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(LoanListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, markLunas };
  }

  it('menampilkan pinjaman beserta nama nasabah dan menyaring berdasarkan pencarian, SK, jenis, serta status', async () => {
    const { fixture } = await create();
    const comp = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Budi Santoso');
    expect(host.textContent).toContain('Siti Aminah');

    comp.onStatusChange('AKTIF');
    fixture.detectChanges();
    expect(comp.filteredCount()).toBe(1);

    comp.onStatusChange('SEMUA');
    comp.onSearchChange('siti');
    fixture.detectChanges();
    expect(comp.filteredCount()).toBe(1);
    expect(host.textContent).toContain('L-002');

    comp.onSearchChange('SK-XYZ-99');
    fixture.detectChanges();
    expect(comp.filteredCount()).toBe(1);
    expect(host.textContent).toContain('L-001');

    comp.onSearchChange('');
    comp.onJenisChange('SK 100');
    fixture.detectChanges();
    expect(comp.filteredCount()).toBe(1);
    expect(host.textContent).toContain('L-001');
  });

  it('memanggil markLunas beserta alasan setelah dialog konfirmasi disetujui', async () => {
    const { fixture, markLunas } = await create();
    const comp = fixture.componentInstance;
    const dialog = fixture.debugElement.injector.get(MatDialog);
    vi.spyOn(dialog, 'open').mockReturnValue({
      afterClosed: () => of({ confirmed: true, reason: 'Pelunasan penuh' }),
    } as ReturnType<MatDialog['open']>);

    await comp.lunas(comp.loans()[0]);
    expect(markLunas).toHaveBeenCalledWith(1, 'Pelunasan penuh');
  });
});
