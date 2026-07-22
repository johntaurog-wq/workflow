import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTabsModule } from '@angular/material/tabs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatCardModule } from '@angular/material/card';
import { MatBadgeModule } from '@angular/material/badge';
import { MatSnackBar } from '@angular/material/snack-bar';

import {
  CandidateListKind,
  SearchFilters,
  SortBy,
  SortDirection,
  Task,
  WorkflowApi,
} from '../../../core/workflow';
import { TaskExecutionService } from '../task-handlers/task-execution.service';

interface TaskTab {
  label: string;
  /** 'my' = i miei task; gli altri sono liste candidati. */
  kind: 'my' | CandidateListKind;
}

@Component({
  selector: 'app-tasklist',
  standalone: true,
  imports: [
    FormsModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatTabsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatChipsModule,
    MatProgressBarModule,
    MatCardModule,
    MatBadgeModule,
  ],
  templateUrl: './tasklist.component.html',
  styleUrl: './tasklist.component.scss',
})
export class TasklistComponent implements OnInit {
  private readonly api = inject(WorkflowApi);
  private readonly snack = inject(MatSnackBar);
  private readonly exec = inject(TaskExecutionService);

  readonly tabs: TaskTab[] = [
    { label: 'I miei task', kind: 'my' },
    { label: 'Candidati (utente)', kind: 'user' },
    { label: 'Candidati (sito)', kind: 'site' },
    { label: 'Candidati (ruolo)', kind: 'role' },
  ];

  readonly statusOptions = [
    { value: '', label: 'Tutti' },
    { value: 'ACTIVE', label: 'Attivi' },
    { value: 'COMPLETED', label: 'Completati' },
  ];

  readonly columns = [
    'taskName',
    'processKey',
    'created',
    'status',
    'assignee',
    'duration',
    'candidates',
    'actions',
  ];

  // --- stato (signals) ---
  readonly selectedTab = signal(0);
  readonly tasks = signal<Task[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);

  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly statusFilter = signal('');
  readonly nameFilter = signal('');
  readonly processKeyFilter = signal('');
  /** epoch in secondi del filtro "creato dopo" (0 = nessun filtro). */
  readonly dateStartFilter = signal(0);
  readonly sortBy = signal<SortBy[]>([{ property: 'duration', direction: 'DESC' }]);

  /** Contatori per i badge dei tab (my / candidati utente-sito-ruolo). */
  readonly counts = signal<Record<string, number>>({ my: 0, user: 0, site: 0, role: 0 });

  ngOnInit(): void {
    this.load();
    this.loadCounts();
  }

  /** Conteggio da mostrare nel badge di un tab. */
  countFor(tab: TaskTab): number {
    return this.counts()[tab.kind] ?? 0;
  }

  // --- eventi UI ---
  onTab(index: number): void {
    this.selectedTab.set(index);
    this.pageIndex.set(0);
    this.load();
  }

  onPage(e: PageEvent): void {
    this.pageIndex.set(e.pageIndex);
    this.pageSize.set(e.pageSize);
    this.load();
  }

