import { registerLocaleData } from '@angular/common';
import localeId from '@angular/common/locales/id';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { Jaminan, Loan, Slot } from '../../models';
import { AuditService } from '../../services/audit.service';
import { AuthService } from '../../services/auth.service';
import { EditRequestService } from '../../services/edit-request.service';
import { LoanService } from '../../services/loan.service';
import { LoanDetailComponent } from './loan-detail.component';

registerLocaleData(localeId, 'id-ID');

const LOAN: Loan = {
  id: 7,
  cif: 'C1',
  numberLoan: 'L-2026-001',
  namaKreditur: 'Budi Santoso',
  tanggalPerjanjianKredit: '2026-01-01T00:00:00.000Z',
  nomorPerjanjianKredit: 'P-2026-001',
  plafon: 15_000_000,
  status: 'AKTIF',
  slotKode: 'A-1',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const JAMINAN: Jaminan[] = [
  {
    id: 1,
    loanId: 7,
    jenis: 'SK 100',
    nama: 'SK Budi',
    nomor: 'S-1',
    tanggalSk: '2026-02-02T00:00:00.000Z',
    jenisBerkas: 'ASLI',
  },
];

const SLOT: Slot = { kode: 'A-1', laci: 'A', rak: 1, status: 'TERISI', loanId: 7, cif: 'C1' };

async function create(getDetail: ReturnType<typeof vi.fn>, id = '7') {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [LoanDetailComponent],
    providers: [
      provideNoopAnimations(),
      provideRouter([]),
      { provide: LOCALE_ID, useValue: 'id-ID' },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id })) } },
      { provide: LoanService, useValue: { getDetail } },
      {
        provide: AuditService,
        useValue: {
          getByLoan: vi.fn(async () => [
            {
              id: 1,
              action: 'INPUT',
              loanId: 7,
              numberLoan: 'L-2026-001',
              cif: 'C1',
              summary: 'Input berkas baru di slot A-1',
              createdAt: new Date('2026-01-01T00:00:00.000Z'),
            },
          ]),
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
        },
      },
      {
        provide: EditRequestService,
        useValue: {
          getLatestForLoanAndUser: vi.fn(async () => null),
        },
      },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(LoanDetailComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('LoanDetailComponent', () => {
  it('menampilkan data pinjaman, slot, dan daftar jaminan', async () => {
    const getDetail = vi.fn(async () => ({
      loan: LOAN,
      jaminan: JAMINAN,
      slot: SLOT,
      cif: { cif: 'C1', nama: 'Siti Aminah', createdAt: new Date('2026-01-01T00:00:00.000Z') },
    }));
    const fixture = await create(getDetail);
    const host = fixture.nativeElement as HTMLElement;
    const text = host.textContent ?? '';

    expect(getDetail).toHaveBeenCalledWith(7);
    expect(text).toContain('L-2026-001');
    expect(text).toContain('Siti Aminah');
    expect(text).toContain('Budi Santoso');
    expect(text).toContain('P-2026-001');
    expect(text).toContain('Rp15.000.000');
    expect(text).toContain('A-1');
    expect(text).toContain('SK 100');
    expect(text).toContain('S-1');
    expect(text).toContain('ASLI');
    expect(host.querySelector('table')).not.toBeNull();
  });

  it('menampilkan keterangan slot sudah dilepas untuk pinjaman LUNAS', async () => {
    const getDetail = vi.fn(async () => ({
      loan: { ...LOAN, status: 'LUNAS' as const, tanggalLunas: '2026-03-01T00:00:00.000Z' },
      jaminan: JAMINAN,
      // Simulasikan slot A-1 kini sudah ditempati pinjaman lain
      slot: { ...SLOT, loanId: 99, status: 'TERISI' as const },
      cif: { cif: 'C1', nama: 'Siti Aminah', createdAt: new Date('2026-01-01T00:00:00.000Z') },
    }));
    const fixture = await create(getDetail);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('slot A-1 telah dilepas');
    expect(text).not.toContain('Status Slot');
  });

  it('menampilkan pesan bila pinjaman tidak ditemukan', async () => {
    const getDetail = vi.fn(async () => {
      throw new Error('Loan tidak ditemukan');
    });
    const fixture = await create(getDetail);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Loan tidak ditemukan');
    expect(host.querySelector('table')).toBeNull();
  });

  it('menolak id yang bukan angka tanpa memanggil service', async () => {
    const getDetail = vi.fn();
    const fixture = await create(getDetail, 'abc');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('tidak valid');
    expect(getDetail).not.toHaveBeenCalled();
  });
});
