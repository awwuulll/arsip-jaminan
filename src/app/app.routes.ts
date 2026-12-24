import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    title: 'Dashboard',
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'loans',
    title: 'Daftar Pinjaman',
    loadComponent: () =>
      import('./pages/loan-list/loan-list.component').then((m) => m.LoanListComponent),
  },
  {
    path: 'loans/new',
    title: 'Input Berkas',
    loadComponent: () =>
      import('./pages/loan-form/loan-form.component').then((m) => m.LoanFormComponent),
  },
  {
    path: 'loans/:id/edit',
    title: 'Edit Berkas',
    loadComponent: () =>
      import('./pages/loan-form/loan-form.component').then((m) => m.LoanFormComponent),
  },
  {
    path: 'loans/:id',
    title: 'Detail Pinjaman',
    loadComponent: () =>
      import('./pages/loan-detail/loan-detail.component').then((m) => m.LoanDetailComponent),
  },
  {
    path: 'slots',
    title: 'Lokasi Penyimpanan',
    loadComponent: () =>
      import('./pages/slot-grid/slot-grid.component').then((m) => m.SlotGridComponent),
  },
  {
    path: 'riwayat',
    title: 'Riwayat Aktivitas',
    loadComponent: () =>
      import('./pages/audit-log/audit-log.component').then((m) => m.AuditLogComponent),
  },
  {
    path: 'backup',
    title: 'Backup & Restore',
    loadComponent: () => import('./pages/backup/backup.component').then((m) => m.BackupComponent),
  },
  {
    path: '**',
    title: 'Halaman Tidak Ditemukan',
    loadComponent: () =>
      import('./pages/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
];