  applyStatus(value: string): void {
    this.statusFilter.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  applyName(value: string): void {
    this.nameFilter.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  applyProcessKey(value: string): void {
    this.processKeyFilter.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  /** Riceve la data dal `<input type="date">` (YYYY-MM-DD) e la converte in epoch s.
   *  Mezzanotte LOCALE (coerente con la colonna "Creato" resa in ora locale). */
  applyDate(value: string): void {
    const epoch = value ? Math.floor(new Date(value + 'T00:00:00').getTime() / 1000) : 0;
    this.dateStartFilter.set(Number.isFinite(epoch) ? epoch : 0);
    this.pageIndex.set(0);
    this.load();
  }

  /** Ordinamento server-side: mappa la colonna Material su `sortBy`. */
  onSort(sort: Sort): void {
    this.sortBy.set(
      sort.direction
        ? [{ property: sort.active, direction: sort.direction.toUpperCase() as SortDirection }]
        : [{ property: 'duration', direction: 'DESC' }],
    );
    this.pageIndex.set(0);
    this.load();
  }

  // --- caricamento dati ---
  private load(): void {
    this.loading.set(true);
    const filters: SearchFilters = {
      startIndex: this.pageIndex() * this.pageSize(),
      maxSize: this.pageSize(),
      status: this.statusFilter() || null,
      taskName: this.nameFilter() || null,
      processKey: this.processKeyFilter() || null,
      dateStart: this.dateStartFilter() || undefined,
      sortBy: this.sortBy(),
    };

    const tab = this.tabs[this.selectedTab()];
    const source$ =
      tab.kind === 'my'
        ? this.api.getMyTaskList(filters)
        : this.api.getCandidateTaskList(tab.kind, filters);

    source$.subscribe({
      next: (res) => {
        this.tasks.set(res.items);
        this.total.set(res.totalItemsNum);
        this.loading.set(false);
      },
      error: () => {
        this.tasks.set([]);
        this.total.set(0);
        this.loading.set(false);
        this.notify('Errore nel caricamento dei task');
      },
    });
  }

  /** Carica i conteggi dei tab (my task + candidati utente/sito/ruolo). */
  private loadCounts(): void {
    const n = (v: number | string): number => {
      const x = typeof v === 'number' ? v : parseInt(v, 10);
      return Number.isFinite(x) ? x : 0;
    };
    this.api.getCandidatesCount().subscribe((c) =>
      this.counts.update((cur) => ({
        ...cur,
        user: n(c.userItems),
        site: n(c.siteItems),
        role: n(c.roleItems),
      })),
    );
    this.api.getMyTaskList({ startIndex: 0, maxSize: 1 }).subscribe((r) =>
      this.counts.update((cur) => ({ ...cur, my: r.totalItemsNum })),
    );
  }

  /** Ricarica lista corrente + contatori (dopo un'azione che muta i task). */
  private reload(): void {
    this.load();
    this.loadCounts();
  }

  // --- azioni sui task ---
  claim(task: Task): void {
    this.api.claimTask(task.taskId).subscribe({
      next: (msg) => {
        this.notify(msg);
        this.reload();
      },
      error: () => this.notify('Errore durante la presa in carico'),
    });
  }

  /**
   * "Esegui" il task: fa dispatch all'handler registrato per il suo `kind`
   * (`typeOf[0]`). L'handler può aprire un form/una selezione e restituisce le
   * variabili con cui completare il task. Se per quel kind non c'è handler, il
   * task è pensato per essere eseguito ALTROVE (dall'app ospite).
   */
  execute(task: Task): void {
    this.exec
      .execute(task)
      .then((res) => {
        if (res.message) this.notify(res.message);
        if (res.completed) this.reload();
      })
      .catch(() => this.notify("Errore durante l'esecuzione del task"));
  }

  /** Completamento "debug": forza la chiusura del task senza dati. */
  completeDebug(task: Task): void {
    this.api.completeTask(task.taskId, {}).subscribe({
      next: (msg) => {
        this.notify(msg);
        this.reload();
      },
      error: () => this.notify('Errore durante il completamento'),
    });
  }

  refuse(task: Task): void {
    if (!this.canRefuse(task)) {
      this.notify('Nessun altro candidato per questo task');
      return;
    }
    this.api.setAssignee([task.taskId, null]).subscribe({
      next: (msg) => {
        this.notify(msg);
        this.reload();
      },
      error: () => this.notify('Errore durante il rifiuto'),
    });
  }

  canRefuse(task: Task): boolean {
    return (
      (task.taskCandidateUsers?.length ?? 0) > 0 ||
      (task.taskGroupUsers?.length ?? 0) > 0
    );
  }

  // --- helpers di presentazione ---
  /** Formatta un epoch (secondi) in data locale breve; '—' se assente. */
  formatDate(epoch?: number): string {
    if (!epoch) return '—';
    return new Date(epoch * 1000).toLocaleDateString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  formatDuration(seconds?: number): string {
    if (!seconds || seconds <= 0) return '—';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m`;
    return `${seconds}s`;
  }

  private notify(message: string): void {
    this.snack.open(message, 'OK', { duration: 3000 });
  }
}
