# Arsip Jaminan

Aplikasi web pencatatan dan pengelolaan arsip jaminan kredit berbasis **Angular 21**, **Angular Material 3**, dan **Cloud Firestore** (dengan **Firebase Authentication / Google Sign-In**).

Aplikasi ini membantu tim operasional arsip mengelola data nasabah (CIF), pinjaman, dokumen jaminan (`SK 100`, `SK 80`, `SK Aktif`, `SK Taspen`), pemetaan fisik **Filing Cabinet & Laci**, peminjaman berkas sementara, riwayat aktivitas (audit log), serta alur persetujuan perubahan oleh Admin.

---

## Fitur Utama

### Operasional Arsip
- **Dashboard** (`/dashboard`) — Ringkasan jumlah CIF, pinjaman aktif/lunas, total plafon, dan okupansi slot penyimpanan di Cloud Firestore.
- **Input & Edit Berkas** (`/loans/new`, `/loans/:id/edit`) — Satu formulir terpadu untuk data nasabah (CIF), pinjaman, dan beberapa dokumen jaminan sekaligus:
  - Pemilihan **Laci Penyimpanan (Filing Cabinet)** dilanjutkan dengan **Daftar Posisi Slot** (dropdown & grid visual slot kosong).
  - Modal ringkasan dan konfirmasi sebelum menyimpan berkas baru.
  - Validasi fleksibel untuk kolom **Nama Customer** dan **Nama Dokumen Jaminan** (mendukung huruf, angka, spasi, dan tanda baca umum seperti titik, koma, gelar, `PT`, atau strip).
- **Daftar Pinjaman** (`/loans`) — Pencarian, filter status (`AKTIF` / `LUNAS`), penanda `DIPINJAM` bila berkas sedang keluar, filter per **Kabinet/Laci**, dan filter rentang tanggal perjanjian.
- **Detail Pinjaman** (`/loans/:id`) — Informasi lengkap nasabah, pinjaman, lokasi fisik, daftar jaminan, riwayat aktivitas, banner peminjaman aktif, serta aksi edit, pelunasan, hapus, dan peminjaman berkas.
- **Daftar Nasabah (CIF)** (`/cif`) — Mengelompokkan seluruh berkas pinjaman per nasabah beserta jumlah berkas aktif/lunas dan total plafon aktif. Tombol **Detail** membuka modal pratinjau berkas dengan tautan **Selengkapnya** ke halaman detail pinjaman.
- **Peminjaman Berkas Sementara** (`/peminjaman`) — Pencatatan keluar-masuk berkas fisik lengkap dengan peminjam, unit/divisi, keperluan, tanggal jatuh tempo, dan proses pengembalian.
- **Lokasi Penyimpanan (Filing Cabinet & Laci)** (`/slots`) — Peta visual posisi slot per kabinet dan laci, pencarian menyeluruh (CIF, nama, no. pinjaman, slot, atau nomor SK), serta filter status (`Semua`, `Kosong`, `Terisi`):
  - Klik posisi slot terisi menampilkan **modal pratinjau berkas** dengan tautan **Selengkapnya** menuju halaman detail pinjaman.
  - Fitur tambah Filing Cabinet baru, ubah kapasitas laci, dan hapus kabinet/laci kosong dibatasi **khusus Admin**.

### Audit, Persetujuan & Kontrol Akses
- **Autentikasi Google & RBAC** (`/login`, `/users`) — Pengguna masuk dengan akun Google. Akun staf baru berstatus nonaktif sampai diaktifkan oleh **Admin**. Peran terdiri dari:
  - **Admin**: akses penuh termasuk pengelolaan user, pembuatan/pengubahan/penghapusan kabinet & laci, persetujuan permintaan perubahan, serta pelunasan/hapus berkas langsung.
  - **User / Staf Aktif**: input berkas baru, catat peminjaman/pengembalian, lihat arsip, serta mengajukan permintaan perubahan (`EDIT`), pelunasan (`LUNAS`), atau penghapusan (`HAPUS`).
- **Persetujuan Perubahan** (`/approvals`, khusus Admin) — Perbandingan *sebelum vs sesudah* untuk pengajuan **Edit & Pindah Laci**, **Pelunasan**, dan **Hapus Berkas** dari staf, lengkap dengan modal **Lihat Berkas** (pratinjau tanpa pindah halaman), catatan penolakan wajib, dan eksekusi otomatis ke Firestore saat disetujui.
- **Riwayat Aktivitas** (`/riwayat`) — Audit log dengan badge kategori berwarna (`INPUT`, `EDIT`, `PINDAH_LACI`, `LUNAS`, `HAPUS`, `PINJAM`, `KEMBALI`), informasi **nama & email petugas pelaku**, filter kategori/tanggal/petugas, serta **Export CSV & Excel (`.xlsx`)**.
- **Backup & Restore** (`/backup`) — Unduh cadangan data ke format JSON atau Excel (`.xlsx`) dan pulihkan data dengan validasi struktur file.

