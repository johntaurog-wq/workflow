import { Routes } from '@angular/router';

import { ShellComponent } from './layout/shell/shell.component';

export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        title: 'Dashboard · Workflow',
        loadComponent: () =>
          import('./features/workflow/dashboard/dashboard.component').then(
            (m) => m.DashboardComponent,
          ),
      },
      {
        path: 'tasks',
        title: 'Task · Workflow',
        loadComponent: () =>
          import('./features/workflow/tasklist/tasklist.component').then(
            (m) => m.TasklistComponent,
          ),
      },
      {
        path: 'processes',
        title: 'Processi · Workflow',
        loadComponent: () =>
          import('./features/workflow/processes/process-list.component').then(
            (m) => m.ProcessListComponent,
          ),
      },
      {
        path: 'processes/:processId',
        title: 'Dettaglio processo · Workflow',
        loadComponent: () =>
          import(
            './features/workflow/process-detail/process-detail.component'
          ).then((m) => m.ProcessDetailComponent),
      },
      {
        path: 'create',
        title: 'Crea processo · Workflow',
        loadComponent: () =>
          import('./features/workflow/create/create-process.component').then(
            (m) => m.CreateProcessComponent,
          ),
      },
      {
        path: 'upload',
        title: 'Carica processo · Workflow',
        loadComponent: () =>
          import('./features/workflow/upload/upload-process.component').then(
            (m) => m.UploadProcessComponent,
          ),
      },
      { path: '**', redirectTo: 'dashboard' },
    ],
  },
];
