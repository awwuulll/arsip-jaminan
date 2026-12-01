import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Menolak input teks yang hanya berisi spasi atau string kosong. */
export function notBlankValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (typeof value === 'string' && value.trim() === '') {
    return { required: true };
  }
  return null;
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