---

## Arsitektur Data (Cloud Firestore)

Seluruh data arsip disimpan terpusat di **Cloud Firestore** dan diamankan oleh aturan akses pada `firestore.rules` (skema terdokumentasi di `firebase-blueprint.json`):

| Koleksi | Fungsi |
| :--- | :--- |
| `users` | Profil pengguna, peran (`ADMIN` / `USER`), dan status aktif |
| `meta` | Counter ID berurutan secara transaksional |
| `cif` | Master data nasabah (CIF) |
| `loans` | Data pinjaman, plafon, status (`AKTIF` / `LUNAS`), dan referensi slot |
| `loanNumbers` | Kunci keunikan nomor pinjaman |
| `jaminan` | Daftar dokumen jaminan (`SK 100`, `SK 80`, `SK Aktif`, `SK Taspen`) |
| `slots` | Posisi slot fisik per Filing Cabinet dan laci (pembuatan/penghapusan khusus Admin) |
| `borrowRecords` | Log peminjaman dan pengembalian berkas sementara |
| `editRequests` | Antrean persetujuan perubahan (`EDIT`), pelunasan (`LUNAS`), dan hapus (`HAPUS`) |
| `auditLogs` | Riwayat aktivitas pengguna (append-only, hanya dapat dihapus oleh Admin) |

> **Catatan keamanan:** Pastikan aturan pada `firestore.rules` selalu ditinjau dan diuji ulang setiap kali ada perubahan struktur data atau peran pengguna, dan selalu lakukan validasi aturan dengan `npx eslint firestore.rules` sebelum dideploy.

---

## Menjalankan Secara Lokal

### Prasyarat
- Node.js 20+ dan npm
- Proyek Firebase dengan **Authentication (Google Sign-In)** dan **Cloud Firestore** aktif (konfigurasi tersimpan di `firebase-applet-config.json`).

### Instalasi & Perintah

```bash
npm install

# Menjalankan server pengembangan (port 3000)
npm run dev

# atau port default Angular CLI (4200)
npm start
```

Perintah lainnya:

```bash
npm run build              # Build produksi ke dist/
npm test                   # Unit test (Vitest)
npx eslint firestore.rules # Audit aturan keamanan Firestore
npm run format             # Rapikan format kode dengan Prettier
npm run format:check       # Cek format tanpa mengubah file
```

---

## Struktur Proyek

```text
firestore.rules                 Aturan keamanan Cloud Firestore (RBAC & validasi skema)
firebase-blueprint.json         Blueprint skema koleksi Firestore
src/
  app/
    components/                 Dialog modal reusable
      borrow-dialog/            Modal peminjaman berkas
      confirm-dialog/           Dialog konfirmasi umum
      edit-laci-capacity-dialog/ Modal ubah kapasitas laci (Admin)
      loan-confirm-dialog/      Modal ringkasan konfirmasi simpan berkas baru
      loan-detail-dialog/       Modal pratinjau berkas dengan tautan Selengkapnya
      reason-dialog/            Modal input alasan / catatan
    firebase/                   Inisialisasi Firebase SDK & helper error Firestore
    guards/                     Route guard (authGuard, adminGuard, guestGuard)
    models/                     Tipe data TypeScript (Cif, Loan, Jaminan, Slot, dll.)
    pages/                      Halaman fitur aplikasi
      approval-requests/        Persetujuan edit, pelunasan & hapus (Admin)
      audit-log/                Riwayat aktivitas, filter & export CSV/Excel
      backup/                   Backup & Restore data
      borrow-list/              Daftar & pengelolaan peminjaman berkas
      cif-list/                 Daftar nasabah (CIF) dan seluruh berkasnya
      dashboard/                Ringkasan statistik arsip
      loan-detail/              Halaman detail lengkap pinjaman
      loan-form/                Input & edit berkas + pemilihan laci & posisi slot
      loan-list/                Daftar pinjaman dengan filter kabinet/laci & tanggal
      login/                    Halaman masuk Google Sign-In
      not-found/                Halaman 404
      slot-grid/                Peta lokasi Filing Cabinet, laci & posisi slot
      user-management/          Aktivasi & kelola peran user (Admin)
    services/                   Layanan Firestore (auth, loan, slot, cif, borrow, audit, edit-request, backup, dashboard)
    utils/                      Helper pesan error dan validasi
  styles.scss                   Tema Material 3 & utilitas tampilan
```

---

## Catatan Teknis

- **Angular 21** standalone components + Signals, **Angular Material 3**, SPA murni tanpa SSR.
- Locale `id-ID` untuk format mata uang Rupiah dan tanggal Indonesia.
- Ekspor data riwayat dan backup Excel menggunakan **`xlsx`**.
- Font **Roboto** dan **Material Icons** dibundel lokal melalui `@fontsource`.
