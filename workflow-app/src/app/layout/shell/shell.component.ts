import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

import { TaskWidgetComponent } from '../task-widget/task-widget.component';
import { environment } from '../../../environments/environment';
import { WorkflowApi } from '../../core/workflow';
import {
  setGroupSearch,
  setUserSearch,
  setWorkflowRegistry,
} from '../../shared/bpmn/custom-module/workflow-registry';
import { registerTestTaskHandlers } from '../../features/workflow/task-handlers/test-handlers';

interface MenuItem {
  label: string;
  icon: string;
  path: string;
}

/**
 * Shell applicativa: toolbar + sidenav con menu di navigazione.
 *
 * Sostituisce i concetti `PageDef` + menu del vecchio framework legacy con
 * il Router di Angular: ogni voce è una route figlia (vedi app.routes.ts).
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    TaskWidgetComponent,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent implements OnInit {
  private readonly api = inject(WorkflowApi);

  readonly opened = signal(true);

  /** Badge sorgente dati: 'mock' o 'api' a seconda di environment.useMock. */
  readonly dataMode = environment.useMock ? 'mock' : 'api';

  readonly menu: MenuItem[] = [
    { label: 'Dashboard', icon: 'dashboard', path: 'dashboard' },
    { label: 'Task', icon: 'task_alt', path: 'tasks' },
    { label: 'Processi', icon: 'account_tree', path: 'processes' },
    { label: 'Crea processo', icon: 'dashboard_customize', path: 'create' },
    { label: 'Carica processo', icon: 'file_upload', path: 'upload' },
  ];

  ngOnInit(): void {
    // Registra gli handler di test per l'esecuzione dei task (ex activity legacy).
    registerTestTaskHandlers();

    // Popola una volta sola il registry letto dal properties panel BPMN
    // (microservizi, listener, ricerca utenti e gruppi): serve sia all'editor
    // "Crea processo" sia al dialog "Modifica processo" aperto da Processi.
    forkJoin({
      microservices: this.api.getMicroservices(),
      listeners: this.api.getListeners(),
    }).subscribe({
      next: (data) => setWorkflowRegistry(data),
      error: () => {
        /* il pannello funziona comunque senza opzioni precaricate */
      },
    });
    setUserSearch((query) => firstValueFrom(this.api.searchUsers(query)));
    setGroupSearch((query) => firstValueFrom(this.api.searchGroups(query)));
  }

  toggle(): void {
    this.opened.update((v) => !v);
  }
}
