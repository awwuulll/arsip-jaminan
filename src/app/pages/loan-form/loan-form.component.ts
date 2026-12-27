import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom, startWith } from 'rxjs';
import {
  LoanConfirmDialogComponent,
  LoanConfirmDialogData,
} from '../../components/loan-confirm-dialog/loan-confirm-dialog.component';
import {
  Cif,
  EditLoanSnapshot,
  EditRequest,
  Jaminan,
  JenisBerkas,
  JenisJaminan,
  Slot,
  StatusLoan,
} from '../../models';
import { AuthService } from '../../services/auth.service';
import { CifService } from '../../services/cif.service';
import { EditRequestService } from '../../services/edit-request.service';
import { LoanService } from '../../services/loan.service';
import {
  LaciSummary,
  SlotService,
  buildLaciSummaries,
  compareNatural,
} from '../../services/slot.service';
import { errorMessage } from '../../utils/error-message';
import {
  alphabeticOnlyValidator,
  generalNameValidator,
  notBlankValidator,
  numericOnlyValidator,
  toValidDate,
  validDateValidator,
} from '../../utils/validators';

interface CabinetOptionGroup {
  kabinet: string;
  title: string;
  laciList: LaciSummary[];
}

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
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
    },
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
    MatDialogModule,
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
  private auth = inject(AuthService);
  private editReqSvc = inject(EditRequestService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  jenisJaminanList: JenisJaminan[] = ['SK 100', 'SK 80', 'SK Aktif', 'SK Taspen'];
  jenisBerkasList: JenisBerkas[] = ['ASLI', 'COPY'];

  editLoanId = signal<number | null>(null);
  editingStatus = signal<StatusLoan>('AKTIF');
  originalSlotKode = signal<string | null>(null);
  originalLaci = signal<string | null>(null);
  originalSnapshot = signal<EditLoanSnapshot | null>(null);
  lastRejectedRequest = signal<EditRequest | null>(null);

  isEditMode = computed(() => this.editLoanId() !== null);
  isRegularUser = computed(() => !this.auth.isAdmin());

  allSlots = signal<Slot[]>([]);
  selectedLaci = signal<string>('');
  showSlotGrid = signal(true);
  existingCifs = signal<Cif[]>([]);
  slotsLoading = signal(true);
  saving = signal(false);

  form = this.fb.group({
    cif: ['', [Validators.required, notBlankValidator, numericOnlyValidator]],
    namaCustomer: ['', [Validators.required, notBlankValidator, generalNameValidator]],
    numberLoan: ['', [Validators.required, notBlankValidator, numericOnlyValidator]],
    namaKreditur: ['', [Validators.required, notBlankValidator, alphabeticOnlyValidator]],
    tanggalPerjanjianKredit: [new Date(), [Validators.required, validDateValidator]],
    nomorPerjanjianKredit: ['', [Validators.required, notBlankValidator, numericOnlyValidator]],
    plafon: [0, [Validators.required, Validators.min(1)]],
    slotKode: ['', Validators.required],
    reason: [''],
    jaminan: this.fb.array([]),
  });

  laciSummaries = computed<LaciSummary[]>(() => {
    const base = buildLaciSummaries(this.allSlots());
    const origLaci = this.originalLaci();
    const origSlot = this.originalSlotKode();
    if (!this.isEditMode() || this.editingStatus() !== 'AKTIF' || !origLaci || !origSlot) {
      return base;
    }
    return base.map((item) => {
      if (item.laci === origLaci && item.isFull) {
        return {
          ...item,
          isFull: false,
          firstEmptyKode: origSlot,
        };
      }
      return item;
    });
  });

  availableLaciCount = computed(() => this.laciSummaries().filter((l) => !l.isFull).length);

  cabinetOptions = computed<CabinetOptionGroup[]>(() => {
    const byKabinet = new Map<string, LaciSummary[]>();
    for (const summary of this.laciSummaries()) {
      const list = byKabinet.get(summary.kabinet);
      if (list) list.push(summary);
      else byKabinet.set(summary.kabinet, [summary]);
    }
    return [...byKabinet.entries()]
      .sort(([a], [b]) => {
        if (a === 'Lainnya') return 1;
        if (b === 'Lainnya') return -1;
        return compareNatural(a, b);
      })
      .map(([kabinet, laciList]) => ({
        kabinet,
        title: kabinet === 'Lainnya' ? 'Laci Tambahan' : `Filing Cabinet ${kabinet}`,
        laciList,
      }));
  });

  selectedLaciSummary = computed<LaciSummary | null>(() => {
    const laci = this.selectedLaci();
    if (!laci) return null;
    return this.laciSummaries().find((item) => item.laci === laci) ?? null;
  });

  private cifNameMap = computed(() => {
    const map = new Map<string, string>();
    for (const c of this.existingCifs()) {
      map.set(c.cif, c.nama);
    }
    return map;
  });

  selectedLaciSlots = computed<Slot[]>(() => {
    const laci = this.selectedLaci();
    if (!laci) return [];
    return this.allSlots()
      .filter((s) => s.laci === laci)
      .sort((a, b) => a.rak - b.rak);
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
      const [slots, cifs] = await Promise.all([this.slotSvc.getAll(), this.cifSvc.getAll()]);
      this.allSlots.set(slots);
      this.existingCifs.set([...cifs].sort((a, b) => a.cif.localeCompare(b.cif)));

      const idParam = this.route.snapshot.paramMap.get('id');
      if (idParam) {
        const id = Number(idParam);
        if (!Number.isFinite(id) || id <= 0) {
          this.snack.open('ID pinjaman tidak valid.', 'OK', { duration: 4000 });
          await this.router.navigate(['/loans']);
          return;
        }
        if (!this.auth.isAdmin()) {
          const pending = await this.editReqSvc.getPendingForLoan(id);
          if (pending) {
            this.snack.open(
              'Perubahan berkas ini sedang menunggu persetujuan Admin.',
              'OK',
              { duration: 4000 },
            );
            await this.router.navigate(['/loans', id]);
            return;
          }
          const user = this.auth.currentUser();
          if (user) {
            const latest = await this.editReqSvc.getLatestForLoanAndUser(id, user.username);
            if (latest?.status === 'REJECTED') {
              this.lastRejectedRequest.set(latest);
            }
          }
        }
        await this.loadForEdit(id, slots);
        return;
      }

      const summaries = buildLaciSummaries(slots);
      const preselectedSlot = this.route.snapshot.queryParamMap.get('slot');
      const preselectedLaci = this.route.snapshot.queryParamMap.get('laci');

      if (preselectedSlot) {
        const slot = slots.find((s) => s.kode === preselectedSlot && s.status === 'KOSONG');
        const summary = slot ? summaries.find((item) => item.laci === slot.laci) : undefined;
        if (slot && summary && !summary.isFull) {
          this.selectedLaci.set(slot.laci);
          this.form.controls.slotKode.setValue(slot.kode);
        }
      } else if (preselectedLaci) {
        const summary = summaries.find((item) => item.laci === preselectedLaci);
        if (summary && !summary.isFull && summary.firstEmptyKode) {
          this.selectedLaci.set(summary.laci);
          this.form.controls.slotKode.setValue(summary.firstEmptyKode);
        }
      }
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal memuat data formulir.'), 'OK', {
        duration: 5000,
      });
    } finally {
      this.slotsLoading.set(false);
    }
  }

  private async loadForEdit(id: number, slots: Slot[]): Promise<void> {
    const detail = await this.loanSvc.getDetail(id);
    this.editLoanId.set(id);
    this.editingStatus.set(detail.loan.status);
    this.originalSlotKode.set(detail.loan.slotKode ?? null);

    const currentSlot = detail.loan.slotKode
      ? slots.find((s) => s.kode === detail.loan.slotKode)
      : undefined;
    this.originalLaci.set(currentSlot?.laci ?? null);

    if (detail.loan.status === 'LUNAS') {
      this.form.controls.slotKode.clearValidators();
      this.form.controls.slotKode.updateValueAndValidity();
    } else if (currentSlot) {
      this.selectedLaci.set(currentSlot.laci);
    }

    this.form.patchValue({
      cif: detail.loan.cif,
      namaCustomer: detail.cif?.nama ?? '',
      numberLoan: detail.loan.numberLoan,
      namaKreditur: detail.loan.namaKreditur,
      tanggalPerjanjianKredit: toValidDate(detail.loan.tanggalPerjanjianKredit) ?? new Date(),
      nomorPerjanjianKredit: detail.loan.nomorPerjanjianKredit,
      plafon: detail.loan.plafon,
      slotKode: detail.loan.slotKode ?? '',
      reason: '',
    });

    this.originalSnapshot.set({
      cif: detail.loan.cif,
      namaCustomer: detail.cif?.nama ?? '',
      numberLoan: detail.loan.numberLoan,
      namaKreditur: detail.loan.namaKreditur,
      tanggalPerjanjianKredit: detail.loan.tanggalPerjanjianKredit,
      nomorPerjanjianKredit: detail.loan.nomorPerjanjianKredit,
      plafon: detail.loan.plafon,
      slotKode: detail.loan.slotKode,
      jaminan: detail.jaminan.map((j) => ({
        jenis: j.jenis,
        nama: j.nama,
        nomor: j.nomor,
        tanggalSk: j.tanggalSk,
        jenisBerkas: j.jenisBerkas,
      })),
    });

    this.jaminanArray.clear();
    if (detail.jaminan.length > 0) {
      for (const j of detail.jaminan) {
        this.jaminanArray.push(
          this.fb.group({
            jenis: [j.jenis, Validators.required],
            nama: [j.nama, [Validators.required, notBlankValidator, generalNameValidator]],
            nomor: [j.nomor, [Validators.required, notBlankValidator]],
            tanggalSk: [toValidDate(j.tanggalSk) ?? new Date(), [Validators.required, validDateValidator]],
            jenisBerkas: [j.jenisBerkas, Validators.required],
          }),
        );
      }
    } else {
      this.addJaminan();
    }
  }

  onSelectLaci(laciKode: string): void {
    const origLaci = this.originalLaci();
    const origSlot = this.originalSlotKode();
    if (this.isEditMode() && this.editingStatus() === 'AKTIF' && origLaci === laciKode && origSlot) {
      this.selectedLaci.set(laciKode);
      this.form.controls.slotKode.setValue(origSlot);
      this.form.controls.slotKode.setErrors(null);
      this.showSlotGrid.set(true);
      return;
    }

    const summary = this.laciSummaries().find((item) => item.laci === laciKode);
    if (!summary || summary.isFull || !summary.firstEmptyKode) {
      this.selectedLaci.set('');
      this.form.controls.slotKode.setValue('');
      this.form.controls.slotKode.markAsTouched();
      return;
    }
    this.selectedLaci.set(summary.laci);
    this.form.controls.slotKode.setValue(summary.firstEmptyKode);
    this.form.controls.slotKode.setErrors(null);
    this.showSlotGrid.set(true);
  }

  toggleSlotGrid(): void {
    this.showSlotGrid.update((open) => !open);
  }

  isSlotCurrent(slot: Slot): boolean {
    return (
      this.isEditMode() &&
      this.editingStatus() === 'AKTIF' &&
      slot.kode === this.originalSlotKode()
    );
  }

  isSlotSelectable(slot: Slot): boolean {
    return slot.status === 'KOSONG' || this.isSlotCurrent(slot);
  }

  getSlotCustomerName(slot: Slot): string {
    if (!slot.cif) return '';
    const nama = this.cifNameMap().get(slot.cif);
    return nama && nama !== slot.cif ? nama : '';
  }

  onSelectSlot(slotKode: string): void {
    const slot = this.selectedLaciSlots().find((s) => s.kode === slotKode);
    if (!slot || !this.isSlotSelectable(slot)) return;
    this.form.controls.slotKode.setValue(slot.kode);
    this.form.controls.slotKode.setErrors(null);
    this.form.controls.slotKode.markAsDirty();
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

  onNumericInput(controlName: 'cif' | 'numberLoan' | 'nomorPerjanjianKredit', event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = input.value.replace(/\D+/g, '');
    if (input.value !== sanitized) {
      input.value = sanitized;
      this.form.controls[controlName].setValue(sanitized);
    }
  }

  onAlphabeticInput(controlName: 'namaKreditur' | 'namaCustomer', event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized =
      controlName === 'namaCustomer'
        ? input.value.replace(/[^A-Za-z0-9\s.,'\-/()&]+/g, '')
        : input.value.replace(/[^A-Za-z\s]+/g, '');
    if (input.value !== sanitized) {
      input.value = sanitized;
      this.form.controls[controlName].setValue(sanitized);
    }
  }

  onJaminanNameInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = input.value.replace(/[^A-Za-z0-9\s.,'\-/()&]+/g, '');
    if (input.value !== sanitized) {
      input.value = sanitized;
      this.jaminanArray.at(index).get('nama')?.setValue(sanitized);
    }
  }

  addJaminan() {
    this.jaminanArray.push(
      this.fb.group({
        jenis: ['SK 100', Validators.required],
        nama: ['', [Validators.required, notBlankValidator, generalNameValidator]],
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

    const editId = this.editLoanId();
    if (editId === null) {
      const selectedSummary = this.selectedLaciSummary();
      const confirmed = await firstValueFrom(
        this.dialog
          .open<LoanConfirmDialogComponent, LoanConfirmDialogData, boolean>(
            LoanConfirmDialogComponent,
            {
              width: '680px',
              maxWidth: '95vw',
              data: {
                cif: v.cif!.trim(),
                namaCustomer: v.namaCustomer?.trim() ?? '',
                numberLoan: v.numberLoan!.trim(),
                namaKreditur: v.namaKreditur!.trim(),
                tanggalPerjanjianKredit: tglPerjanjian,
                nomorPerjanjianKredit: v.nomorPerjanjianKredit!.trim(),
                plafon: Number(v.plafon),
                slotKode: v.slotKode!,
                laciLabel: selectedSummary
                  ? `${selectedSummary.kabinet} · ${selectedSummary.label}`
                  : undefined,
                jaminan,
              },
            },
          )
          .afterClosed(),
      );
      if (!confirmed) {
        return;
      }
    }

    this.saving.set(true);
    try {
      if (editId !== null) {
        const afterPayload: EditLoanSnapshot = {
          cif: v.cif!.trim(),
          namaCustomer: v.namaCustomer?.trim() ?? '',
          numberLoan: v.numberLoan!.trim(),
          namaKreditur: v.namaKreditur!.trim(),
          tanggalPerjanjianKredit: tglPerjanjian.toISOString(),
          nomorPerjanjianKredit: v.nomorPerjanjianKredit!.trim(),
          plafon: Number(v.plafon),
          slotKode: this.editingStatus() === 'AKTIF' ? v.slotKode || undefined : undefined,
          reason: v.reason?.trim() || undefined,
          jaminan,
        };

        const currentUser = this.auth.currentUser();
        if (currentUser && currentUser.role !== 'ADMIN') {
          const before = this.originalSnapshot();
          if (!before) {
            throw new Error('Data awal berkas tidak ditemukan.');
          }
          await this.editReqSvc.submitEditForApproval({
            loanId: editId,
            requestedBy: currentUser.username,
            requestedByName: currentUser.displayName,
            before,
            after: afterPayload,
            reason: v.reason?.trim() || undefined,
          });
          this.snack.open(
            'Perubahan dikirim ke Admin dan sedang menunggu persetujuan.',
            'OK',
            { duration: 4500 },
          );
          await this.router.navigate(['/loans', editId]);
          return;
        }

        await this.loanSvc.updateLoan(editId, {
          ...afterPayload,
          namaCustomer: afterPayload.namaCustomer || undefined,
        });
        const moved =
          this.editingStatus() === 'AKTIF' &&
          this.originalSlotKode() &&
          v.slotKode &&
          this.originalSlotKode() !== v.slotKode;
        this.snack.open(
          moved
            ? `Perubahan disimpan. Berkas dipindah ke ${v.slotKode}.`
            : 'Perubahan berkas berhasil disimpan.',
          'OK',
          { duration: 3500 },
        );
        await this.router.navigate(['/loans', editId]);
      } else {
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
      }
    } catch (error: unknown) {
      this.snack.open(errorMessage(error, 'Gagal menyimpan'), 'OK', { duration: 5000 });
    } finally {
      this.saving.set(false);
    }
  }
}
