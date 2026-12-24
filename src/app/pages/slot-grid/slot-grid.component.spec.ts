import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CifService } from '../../services/cif.service';
import { LoanService } from '../../services/loan.service';
import { SlotService } from '../../services/slot.service';
import { SlotGridComponent } from './slot-grid.component';

describe('SlotGridComponent', () => {
  it('menampilkan okupansi laci, menyaring slot kosong vs terisi, dan mencari berdasarkan nama/CIF', async () => {
    await TestBed.configureTestingModule({
      imports: [SlotGridComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
        {
          provide: SlotService,
          useValue: {
            getAll: vi.fn(async () => [
              { kode: 'A-1', laci: 'A', rak: 1, status: 'TERISI', loanId: 10, cif: 'C1' },
              { kode: 'A-2', laci: 'A', rak: 2, status: 'KOSONG' },
            ]),
            seed: vi.fn(async () => 0),
          },
        },
        {
          provide: LoanService,
          useValue: {
            getAll: vi.fn(async () => [
              {
                id: 10,
                cif: 'C1',
                numberLoan: 'L-10',
                namaKreditur: 'Bank A',
                tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
                nomorPerjanjianKredit: 'PK-10',
                plafon: 1_000_000,
                status: 'AKTIF',
                slotKode: 'A-1',
                createdAt: new Date(),
              },
            ]),
          },
        },
        {
          provide: CifService,
          useValue: {
            getAll: vi.fn(async () => [
              { cif: 'C1', nama: 'Siti Aminah', createdAt: new Date() },
            ]),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SlotGridComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('1 dari 2 rak terisi');
    expect(host.textContent).toContain('50% terpakai');
    expect(host.textContent).toContain('Siti Aminah');

    fixture.componentInstance.onFilterChange('KOSONG');
    fixture.detectChanges();
    expect(host.querySelectorAll('.rak').length).toBe(1);
    expect(host.querySelector('.rak')?.textContent).toContain('A-2');

    // Reset filter dan uji pencarian by nama nasabah
    fixture.componentInstance.onFilterChange('SEMUA');
    fixture.componentInstance.searchQuery.set('siti');
    fixture.detectChanges();
    expect(fixture.componentInstance.searchMatches().total).toBe(1);
    expect(host.textContent).toContain('Hasil Pencarian');
    expect(host.textContent).toContain('C1');
  });
});
