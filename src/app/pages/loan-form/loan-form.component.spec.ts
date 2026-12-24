import { registerLocaleData } from '@angular/common';
import localeId from '@angular/common/locales/id';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { CifService } from '../../services/cif.service';
import { LoanService } from '../../services/loan.service';
import { SlotService } from '../../services/slot.service';
import { LoanFormComponent } from './loan-form.component';

registerLocaleData(localeId, 'id-ID');

describe('LoanFormComponent', () => {
  async function setup(createLoan = vi.fn(async () => 1), querySlot: string | null = null) {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [LoanFormComponent],
      providers: [
        provideNoopAnimations(),
        provideNativeDateAdapter(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'id-ID' },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({}),
              queryParamMap: convertToParamMap(querySlot ? { slot: querySlot } : {}),
            },
          },
        },
        {
          provide: SlotService,
          useValue: {
            getAll: vi.fn(async () => [
              { kode: 'A-1', laci: 'A', rak: 1, status: 'KOSONG' },
              {
                kode: 'B-1',
                laci: 'B',
                rak: 1,
                status: 'TERISI',
                loanId: 99,
                cif: 'C99',
              },
            ]),
          },
        },
        {
          provide: CifService,
          useValue: {
            getAll: vi.fn(async () => [{ cif: 'C1', nama: 'Budi Santoso', createdAt: new Date() }]),
          },
        },
        { provide: LoanService, useValue: { createLoan } },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(LoanFormComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, createLoan, router };
  }

  it('memilih slot otomatis saat query param ?slot= tersedia', async () => {
    const { fixture } = await setup(undefined, 'A-1');
    expect(fixture.componentInstance.form.controls.slotKode.value).toBe('A-1');
    expect(fixture.componentInstance.selectedLaci()).toBe('A');
  });

  it('menolak pemilihan laci yang sudah penuh', async () => {
    const { fixture } = await setup();
    const comp = fixture.componentInstance;

    const fullSummary = comp.laciSummaries().find((l) => l.laci === 'B');
    expect(fullSummary?.isFull).toBe(true);

    comp.onSelectLaci('B');
    expect(comp.selectedLaci()).toBe('');
    expect(comp.form.controls.slotKode.value).toBe('');
  });

  it('menolak input yang hanya berisi spasi', async () => {
    const { fixture, createLoan } = await setup();
    const comp = fixture.componentInstance;

    comp.form.patchValue({
      cif: '   ',
      namaCustomer: '   ',
      numberLoan: '12345',
      namaKreditur: 'Bank A',
      nomorPerjanjianKredit: '67890',
      plafon: 1_000_000,
      slotKode: 'A-1',
    });
    comp.jaminanArray.at(0).patchValue({ nama: 'SK Budi', nomor: 'S-1' });

    await comp.submit();

    expect(comp.form.invalid).toBe(true);
    expect(comp.form.controls.namaCustomer.hasError('required')).toBe(true);
    expect(createLoan).not.toHaveBeenCalled();
  });

  it('menolak karakter tidak valid pada CIF, nomor pinjaman, nama kreditur, dan nomor perjanjian', async () => {
    const { fixture } = await setup();
    const comp = fixture.componentInstance;

    comp.form.patchValue({
      cif: 'C123',
      namaCustomer: 'Budi',
      numberLoan: 'L-1',
      namaKreditur: 'Bank 123',
      nomorPerjanjianKredit: 'PK-1',
      plafon: 1_000_000,
      slotKode: 'A-1',
    });
    comp.jaminanArray.at(0).patchValue({ nama: 'SK Budi', nomor: 'S-1' });
    fixture.detectChanges();

    expect(comp.form.controls.cif.hasError('numericOnly')).toBe(true);
    expect(comp.form.controls.numberLoan.hasError('numericOnly')).toBe(true);
    expect(comp.form.controls.namaKreditur.hasError('alphabeticOnly')).toBe(true);
    expect(comp.form.controls.nomorPerjanjianKredit.hasError('numericOnly')).toBe(true);

    const submitBtn: HTMLButtonElement = fixture.nativeElement.querySelector('button[type="submit"]');
    expect(submitBtn.disabled).toBe(true);
  });

  it('mengirim data yang sudah di-trim dan mencegah double-submit saat menyimpan', async () => {
    let resolveSave!: (value: number) => void;
    const createLoan = vi.fn(
      () =>
        new Promise<number>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const { fixture } = await setup(createLoan);
    const comp = fixture.componentInstance;

    comp.form.patchValue({
      cif: ' 1001 ',
      namaCustomer: ' Budi ',
      numberLoan: ' 2001 ',
      namaKreditur: ' Bank A ',
      nomorPerjanjianKredit: ' 3001 ',
      plafon: 2_500_000,
      slotKode: 'A-1',
    });
    comp.jaminanArray.at(0).patchValue({ nama: ' SK Budi ', nomor: ' S-1 ' });
    fixture.detectChanges();

    const submitBtn: HTMLButtonElement = fixture.nativeElement.querySelector('button[type="submit"]');
    expect(submitBtn.disabled).toBe(false);

    const first = comp.submit();
    const second = comp.submit();

    expect(createLoan).toHaveBeenCalledTimes(1);
    expect(createLoan).toHaveBeenCalledWith(
      expect.objectContaining({
        cif: '1001',
        namaCustomer: 'Budi',
        numberLoan: '2001',
        namaKreditur: 'Bank A',
        nomorPerjanjianKredit: '3001',
        plafon: 2_500_000,
        slotKode: 'A-1',
      }),
    );

    resolveSave(1);
    await Promise.all([first, second]);
    expect(comp.saving()).toBe(false);
  });
});
