import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/list/list-page').then((m) => m.ListPage),
  },
  {
    path: 'admin',
    loadComponent: () => import('./pages/admin/admin-page').then((m) => m.AdminPage),
  },
  { path: '**', redirectTo: '' },
];
