import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import {
  ProcessHistory,
  SearchFilters,
  SearchResult,
  SortBy,
  SortDirection,
  User,
  WorkflowApi,
} from '../../../core/workflow';

interface ProcessStat {
  name: string;
  active: number;
  completed: number;
  total: number;
}

/**
 * Dashboard (come la homepage del vecchio applicativo): riepilogo per stato,
 * grafico per processo e — soprattutto — la tabella delle ISTANZE con filtro
 * di stato (Tutte / Attive / Completate, default Attive) e drill-down al
 * dettaglio con lo stato sul diagramma. Le istanze attive stanno QUI, non in
 * uno "storico".
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    MatCardModule,
    MatIconModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatAutocompleteModule,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(WorkflowApi);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  // --- riepilogo / grafico ---
  readonly loading = signal(true);
  readonly stats = signal<ProcessStat[]>([]);
  readonly totalActive = computed(() =>
    this.stats().reduce((sum, s) => sum + s.active, 0),
  );
  readonly totalCompleted = computed(() =>
    this.stats().reduce((sum, s) => sum + s.completed, 0),
  );

  /** Percentuale attive sul totale, per la torta CSS (0 se nessuna istanza). */
  readonly activePct = computed(() => {
    const tot = this.totalActive() + this.totalCompleted();
    return tot > 0 ? Math.round((this.totalActive() / tot) * 100) : 0;
  });
  readonly pieStyle = computed(() => {
    const tot = this.totalActive() + this.totalCompleted();
    if (tot === 0) return 'conic-gradient(var(--pie-empty, #ddd) 0 100%)';
    const p = this.activePct();
    return `conic-gradient(var(--pie-active, #1976d2) 0 ${p}%, var(--pie-completed, #66bb6a) ${p}% 100%)`;
  });

  // --- tabella istanze ---
  readonly statusOptions = [
    { value: 'ACTIVE', label: 'Attive' },
    { value: 'COMPLETED', label: 'Completate' },
    { value: '', label: 'Tutte' },
  ];
  readonly instanceColumns = [
    'processName',
    'status',
    'startedBy',
    'assignee',
    'startTime',
    'duration',
    'actions',
  ];
  readonly statusFilter = signal('ACTIVE');
  readonly nameFilter = signal('');
  /** epoch secondi (0 = nessun filtro). */
  readonly dateFrom = signal(0);
  readonly dateTo = signal(0);
  readonly sortBy = signal<SortBy[]>([{ property: 'startTime', direction: 'DESC' }]);
  readonly instances = signal<ProcessHistory[]>([]);
  readonly total = signal(0);
  readonly loadingInstances = signal(false);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);

  // riassegnazione inline
  readonly userOptions = signal<User[]>([]);
  private readonly userSearch$ = new Subject<string>();

  // ricarica istanze: debounce + switchMap (niente race/flood tra le richieste)
  private readonly reload$ = new Subject<void>();

  ngOnInit(): void {
    // pipeline unica di ricarica istanze: coalesce i cambi rapidi (typing) e
    // annulla la richiesta in volo, così non arrivano risposte fuori ordine.
    this.reload$
      .pipe(
        debounceTime(120),
        tap(() => this.loadingInstances.set(true)),
        switchMap(() =>
          this.api.getHistoryList(this.buildFilters()).pipe(
            catchError(() => {
              this.loadingInstances.set(false);
              return of<SearchResult<ProcessHistory>>({ items: [], totalItemsNum: 0 });
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.instances.set(res.items);
        this.total.set(res.totalItemsNum);
        this.loadingInstances.set(false);
      });

    // autocomplete utenti con debounce (evita una POST per battitura); il
    // catchError evita che un errore chiuda per sempre lo stream.
    this.userSearch$
      .pipe(
        debounceTime(250),
        switchMap((q) => this.api.searchUsers(q).pipe(catchError(() => of<User[]>([])))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((users) => this.userOptions.set(users));

    this.loadChart();
    this.loadInstances();
  }

  private buildFilters(): SearchFilters {
    return {
      startIndex: this.pageIndex() * this.pageSize(),
      maxSize: this.pageSize(),
      status: this.statusFilter() || null,
      name: this.nameFilter() || null,
      dateStart: this.dateFrom() || undefined,
      dateEnd: this.dateTo() || undefined,
      sortBy: this.sortBy(),
    };
  }

  private loadChart(): void {
    this.loading.set(true);
    this.api.groupByProcess().subscribe({
      next: (group) => {
        const stats: ProcessStat[] = Object.entries(group)
          .map(([name, counts]) => {
            const active = counts.ACTIVE ?? 0;
            const completed = counts.COMPLETED ?? 0;
            return { name, active, completed, total: active + completed };
          })
          .filter((s) => s.total > 0);
        this.stats.set(stats);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadInstances(): void {
    this.reload$.next();
  }

  applyStatus(value: string): void {
    this.statusFilter.set(value);
    this.pageIndex.set(0);
    this.loadInstances();
  }

  applyName(value: string): void {
    this.nameFilter.set(value);
    this.pageIndex.set(0);
    this.loadInstances();
  }

  applyDateFrom(value: string): void {
    // parse come mezzanotte LOCALE (coerente con le date mostrate in tabella,
    // rese via toLocaleString); `new Date('YYYY-MM-DD')` sarebbe UTC.
    this.dateFrom.set(value ? Math.floor(new Date(value + 'T00:00:00').getTime() / 1000) : 0);
    this.pageIndex.set(0);
    this.loadInstances();
  }

  applyDateTo(value: string): void {
    // fine giornata LOCALE: 'a' inclusivo dell'intera data scelta.
    this.dateTo.set(value ? Math.floor(new Date(value + 'T23:59:59').getTime() / 1000) : 0);
    this.pageIndex.set(0);
    this.loadInstances();
  }

  onSort(sort: Sort): void {
    this.sortBy.set(
      sort.direction
        ? [{ property: sort.active, direction: sort.direction.toUpperCase() as SortDirection }]
        : [{ property: 'startTime', direction: 'DESC' }],
    );
    this.pageIndex.set(0);
    this.loadInstances();
  }

  onPage(e: PageEvent): void {
    this.pageIndex.set(e.pageIndex);
    this.pageSize.set(e.pageSize);
    this.loadInstances();
  }

  // --- riassegnazione inline ---
  onAssigneeSearch(query: string): void {
    this.userSearch$.next(query);
  }

  assign(row: ProcessHistory, username: string | null): void {
    if (!row.activeTaskId) {
      this.notify('Nessun task attivo da riassegnare');
      return;
    }
    this.api.setAssignee([row.activeTaskId, username]).subscribe({
      next: (msg) => {
        this.notify(msg);
        this.loadInstances();
      },
      error: () => this.notify('Errore durante la riassegnazione'),
    });
  }

  private notify(message: string): void {
    this.snack.open(message, 'OK', { duration: 3000 });
  }

  formatDate(epoch?: number): string {
    if (!epoch) return '—';
    return new Date(epoch * 1000).toLocaleString('it-IT');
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
