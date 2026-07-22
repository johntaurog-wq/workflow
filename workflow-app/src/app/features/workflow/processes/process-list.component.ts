import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatCardModule } from '@angular/material/card';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import {
  Process,
  SearchFilters,
  SortBy,
  SortDirection,
  WorkflowApi,
} from '../../../core/workflow';
import { ConfirmDialogComponent } from '../../../shared/dialogs/confirm-dialog.component';
import { BpmnViewerDialogComponent } from '../../../shared/dialogs/bpmn-viewer-dialog.component';
import { BpmnEditorDialogComponent } from '../../../shared/bpmn/bpmn-editor-dialog.component';
import { StartVariablesDialogComponent } from '../../../shared/dialogs/start-variables-dialog.component';

/**
 * Catalogo delle definizioni di processo (porting di list-ap): i tipi di
 * processo deployati che si possono avviare, visualizzare ed eliminare.
 * Le ISTANZE (attive/completate) stanno nella Dashboard, non qui.
 */
@Component({
  selector: 'app-process-list',
  standalone: true,
  imports: [
    FormsModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
    MatCardModule,
    MatDialogModule,
  ],
  templateUrl: './process-list.component.html',
  styleUrl: './process-list.component.scss',
})
export class ProcessListComponent implements OnInit {
  private readonly api = inject(WorkflowApi);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);

  readonly columns = ['processName', 'processKey', 'version', 'deployedAt', 'actions'];

  readonly loading = signal(false);
  readonly processes = signal<Process[]>([]);
  readonly total = signal(0);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly keyFilter = signal('');
  readonly versionFilter = signal('');
  readonly sortBy = signal<SortBy[]>([]);

  /** Versione massima per ciascuna processKey nella pagina corrente.
   *  NB: è un hint UI limitato alla pagina; non ha impatto funzionale perché
   *  `StartProcess` avvia comunque la versione più recente lato BE. */
  readonly latestByKey = computed(() => {
    const m: Record<string, number> = {};
    for (const p of this.processes()) {
      const k = p.processKey ?? '';
      const v = p.version ?? 0;
      if (!(k in m) || v > m[k]) m[k] = v;
    }
    return m;
  });

  ngOnInit(): void {
    this.load();
  }

  onPage(e: PageEvent): void {
    this.pageIndex.set(e.pageIndex);
    this.pageSize.set(e.pageSize);
    this.load();
  }

  applyKey(value: string): void {
    this.keyFilter.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  applyVersion(value: string): void {
    this.versionFilter.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  onSort(sort: Sort): void {
    this.sortBy.set(
      sort.direction
        ? [{ property: sort.active, direction: sort.direction.toUpperCase() as SortDirection }]
        : [],
    );
    this.pageIndex.set(0);
    this.load();
  }

  /** false se esiste una versione più recente della stessa key (non avviabile). */
  isStartable(process: Process): boolean {
    const latest = this.latestByKey()[process.processKey ?? ''];
    return latest === undefined || (process.version ?? 0) >= latest;
  }

  /** epoch (s) → data breve; '—' se assente. */
  formatDate(epoch?: number): string {
    if (!epoch) return '—';
    return new Date(epoch * 1000).toLocaleDateString('it-IT');
  }

  private load(): void {
    this.loading.set(true);
    const filters: SearchFilters = {
      startIndex: this.pageIndex() * this.pageSize(),
      maxSize: this.pageSize(),
      processKey: this.keyFilter() || null,
      version: this.versionFilter() || undefined,
      sortBy: this.sortBy(),
    };
    this.api.getProcessesList(filters).subscribe({
      next: (res) => {
        this.processes.set(res.items);
        this.total.set(res.totalItemsNum);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.processes.set([]);
        this.total.set(0);
        this.notify('Errore nel caricamento dei processi');
      },
    });
  }

  // --- azioni ---
  viewXml(process: Process): void {
    this.api.getProcessXml(process.processId).subscribe({
      next: (xml) =>
        this.dialog.open(BpmnViewerDialogComponent, {
          maxWidth: '95vw',
          data: {
            title: `BPMN · ${process.processName || process.processId}`,
            xml,
            meta: {
              processId: process.processId,
              version: process.version,
              deployedAt: this.formatDate(process['deployedAt'] as number | undefined),
            },
          },
        }),
      error: () => this.notify("Errore nel recupero dell'XML"),
    });
  }

  /**
   * Apre il processo nel modeler; alla conferma ricarica l'XML modificato
   * (il backend incrementa la versione della stessa processKey).
   */
  editProcess(process: Process): void {
    this.api.getProcessXml(process.processId).subscribe({
      next: (xml) => {
        const ref = this.dialog.open(BpmnEditorDialogComponent, {
          maxWidth: '95vw',
          data: {
            title: `Modifica · ${process.processName || process.processKey} (v${process.version ?? 1})`,
            xml,
          },
        });
        ref.afterClosed().subscribe((newXml?: string) => {
          if (!newXml) return;
          const file = new File([newXml], 'process.bpmn', { type: 'text/xml' });
          this.api.uploadProcess(file).subscribe({
            next: (res) => {
              this.notify(res.message || 'Nuova versione pubblicata');
              this.load();
            },
            error: () => this.notify('Errore durante la pubblicazione'),
          });
        });
      },
      error: () => this.notify("Errore nel recupero dell'XML"),
    });
  }

  start(process: Process): void {
    const processKey = process.processKey;
    if (!processKey) {
      this.notify('Processo senza chiave: impossibile avviarlo');
      return;
    }
    const ref = this.dialog.open(StartVariablesDialogComponent, {
      data: { processName: process.processName || processKey },
    });
    ref.afterClosed().subscribe((vars?: Record<string, unknown>) => {
      if (!vars) return; // avvio annullato
      this.api
        .startProcess({ processKey, startVariables: vars })
        .subscribe({
          next: (msg) => {
            this.notify(msg);
            this.load();
          },
          error: () => this.notify("Errore durante l'avvio del processo"),
        });
    });
  }

  confirmDelete(process: Process): void {
    const ref = this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Elimina processo',
        message: `Eliminare la definizione "${process.processName || process.processId}" e le sue istanze?`,
        confirmLabel: 'Elimina',
        danger: true,
      },
    });
    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.api.deleteProcess(process.processId).subscribe({
          next: (msg) => {
            this.notify(msg);
            this.load();
          },
          error: () => this.notify("Errore durante l'eliminazione"),
        });
      }
    });
  }

  private notify(message: string): void {
    this.snack.open(message, 'OK', { duration: 3000 });
  }
}
