/** Ambil pesan yang aman ditampilkan dari nilai apa pun yang dilempar. */
export function errorMessage(error: unknown, fallback = 'Terjadi kesalahan.'): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error.trim() !== '') return error;
  return fallback;
}
