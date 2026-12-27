import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'login',
    title: 'Masuk',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'dashboard',
    title: 'Dashboard',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'loans',
    title: 'Daftar Pinjaman',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/loan-list/loan-list.component').then((m) => m.LoanListComponent),
  },
  {
    path: 'loans/new',
    title: 'Input Berkas',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/loan-form/loan-form.component').then((m) => m.LoanFormComponent),
  },
  {
    path: 'loans/:id/edit',
    title: 'Edit Berkas',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/loan-form/loan-form.component').then((m) => m.LoanFormComponent),
  },
  {
    path: 'loans/:id',
    title: 'Detail Pinjaman',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/loan-detail/loan-detail.component').then((m) => m.LoanDetailComponent),
  },
  {
    path: 'cif',
    title: 'Daftar Nasabah (CIF)',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/cif-list/cif-list.component').then((m) => m.CifListComponent),
  },
  {
    path: 'peminjaman',
    title: 'Peminjaman Berkas',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/borrow-list/borrow-list.component').then((m) => m.BorrowListComponent),
  },
  {
    path: 'slots',
    title: 'Lokasi Penyimpanan',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/slot-grid/slot-grid.component').then((m) => m.SlotGridComponent),
  },
  {
    path: 'riwayat',
    title: 'Riwayat Aktivitas',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/audit-log/audit-log.component').then((m) => m.AuditLogComponent),
  },
  {
    path: 'backup',
    title: 'Backup & Restore',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/backup/backup.component').then((m) => m.BackupComponent),
  },
  {
    path: 'approvals',
    title: 'Persetujuan Edit',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./pages/approval-requests/approval-requests.component').then(
        (m) => m.ApprovalRequestsComponent,
      ),
  },
  {
    path: 'users',
    title: 'Kelola User',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./pages/user-management/user-management.component').then(
        (m) => m.UserManagementComponent,
      ),
  },
  {
    path: '**',
    title: 'Halaman Tidak Ditemukan',
    loadComponent: () =>
      import('./pages/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
];
