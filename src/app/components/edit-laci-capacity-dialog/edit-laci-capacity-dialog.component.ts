import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MAX_CAPACITY_PER_LACI } from '../../models';

export interface EditLaciCapacityDialogData {
  laci: string;
  label: string;
  currentCapacity: number;
  occupiedCount: number;
}

@Component({
  selector: 'app-edit-laci-capacity-dialog',
  providers: [
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
    },
  ],
  imports: [FormsModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <div class="dialog-header">
      <div class="dialog-icon">
        <mat-icon>tune</mat-icon>
      </div>
      <div>
        <div class="title-row">
          <h2 mat-dialog-title>Ubah Kapasitas {{ data.label }}</h2>
          <span class="laci-badge">{{ data.laci }}</span>
        </div>
        <p class="subtitle">
          Sesuaikan jumlah maksimal berkas sesuai ketebalan fisik arsip di laci ini.
        </p>
      </div>
    </div>

    <mat-dialog-content class="dialog-body">
      <div class="stat-strip">
        <div class="stat-item">
          <span class="stat-label">Kapasitas Saat Ini</span>
          <strong class="stat-val">{{ data.currentCapacity }}</strong>
        </div>
        <div class="stat-item">
          <span class="stat-label">Berkas Aktif</span>
          <strong class="stat-val">{{ data.occupiedCount }}</strong>
        </div>
        <div class="stat-item">
          <span class="stat-label">Slot Kosong</span>
          <strong class="stat-val">{{ emptyCount }}</strong>
        </div>
      </div>

      <div class="v2-field">
        <label class="v2-label" for="input-new-capacity">
          Kapasitas Baru (berkas) <span class="star">*</span>
        </label>
        <mat-form-field class="v2-mat-field" appearance="outline" subscriptSizing="dynamic">
          <input
            id="input-new-capacity"
            matInput
            type="number"
            [min]="minCapacity"
            [max]="maxCapacity"
            step="1"
            [(ngModel)]="newCapacity"
            (keydown.enter)="canSave() && confirm()"
            aria-label="Kapasitas baru laci"
          />
          <mat-hint>Rentang yang diizinkan: {{ minCapacity }}–{{ maxCapacity }} berkas</mat-hint>
        </mat-form-field>
      </div>

      @if (validationError(); as err) {
        <p class="feedback error">{{ err }}</p>
      } @else if (delta() > 0) {
        <p class="feedback info">
          Akan menambahkan <strong>{{ delta() }} posisi kosong</strong> baru (total menjadi
          {{ parsedCapacity() }} berkas).
        </p>
      } @else if (delta() < 0) {
        <p class="feedback warn">
          Akan menghapus <strong>{{ -delta() }} posisi kosong</strong> dari urutan belakang (total
          menjadi {{ parsedCapacity() }} berkas).
        </p>
      }
    </mat-dialog-content>

    <mat-dialog-actions class="dialog-actions" align="end">
      <button type="button" class="btn-cancel" (click)="cancel()">Batal</button>
      <button type="button" class="btn-save" [disabled]="!canSave()" (click)="confirm()">
        Simpan Kapasitas
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-header {
        display: flex;
        align-items: flex-start;
        gap: 14px;
        padding: 24px 24px 0;
      }
      .dialog-icon {
        width: 40px;
        height: 40px;
        border-radius: 8px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--accent-soft);
        color: var(--accent);
      }
      .dialog-icon mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
      .title-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
      }
      .dialog-header h2[mat-dialog-title] {
        margin: 0;
        padding: 0;
        font-size: 1.05rem;
        font-weight: 700;
        color: var(--ink);
        line-height: 1.3;
      }
      .laci-badge {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.68rem;
        font-weight: 600;
        color: var(--ink-muted);
        background: #f1f5f9;
        border: 1px solid var(--border);
        padding: 2px 7px;
        border-radius: 4px;
      }
      .subtitle {
        margin: 4px 0 0;
        font-size: 0.8rem;
        color: var(--ink-muted);
        line-height: 1.45;
      }
      .dialog-body {
        padding-top: 18px !important;
        padding-bottom: 12px !important;
      }
      .stat-strip {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
        margin-bottom: 18px;
      }
      .stat-item {
        background: #f8fafc;
        border: 1px solid var(--border);
        border-radius: 6px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .stat-label {
        font-size: 0.68rem;
        color: var(--ink-muted);
      }
      .stat-val {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 1rem;
        font-weight: 600;
        color: var(--ink);
      }
      .feedback {
        margin: 12px 0 0;
        padding: 10px 12px;
        border-radius: 6px;
        font-size: 0.78rem;
        line-height: 1.4;
      }
      .feedback.error {
        background: var(--error-bg);
        border: 1px solid var(--error-border);
        color: var(--error-text);
      }
      .feedback.info {
        background: var(--accent-soft);
        border: 1px solid #bfdbfe;
        color: var(--accent);
      }
      .feedback.warn {
        background: var(--warning-bg);
        border: 1px solid var(--warning-border);
        color: var(--warning-text);
      }
      .dialog-actions {
        padding: 12px 24px 20px;
        gap: 10px;
      }
      .btn-cancel {
        background: transparent;
        border: none;
        padding: 8px 14px;
        border-radius: 6px;
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--ink-muted);
        cursor: pointer;
      }
      .btn-cancel:hover {
        color: var(--ink);
        background: #f8fafc;
      }
      .btn-save {
        background: var(--accent);
        color: #ffffff;
        border: none;
        padding: 9px 18px;
        border-radius: 6px;
        font-size: 0.85rem;
        font-weight: 600;
        cursor: pointer;
      }
      .btn-save:hover:not(:disabled) {
        background: var(--accent-hover);
      }
      .btn-save:disabled {
        background: #e2e8f0;
        color: #94a3b8;
        cursor: not-allowed;
      }
    `,
  ],
})
export class EditLaciCapacityDialogComponent {
  readonly dialogRef = inject(MatDialogRef<EditLaciCapacityDialogComponent, number | undefined>);
  readonly data = inject<EditLaciCapacityDialogData>(MAT_DIALOG_DATA);

  readonly maxCapacity = MAX_CAPACITY_PER_LACI;
  readonly minCapacity = Math.max(1, this.data.occupiedCount);
  readonly emptyCount = Math.max(0, this.data.currentCapacity - this.data.occupiedCount);

  newCapacity: number | null = this.data.currentCapacity;

  parsedCapacity(): number {
    return Number(this.newCapacity);
  }

  delta(): number {
    const val = this.parsedCapacity();
    if (!Number.isInteger(val)) return 0;
    return val - this.data.currentCapacity;
  }

  validationError(): string | null {
    const val = this.parsedCapacity();
    if (this.newCapacity === null || !Number.isInteger(val)) {
      return `Masukkan bilangan bulat antara ${this.minCapacity} sampai ${this.maxCapacity}.`;
    }
    if (val < this.data.occupiedCount) {
      return `Minimal ${this.data.occupiedCount} karena masih ada ${this.data.occupiedCount} berkas aktif di laci ini.`;
    }
    if (val < 1 || val > this.maxCapacity) {
      return `Kapasitas harus antara 1 sampai ${this.maxCapacity} berkas.`;
    }
    return null;
  }

  canSave(): boolean {
    return this.validationError() === null && this.parsedCapacity() !== this.data.currentCapacity;
  }

  cancel(): void {
    this.dialogRef.close(undefined);
  }

  confirm(): void {
    if (!this.canSave()) return;
    this.dialogRef.close(this.parsedCapacity());
  }
}
