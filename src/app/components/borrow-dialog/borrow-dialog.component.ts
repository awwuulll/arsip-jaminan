import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { notBlankValidator, toValidDate, validDateValidator } from '../../utils/validators';

export interface BorrowDialogData {
  numberLoan: string;
  cif: string;
  namaCustomer?: string;
  slotKode?: string;
}

export interface BorrowDialogResult {
  borrowerName: string;
  borrowerUnit: string;
  dueDate: string; // ISO string
  purpose: string;
}

@Component({
  selector: 'app-borrow-dialog',
  providers: [
    provideNativeDateAdapter(),
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
    },
  ],
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  template: `
    <h2 mat-dialog-title class="dialog-title">
      <mat-icon>assignment_return</mat-icon>
      <span>Catat Peminjaman Berkas</span>
    </h2>

    <mat-dialog-content class="dialog-body">
      <div class="meta-strip">
        <strong>{{ data.numberLoan }}</strong>
        <span>·</span>
        <span>CIF {{ data.cif }}</span>
        @if (data.namaCustomer && data.namaCustomer !== data.cif) {
          <span>— {{ data.namaCustomer }}</span>
        }
        @if (data.slotKode) {
          <span class="slot-pill">{{ data.slotKode }}</span>
        }
      </div>

      <form [formGroup]="form" class="form-grid" (ngSubmit)="submit()">
        <div class="v2-field">
          <label class="v2-label" for="borrow-name">Nama Peminjam <span class="star">*</span></label>
          <mat-form-field class="v2-mat-field" appearance="outline">
            <input
              id="borrow-name"
              matInput
              formControlName="borrowerName"
              placeholder="Mis. Budi Santoso"
            />
            @if (form.controls.borrowerName.hasError('required')) {
              <mat-error>Nama peminjam wajib diisi</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="v2-field">
          <label class="v2-label" for="borrow-unit">Unit / Bagian <span class="star">*</span></label>
          <mat-form-field class="v2-mat-field" appearance="outline">
            <input
              id="borrow-unit"
              matInput
              formControlName="borrowerUnit"
              placeholder="Mis. Legal, Audit Internal, Kredit"
            />
            @if (form.controls.borrowerUnit.hasError('required')) {
              <mat-error>Unit / bagian wajib diisi</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="v2-field">
          <label class="v2-label" for="borrow-due">
            Jatuh Tempo Kembali <span class="star">*</span>
          </label>
          <mat-form-field class="v2-mat-field" appearance="outline">
            <input
              id="borrow-due"
              matInput
              [matDatepicker]="dpDue"
              formControlName="dueDate"
              [min]="minDate"
            />
            <mat-datepicker-toggle matIconSuffix [for]="dpDue" />
            <mat-datepicker #dpDue />
            @if (form.controls.dueDate.hasError('required')) {
              <mat-error>Tanggal jatuh tempo wajib diisi</mat-error>
            } @else if (form.controls.dueDate.hasError('invalidDate')) {
              <mat-error>Format tanggal tidak valid</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="v2-field">
          <label class="v2-label" for="borrow-purpose">Keperluan <span class="star">*</span></label>
          <mat-form-field class="v2-mat-field" appearance="outline">
            <textarea
              id="borrow-purpose"
              matInput
              rows="2"
              formControlName="purpose"
              placeholder="Mis. Verifikasi audit internal atau legalisasi salinan SK"
            ></textarea>
            @if (form.controls.purpose.hasError('required')) {
              <mat-error>Keperluan peminjaman wajib diisi</mat-error>
            }
          </mat-form-field>
        </div>
      </form>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button matButton="text" type="button" (click)="dialogRef.close()">Batal</button>
      <button matButton="filled" type="button" [disabled]="form.invalid" (click)="submit()">
        <mat-icon>check</mat-icon>
        Simpan Peminjaman
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-title {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
      }
      .dialog-title mat-icon {
        color: var(--accent);
      }
      .dialog-body {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding-top: 8px !important;
        min-width: min(460px, 85vw);
      }
      .meta-strip {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        padding: 10px 12px;
        border-radius: 8px;
        background: #f8fafc;
        border: 1px solid var(--border);
        font-size: 0.84rem;
      }
      .slot-pill {
        margin-left: auto;
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        font-size: 0.72rem;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 5px;
        background: var(--accent-soft);
        color: var(--accent);
      }
      .form-grid {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
    `,
  ],
})
export class BorrowDialogComponent {
  readonly dialogRef = inject<MatDialogRef<BorrowDialogComponent, BorrowDialogResult>>(MatDialogRef);
  readonly data = inject<BorrowDialogData>(MAT_DIALOG_DATA);
  private fb = inject(FormBuilder);

  readonly minDate = new Date();

  form = this.fb.group({
    borrowerName: ['', [Validators.required, notBlankValidator, Validators.maxLength(160)]],
    borrowerUnit: ['', [Validators.required, notBlankValidator, Validators.maxLength(120)]],
    dueDate: [this.defaultDueDate(), [Validators.required, validDateValidator]],
    purpose: ['', [Validators.required, notBlankValidator, Validators.maxLength(500)]],
  });

  private defaultDueDate(): Date {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d;
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const due = toValidDate(raw.dueDate);
    if (!due) {
      this.form.controls.dueDate.setErrors({ invalidDate: true });
      return;
    }
    this.dialogRef.close({
      borrowerName: raw.borrowerName!.trim(),
      borrowerUnit: raw.borrowerUnit!.trim(),
      dueDate: due.toISOString(),
      purpose: raw.purpose!.trim(),
    });
  }
}
