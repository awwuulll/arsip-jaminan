import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { startWith } from 'rxjs';
import { Cif, Jaminan, JenisBerkas, JenisJaminan, Slot } from '../../models';
import { CifService } from '../../services/cif.service';
import { LoanService } from '../../services/loan.service';
import { SlotService } from '../../services/slot.service';
import { errorMessage } from '../../utils/error-message';
import { notBlankValidator, toValidDate, validDateValidator } from '../../utils/validators';

interface JaminanFormValue {
  jenis: JenisJaminan;
  nama: string;
  nomor: string;
  tanggalSk: unknown;
  jenisBerkas: JenisBerkas;
}

@Component({
  selector: 'app-loan-form',
  providers: [
    provideNativeDateAdapter(),
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } },
  ],
  imports: [
    CurrencyPipe,
    ReactiveFormsModule,
    RouterLink,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatDatepickerModule,
    MatIconModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  templateUrl: './loan-form.component.html',
  styleUrl: './loan-form.component.scss',
})
export class LoanFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private loanSvc = inject(LoanService);
  private slotSvc = inject(SlotService);
  private cifSvc = inject(CifService);
  private snack = inject(MatSnackBar);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  jenisJaminanList: JenisJaminan[] = ['SK 100', 'SK 80', 'SK Aktif', 'SK Taspen'];
  jenisBerkasList: JenisBerkas[] = ['ASLI', 'COPY'];

  availableSlots = signal<Slot[]>([]);
  existingCifs = signal<Cif[]>([]);
  slotsLoading = signal(true);
  saving = signal(false);

  form = this.fb.group({
    cif: ['', [Validators.required, notBlankValidator]],
    namaCustomer: [''],
    numberLoan: ['', [Validators.required, notBlankValidator]],
    namaKreditur: ['', [Validators.required, notBlankValidator]],
    tanggalPerjanjianKredit: [new Date(), [Validators.required, validDateValidator]],
    nomorPerjanjianKredit: ['', [Validators.required, notBlankValidator]],
    plafon: [0, [Validators.required, Validators.min(1)]],
    slotKode: ['', Validators.required],
    jaminan: this.fb.array([]),
  });

  private cifInput = toSignal(
    this.form.controls.cif.valueChanges.pipe(startWith(this.form.controls.cif.value ?? '')),
    { initialValue: '' },
  );

  private plafonInput = toSignal(
    this.form.controls.plafon.valueChanges.pipe(startWith(this.form.controls.plafon.value ?? 0)),
    { initialValue: 0 },
  );

  filteredCifs = computed(() => {
    const q = (this.cifInput() ?? '').trim().toLowerCase();
    const list = this.existingCifs();
    if (!q) return list.slice(0, 8);
    return list
      .filter((c) => c.cif.toLowerCase().includes(q) || c.nama.toLowerCase().includes(q))
      .slice(0, 8);
  });

  matchedCif = computed(() => {
    const code = (this.cifInput() ?? '').trim();
    if (!code) return null;
    return this.existingCifs().find((c) => c.cif === code) ?? null;
  });

  plafonPreview = computed(() => {
    const num = Number(this.plafonInput());
    return Number.isFinite(num) && num > 0 ? num : null;
  });

  constructor() {
    this.addJaminan();
  }

  async ngOnInit() {
    try {
      const [slots, cifs] = await Promise.all([this.slotSvc.getAvailable(), this.cifSvc.getAll()]);
      const sortedSlots = [...slots].sort((a, b) => a.laci.localeCompare(b.laci) || a.rak - b.rak);
      this.availableSlots.set(sortedSlots);
      this.existingCifs.set([...cifs].sort((a, b) => a.cif.localeCompare(b.cif)));

      const preselectedSlot = this.route.snapshot.queryParamMap.get('slot');
      if (preselectedSlot && sortedSlots.some((s) => s.kode === preselectedSlot)) {
        this.form.controls.slotKode.setValue(preselectedSlot);
      }
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal memuat daftar slot.'), 'OK', { duration: 5000 });
    } finally {
      this.slotsLoading.set(false);
    }
  }

  get jaminanArray() {
    return this.form.get('jaminan') as FormArray;
  }

  onSelectCif(cifCode: string): void {
    const found = this.existingCifs().find((c) => c.cif === cifCode);
    if (found) {
      this.form.controls.namaCustomer.setValue(found.nama);
    }
  }

  addJaminan() {
    this.jaminanArray.push(
      this.fb.group({
        jenis: ['SK 100', Validators.required],
        nama: ['', [Validators.required, notBlankValidator]],
        nomor: ['', [Validators.required, notBlankValidator]],
        tanggalSk: [new Date(), [Validators.required, validDateValidator]],
        jenisBerkas: ['ASLI', Validators.required],
      }),
    );
  }

  removeJaminan(i: number) {
    if (this.jaminanArray.length > 1) this.jaminanArray.removeAt(i);
  }

  async submit() {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const v = this.form.getRawValue();
    const tglPerjanjian = toValidDate(v.tanggalPerjanjianKredit);
    if (!tglPerjanjian) {
      this.form.controls.tanggalPerjanjianKredit.setErrors({ invalidDate: true });
      this.form.markAllAsTouched();
      return;
    }

    const jaminan: Omit<Jaminan, 'id' | 'loanId'>[] = [];
    for (const control of this.jaminanArray.controls) {
      const value = control.getRawValue() as JaminanFormValue;
      const tglSk = toValidDate(value.tanggalSk);
      if (!tglSk) {
        control.get('tanggalSk')?.setErrors({ invalidDate: true });
        this.form.markAllAsTouched();
        return;
      }
      jaminan.push({
        jenis: value.jenis,
        nama: value.nama.trim(),
        nomor: value.nomor.trim(),
        tanggalSk: tglSk.toISOString(),
        jenisBerkas: value.jenisBerkas,
      });
    }

    this.saving.set(true);
    try {
      await this.loanSvc.createLoan({
        cif: v.cif!.trim(),
        namaCustomer: v.namaCustomer?.trim() || undefined,
        numberLoan: v.numberLoan!.trim(),
        namaKreditur: v.namaKreditur!.trim(),
        tanggalPerjanjianKredit: tglPerjanjian.toISOString(),
        nomorPerjanjianKredit: v.nomorPerjanjianKredit!.trim(),
        plafon: Number(v.plafon),
        slotKode: v.slotKode!,
        jaminan,
      });
      this.snack.open('Berkas berhasil disimpan', 'OK', { duration: 3000 });
      await this.router.navigate(['/loans']);
    } catch (error) {
      this.snack.open(errorMessage(error, 'Gagal menyimpan'), 'OK', { duration: 5000 });
    } finally {
      this.saving.set(false);
    }
  }
}
