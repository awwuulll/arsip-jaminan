import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

export interface ConfirmDialogData {
  title: string;
  message: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'warn';
  icon?: string;
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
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
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button matButton="text" [mat-dialog-close]="false">
        {{ data.cancelLabel ?? 'Batal' }}
      </button>
      <button matButton="filled" [class.warn-btn]="data.tone === 'warn'" [mat-dialog-close]="true">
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
      .warn-btn {
        --mat-button-filled-container-color: var(--mat-sys-error);
        --mat-button-filled-label-text-color: var(--mat-sys-on-error);
      }
    `,
  ],
})
export class ConfirmDialogComponent {
  readonly dialogRef = inject(MatDialogRef<ConfirmDialogComponent, boolean>);
  readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
