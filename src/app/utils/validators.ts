import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Menolak input teks yang hanya berisi spasi atau string kosong. */
export function notBlankValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (typeof value === 'string' && value.trim() === '') {
    return { required: true };
  }
  return null;
}

/** Memastikan nilai teks hanya berisi angka (0-9). */
export function numericOnlyValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return /^\d+$/.test(trimmed) ? null : { numericOnly: true };
}

/** Memastikan nilai teks hanya berisi huruf alfabet dan spasi. */
export function alphabeticOnlyValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return /^[A-Za-z\s]+$/.test(trimmed) ? null : { alphabeticOnly: true };
}

/** Pola teks nama umum: huruf, angka, spasi, dan tanda baca umum (.,'-/()&). */
export const GENERAL_NAME_REGEX = /^[A-Za-z0-9\s.,'\-/()&]+$/;

/** Memastikan nama boleh berisi huruf, angka, spasi, dan tanda baca umum. */
export function generalNameValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return GENERAL_NAME_REGEX.test(trimmed) ? null : { generalName: true };
}

/** Memastikan nilai kontrol tanggal adalah objek Date atau string tanggal yang valid. */
export function validDateValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (value === null || value === undefined || value === '') return null;
  return toValidDate(value) ? null : { invalidDate: true };
}

/** Mengubah nilai Date atau string menjadi Date yang valid, atau null bila tidak valid. */
export function toValidDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}
