import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, forkJoin, timer, catchError, filter, switchMap } from 'rxjs';

import {
  ProcessVariable,
  SortDirection,
  Task,
  WorkflowApi,
} from '../../../core/workflow';
import { BpmnViewerComponent } from '../../../shared/bpmn/bpmn-viewer.component';
import { VariablesDialogComponent } from '../../../shared/dialogs/variables-dialog.component';

/**
 * Dettaglio di un processo (ispirato alla homepage originale): mostra il
 * diagramma BPMN insieme alle variabili e ai task storici dell'istanza.
 * Raggiunto da Processi/Storico → "Dettaglio".
 */
@Component({
  selector: 'app-process-detail',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTabsModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatDialogModule,
    BpmnViewerComponent,
  ],
  templateUrl: './process-detail.component.html',
  styleUrl: './process-detail.component.scss',
})
export class ProcessDetailComponent implements OnInit {
  private readonly api = inject(WorkflowApi);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly processId = signal('');
  readonly title = signal('');
  readonly xml = signal('');
  readonly instanceId = signal<string | undefined>(undefined);
  readonly variables = signal<ProcessVariable[]>([]);
  readonly tasks = signal<Task[]>([]);
  /** true dopo il primo caricamento dei task (evita chip di stato prematuro). */
  readonly tasksLoaded = signal(false);
  readonly loadingDiagram = signal(true);

  readonly taskColumns = ['taskName', 'status', 'duration'];

  // --- vista tabellare degli step (client-side: tasks() resta il set completo) ---
  readonly stepStatusFilter = signal('');
  readonly stepNameFilter = signal('');
  readonly stepSort = signal<{ property: string; direction: SortDirection } | null>(null);
  readonly stepPageIndex = signal(0);
  readonly stepPageSize = signal(10);
  readonly autoRefresh = signal(true);

  readonly stepStatusOptions = [
    { value: '', label: 'Tutti' },
    { value: 'ACTIVE', label: 'Correnti' },
    { value: 'COMPLETED', label: 'Completati' },
  ];

  readonly filteredTasks = computed(() => {
    const status = this.stepStatusFilter();
    const name = this.stepNameFilter().toLowerCase();
    return this.tasks().filter(
      (t) =>
        (!status || t.status === status) &&
        (!name || (t.taskName ?? '').toLowerCase().includes(name)),
    );
  });

  readonly sortedTasks = computed(() => {
    const s = this.stepSort();
    const rows = [...this.filteredTasks()];
    if (!s) return rows;
    const dir = s.direction === 'DESC' ? -1 : 1;
    return rows.sort(
      (a, b) =>
        this.cmp(
          (a as Record<string, unknown>)[s.property],
          (b as Record<string, unknown>)[s.property],
        ) * dir,
    );
  });

  readonly pagedTasks = computed(() => {
    const start = this.stepPageIndex() * this.stepPageSize();
    return this.sortedTasks().slice(start, start + this.stepPageSize());
  });

  /** Evidenziazioni per il diagramma: verde=completato, azzurro=corrente. */
  readonly highlights = computed(() =>
    this.tasks()
      .filter((t) => t.taskKey)
      .map((t) => ({ nodeId: t.taskKey as string, status: t.status ?? 'ACTIVE' })),
  );

  /** Stato complessivo dell'istanza (se ci sono task attivi e' in corso).
   *  null finché i task non sono caricati, per non mostrare un chip errato. */
  readonly instanceStatus = computed(() => {
    if (!this.instanceId() || !this.tasksLoaded()) return null;
    return this.tasks().some((t) => t.status === 'ACTIVE') ? 'ACTIVE' : 'COMPLETED';
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('processId') ?? '';
    const name = this.route.snapshot.queryParamMap.get('name');
    const instanceId =
      this.route.snapshot.queryParamMap.get('instanceId') ?? undefined;

    this.processId.set(id);
    this.title.set(name || id);
    this.instanceId.set(instanceId);

    this.api.getProcessXml(id).subscribe({
      next: (xml) => {
        this.xml.set(xml);
        this.loadingDiagram.set(false);
      },
      error: () => this.loadingDiagram.set(false),
    });

    // Variabili e task/stato solo se stiamo guardando una specifica ISTANZA:
    // polling ogni 15s (fermabile) per tenere aggiornato l'avanzamento in corso.
    if (instanceId) {
      timer(0, 15_000)
        .pipe(
          filter(() => this.autoRefresh()),
          switchMap(() =>
            forkJoin({
              tasks: this.api.getProcessHistoryTasks({ instanceId, startIndex: 0, maxSize: 200 }),
              variables: this.api.getVariablesList({ instanceId }),
            }).pipe(
              // un tick fallito (rete) NON deve chiudere lo stream del polling
              catchError(() => EMPTY),
            ),
          ),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe(({ tasks, variables }) => {
          this.tasks.set(tasks.items);
          this.variables.set(variables.items);
          this.tasksLoaded.set(true);
        });
    }
  }

  // --- eventi vista step ---
  applyStepStatus(value: string): void {
    this.stepStatusFilter.set(value);
    this.stepPageIndex.set(0);
  }

  applyStepName(value: string): void {
    this.stepNameFilter.set(value);
    this.stepPageIndex.set(0);
  }

  onStepSort(sort: Sort): void {
    this.stepSort.set(
      sort.direction
        ? { property: sort.active, direction: sort.direction.toUpperCase() as SortDirection }
        : null,
    );
    this.stepPageIndex.set(0);
  }

  onStepPage(e: PageEvent): void {
    this.stepPageIndex.set(e.pageIndex);
    this.stepPageSize.set(e.pageSize);
  }

  toggleAuto(): void {
    this.autoRefresh.update((v) => !v);
  }

  /** Aggiornamento manuale una tantum (indipendente dal toggle auto). */
  refresh(): void {
    const instanceId = this.instanceId();
    if (!instanceId) return;
    forkJoin({
      tasks: this.api.getProcessHistoryTasks({ instanceId, startIndex: 0, maxSize: 200 }),
      variables: this.api.getVariablesList({ instanceId }),
    })
      .pipe(catchError(() => EMPTY))
      .subscribe(({ tasks, variables }) => {
        this.tasks.set(tasks.items);
        this.variables.set(variables.items);
        this.tasksLoaded.set(true);
      });
  }

  openVariables(): void {
    this.dialog.open(VariablesDialogComponent, {
      data: { title: `Variabili · ${this.title()}`, variables: this.variables() },
    });
  }

  /** Ordinamento robusto a null/tipi misti (coerente col BE _sort_key). */
  private cmp(a: unknown, b: unknown): number {
    const ka = this.sortKey(a);
    const kb = this.sortKey(b);
    if (ka[0] !== kb[0]) return ka[0] - kb[0];
    return ka[1] < kb[1] ? -1 : ka[1] > kb[1] ? 1 : 0;
  }

  private sortKey(v: unknown): [number, number | string] {
    if (v === null || v === undefined || v === '') return [0, ''];
    if (typeof v === 'number') return [1, v];
    return [2, String(v).toLowerCase()];
  }

  formatDuration(seconds?: number): string {
    if (!seconds || seconds <= 0) return '—';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m`;
    return `${seconds}s`;
  }
}
