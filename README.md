# ArsipJaminan

Aplikasi pencatatan arsip jaminan kredit: data CIF, pinjaman, jaminan (SK 100 / SK 80 / SK Aktif / SK Taspen), dan lokasi penyimpanan berkas (laci/rak).

## Fitur

- **Dashboard** — ringkasan jumlah CIF, pinjaman aktif/lunas, serta slot terpakai/kosong.
- **Input berkas** — satu formulir untuk data pinjaman sekaligus beberapa jaminan, dengan pemilihan slot kosong.
- **Daftar pinjaman** — tabel pinjaman, penandaan LUNAS (slot otomatis dikosongkan), dan tautan ke detail.
- **Detail pinjaman** — data pinjaman, CIF, slot penyimpanan, dan seluruh jaminan.
- **Lokasi penyimpanan** — grid slot per laci dan penambahan laci/rak baru.
- **Backup & Restore** — unduh seluruh data sebagai JSON dan pulihkan kembali, lengkap dengan validasi file dan salinan pengaman otomatis.

## Penyimpanan data (penting)

Seluruh data disimpan **di browser** memakai IndexedDB (Dexie), bukan di server. Artinya:

- data hanya ada di browser dan profil yang dipakai;
- menghapus data situs, memakai mode privat, atau berganti browser akan menghilangkan arsip;
- unduh backup secara berkala lewat menu **Backup & Restore**.

## Menjalankan

```bash
npm install
npm start        # http://localhost:4200
```

Perintah lain:

```bash
npm run build        # build produksi ke dist/
npm test             # unit test (Vitest)
npm run format       # rapikan format dengan Prettier
npm run format:check # periksa format tanpa mengubah file
```

## Struktur

```
src/
  app/
    db/          skema Dexie
    models/      tipe Cif, Loan, Jaminan, Slot
    pages/       dashboard, loan-form, loan-list, loan-detail, slot-grid, backup, not-found
    services/    loan, slot, cif, backup (+ format backup yang bisa diuji terpisah)
    utils/       helper pesan error
  styles.scss    tema Material 3 + Roboto
```

## Catatan teknis

- Angular 21 standalone components, Angular Material 3, SPA murni tanpa SSR.
- Locale `id-ID`: format Rupiah dan tanggal mengikuti Indonesia.
- Roboto dan Material Icons di-host lokal lewat `@fontsource`, jadi aplikasi bisa dipakai tanpa internet.
- Unit test memakai `fake-indexeddb` (lihat `src/test-setup.ts`) supaya logika transaksi bisa diuji.
