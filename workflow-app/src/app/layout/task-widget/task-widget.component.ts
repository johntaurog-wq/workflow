import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatBadgeModule } from '@angular/material/badge';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDividerModule } from '@angular/material/divider';
import { MatSnackBar } from '@angular/material/snack-bar';
import { switchMap, timer } from 'rxjs';

import { Task, WorkflowApi } from '../../core/workflow';
import { TaskExecutionService } from '../../features/workflow/task-handlers/task-execution.service';

/**
 * Widget "task rapidi" nella toolbar (porting di tl-lite): un badge con il numero
 * dei miei task attivi, aggiornato in polling; il menu mostra i task con azione
 * "Esegui" inline e un link a tutta la lista.
 */
@Component({
  selector: 'app-task-widget',
  standalone: true,
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatBadgeModule,
    MatMenuModule,
    MatTooltipModule,
    MatDividerModule,
  ],
  template: `
    <button
      mat-icon-button
      [matMenuTriggerFor]="menu"
      (menuOpened)="refresh()"
      matTooltip="I miei task"
      [matBadge]="count()"
      [matBadgeHidden]="count() === 0"
      matBadgeColor="warn"
      matBadgeSize="small"
      aria-label="I miei task"
    >
      <mat-icon>task_alt</mat-icon>
    </button>

    <mat-menu #menu="matMenu" class="task-widget-menu">
      <div class="tw-panel" (click)="$event.stopPropagation()">
        <div class="tw-header">
          I miei task <span class="tw-count">{{ count() }}</span>
        </div>

        @if (tasks().length) {
          @for (t of tasks(); track t.taskId) {
            <div class="tw-row">
              <div class="tw-info">
                <div class="tw-name">{{ t.taskName }}</div>
                <div class="tw-proc">{{ t.processKey || '—' }}</div>
              </div>
              <button
                mat-icon-button
                color="primary"
                [matTooltip]="'Esegui (' + (t.typeOf[0] || 'manual') + ')'"
                (click)="execute(t)"
              >
                <mat-icon>play_circle</mat-icon>
              </button>
            </div>
          }
        } @else {
          <div class="tw-empty">Nessun task assegnato.</div>
        }
      </div>
      <mat-divider />
      <a mat-menu-item routerLink="/tasks">
        <mat-icon>list</mat-icon> Vedi tutti i task
      </a>
    </mat-menu>
  `,
  styles: [
    `
      .tw-panel {
        min-width: 300px;
        max-width: 360px;
        max-height: 50vh;
        overflow-y: auto;
      }
      .tw-header {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
        padding: 10px 14px;
        color: rgba(0, 0, 0, 0.7);
      }
      .tw-count {
        background: #d32f2f;
        color: #fff;
        border-radius: 10px;
        font-size: 0.72rem;
        padding: 1px 8px;
      }
      .tw-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 8px 4px 14px;
        border-top: 1px solid rgba(0, 0, 0, 0.06);
      }
      .tw-info {
        flex: 1 1 auto;
        min-width: 0;
      }
      .tw-name {
        font-size: 0.9rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .tw-proc {
        font-size: 0.75rem;
        color: rgba(0, 0, 0, 0.5);
      }
      .tw-empty {
        padding: 16px 14px;
        color: rgba(0, 0, 0, 0.45);
      }
    `,
  ],
})
export class TaskWidgetComponent implements OnInit {
  private readonly api = inject(WorkflowApi);
  private readonly exec = inject(TaskExecutionService);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly tasks = signal<Task[]>([]);
  readonly count = signal(0);

  ngOnInit(): void {
    // polling ogni 60s per tenere aggiornato il badge anche su altre schermate
    timer(0, 60_000)
      .pipe(
        switchMap(() => this.api.getMyTaskList({ startIndex: 0, maxSize: 8 })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.tasks.set(res.items);
          this.count.set(res.totalItemsNum);
        },
        error: () => {
          /* rete assente: lascia i valori correnti */
        },
      });
  }

  /** Ricarica su richiesta (apertura menu / dopo un'azione). */
  refresh(): void {
    this.api.getMyTaskList({ startIndex: 0, maxSize: 8 }).subscribe((res) => {
      this.tasks.set(res.items);
      this.count.set(res.totalItemsNum);
    });
  }

  execute(task: Task): void {
    this.exec
      .execute(task)
      .then((res) => {
        if (res.message) this.snack.open(res.message, 'OK', { duration: 3000 });
        if (res.completed) this.refresh();
      })
      .catch(() =>
        this.snack.open("Errore durante l'esecuzione", 'OK', { duration: 3000 }),
      );
  }
}
