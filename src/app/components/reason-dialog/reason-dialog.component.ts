import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

export interface ReasonDialogData {
  title: string;
  message: string;
  details?: string[];
  reasonLabel?: string;
  reasonPlaceholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'warn';
  icon?: string;
  required?: boolean;
}

export interface ReasonDialogResult {
  confirmed: boolean;
  reason?: string;
}

@Component({
  selector: 'app-reason-dialog',
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } }],
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <div class="dialog-header">
      @if (data.icon) {
        <div class="dialog-icon" [class.warn]="data.tone === 'warn'">
          <mat-icon>{{ data.icon }}</mat-icon>
        </div>
      }
      <h2 mat-dialog-title>{{ data.title }}</h2>
    </div>

    <mat-dialog-content class="dialog-body">
      <p class="message">{{ data.message }}</p>
      @if (data.details?.length) {
        <ul class="details">
          @for (item of data.details; track item) {
            <li>{{ item }}</li>
          }
        </ul>
      }
      <mat-form-field class="reason-field" subscriptSizing="dynamic">
        <mat-label>
          {{ data.reasonLabel ?? 'Catatan / alasan (opsional)' }}
          @if (data.required) {
            <span>*</span>
          }
        </mat-label>
        <textarea
          matInput
          rows="2"
          [(ngModel)]="reason"
          [required]="!!data.required"
          [placeholder]="data.reasonPlaceholder ?? 'Mis. Koreksi data atau pelunasan dipercepat'"
        ></textarea>
      </mat-form-field>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button matButton="text" (click)="close(false)">
        {{ data.cancelLabel ?? 'Batal' }}
      </button>
      <button
        matButton="filled"
        [class.warn-btn]="data.tone === 'warn'"
        [disabled]="data.required && !reason.trim()"
        (click)="close(true)"
      >
        {{ data.confirmLabel ?? 'Ya, Lanjutkan' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-header {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        padding: 24px 24px 0;
        gap: 12px;
      }
      .dialog-header h2[mat-dialog-title] {
        margin: 0;
        padding: 0;
        font: var(--mat-sys-headline-small);
        color: var(--mat-sys-on-surface);
      }
      .dialog-icon {
        width: 44px;
        height: 44px;
        border-radius: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--mat-sys-primary-container);
        color: var(--mat-sys-on-primary-container);
      }
      .dialog-icon.warn {
        background: var(--mat-sys-error-container);
        color: var(--mat-sys-on-error-container);
      }
      .dialog-body {
        padding-top: 12px !important;
      }
      .message {
        margin: 0;
        font: var(--mat-sys-body-medium);
        color: var(--mat-sys-on-surface-variant);
        line-height: 1.5;
      }
      .details {
        margin: 12px 0 0;
        padding: 12px 16px 12px 32px;
        border-radius: 12px;
        background: var(--mat-sys-surface-container);
        color: var(--mat-sys-on-surface);
        font: var(--mat-sys-body-medium);
      }
      .details li + li {
        margin-top: 4px;
      }
      .reason-field {
        width: 100%;
        margin-top: 14px;
      }
      .warn-btn {
        --mat-button-filled-container-color: var(--mat-sys-error);
        --mat-button-filled-label-text-color: var(--mat-sys-on-error);
      }
    `,
  ],
})
export class ReasonDialogComponent {
  readonly dialogRef = inject(MatDialogRef<ReasonDialogComponent, ReasonDialogResult>);
  readonly data = inject<ReasonDialogData>(MAT_DIALOG_DATA);
  reason = '';

  close(confirmed: boolean): void {
    const trimmed = this.reason.trim();
    if (confirmed && this.data.required && !trimmed) return;
    this.dialogRef.close({ confirmed, reason: trimmed || undefined });
  }
}
