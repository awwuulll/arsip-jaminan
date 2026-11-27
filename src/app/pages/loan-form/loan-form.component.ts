import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormArray, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { LoanService } from '../../services/loan.service';
import { SlotService } from '../../services/slot.service';
import { CifService } from '../../services/cif.service';
import { Jaminan, JenisBerkas, JenisJaminan, Slot } from '../../models';
import { errorMessage } from '../../utils/error-message';

interface JaminanFormValue {
  jenis: JenisJaminan;
  nama: string;
  nomor: string;
  tanggalSk: Date;
  jenisBerkas: JenisBerkas;
}

@Component({
  selector: 'app-loan-form',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatDatepickerModule,
    MatIconModule,
    MatSnackBarModule,
  ],
  templateUrl: './loan-form.component.html',
  styleUrl: './loan-form.component.scss',
})
export class LoanFormComponent {
  private fb = inject(FormBuilder);
  private loanSvc = inject(LoanService);
  private slotSvc = inject(SlotService);
  private cifSvc = inject(CifService);
  private snack = inject(MatSnackBar);
  private router = inject(Router);

  jenisJaminanList: JenisJaminan[] = ['SK 100', 'SK 80', 'SK Aktif', 'SK Taspen'];
  jenisBerkasList: JenisBerkas[] = ['ASLI', 'COPY'];
  availableSlots = signal<Slot[]>([]);

  form = this.fb.group({
    cif: ['', Validators.required],
    namaCustomer: [''],
    numberLoan: ['', Validators.required],
    namaKreditur: ['', Validators.required],
    tanggalPerjanjianKredit: [new Date(), Validators.required],
    nomorPerjanjianKredit: ['', Validators.required],
    plafon: [0, [Validators.required, Validators.min(1)]],
    slotKode: ['', Validators.required],
    jaminan: this.fb.array([]),
  });

  constructor() {
    this.addJaminan();
    this.slotSvc.getAvailable().then((s) => this.availableSlots.set(s));
  }

  get jaminanArray() {
    return this.form.get('jaminan') as FormArray;
  }

  addJaminan() {
    this.jaminanArray.push(
      this.fb.group({
        jenis: ['SK 100', Validators.required],
        nama: ['', Validators.required],
        nomor: ['', Validators.required],
        tanggalSk: [new Date(), Validators.required],
        jenisBerkas: ['ASLI', Validators.required],
      }),
    );
  }

  removeJaminan(i: number) {
    if (this.jaminanArray.length > 1) this.jaminanArray.removeAt(i);
  }

  async submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.value;
    const jaminan: Omit<Jaminan, 'id' | 'loanId'>[] = this.jaminanArray.controls.map((control) => {
      const value = control.getRawValue() as JaminanFormValue;
      return {
        jenis: value.jenis,
        nama: value.nama,
        nomor: value.nomor,
        tanggalSk: value.tanggalSk.toISOString(),
        jenisBerkas: value.jenisBerkas,
      };
    });
    try {
      await this.cifSvc.ensure({ cif: v.cif!, nama: v.namaCustomer || v.cif! });
      await this.loanSvc.createLoan({
        cif: v.cif!,
        numberLoan: v.numberLoan!,
        namaKreditur: v.namaKreditur!,
        tanggalPerjanjianKredit: (v.tanggalPerjanjianKredit as Date).toISOString(),
        nomorPerjanjianKredit: v.nomorPerjanjianKredit!,
        plafon: Number(v.plafon),
        slotKode: v.slotKode!,
        jaminan,
      });
      this.snack.open('Berkas berhasil disimpan', 'OK', { duration: 3000 });
      this.router.navigate(['/loans']);
    } catch (error) {
      this.snack.open(errorMessage(error, 'Gagal menyimpan'), 'OK', { duration: 5000 });
    }
  }
}
