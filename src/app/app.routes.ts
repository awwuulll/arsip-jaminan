import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'loans',
    loadComponent: () =>
      import('./pages/loan-list/loan-list.component').then((m) => m.LoanListComponent),
  },
  {
    path: 'loans/new',
    loadComponent: () =>
      import('./pages/loan-form/loan-form.component').then((m) => m.LoanFormComponent),
  },
  {
    path: 'loans/:id',
    loadComponent: () =>
      import('./pages/loan-detail/loan-detail.component').then((m) => m.LoanDetailComponent),
  },
  {
    path: 'slots',
    loadComponent: () =>
      import('./pages/slot-grid/slot-grid.component').then((m) => m.SlotGridComponent),
  },
  {
    path: 'backup',
    loadComponent: () => import('./pages/backup/backup.component').then((m) => m.BackupComponent),
  },
  {
    path: '**',
    loadComponent: () =>
      import('./pages/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
];
