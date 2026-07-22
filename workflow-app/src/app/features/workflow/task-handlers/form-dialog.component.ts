import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatButtonModule } from '@angular/material/button';

/** Definizione di un campo form (da camunda:formField del nodo BPMN). */
export interface FormFieldDef {
  id: string;
  label: string;
  /** string | long | boolean | date (dal BPMN). */
  type: string;
  defaultValue?: string;
}

export interface FormDialogData {
  title: string;
  fields: FormFieldDef[];
}

/**
 * Dialog generato dinamicamente dai `camunda:formField` di uno UserTask
 * (handler "form", scenario C). Alla conferma restituisce le variabili tipizzate
 * con cui completare il task; Annulla restituisce `null`.
 */
@Component({
  selector: 'app-form-dialog',
  standalone: true,
  imports: [
    FormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatCheckboxModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content class="content">
      @for (f of data.fields; track f.id) {
        @if (f.type === 'boolean') {
          <mat-checkbox
            [ngModel]="$any(values()[f.id])"
            (ngModelChange)="set(f.id, $event)"
          >
            {{ f.label || f.id }}
          </mat-checkbox>
        } @else if (f.type === 'long') {
          <mat-form-field appearance="outline">
            <mat-label>{{ f.label || f.id }}</mat-label>
            <input
              matInput
              type="number"
              [ngModel]="$any(values()[f.id])"
              (ngModelChange)="set(f.id, $event)"
            />
          </mat-form-field>
        } @else if (f.type === 'date') {
          <mat-form-field appearance="outline">
            <mat-label>{{ f.label || f.id }}</mat-label>
            <input
              matInput
              type="date"
              [ngModel]="$any(values()[f.id])"
              (ngModelChange)="set(f.id, $event)"
            />
          </mat-form-field>
        } @else {
          <mat-form-field appearance="outline">
            <mat-label>{{ f.label || f.id }}</mat-label>
            <input
              matInput
              [ngModel]="$any(values()[f.id])"
              (ngModelChange)="set(f.id, $event)"
            />
          </mat-form-field>
        }
      }
      @if (!data.fields.length) {
        <p>Nessun campo definito per questo task.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="null">Annulla</button>
      <button mat-flat-button color="primary" [mat-dialog-close]="result()">
        Completa
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .content {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 360px;
      }
    `,
  ],
})
export class FormDialogComponent {
  readonly data = inject<FormDialogData>(MAT_DIALOG_DATA);

  /** valori correnti per campo (inizializzati dai default coerciti per tipo). */
  readonly values = signal<Record<string, unknown>>(
    Object.fromEntries(
      this.data.fields.map((f) => [f.id, coerce(f.type, f.defaultValue)]),
    ),
  );

  set(id: string, value: unknown): void {
    this.values.update((v) => ({ ...v, [id]: value }));
  }

  /** mappa {id: valore tipizzato} con cui completare il task. */
  result(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const f of this.data.fields) {
      out[f.id] = coerce(f.type, this.values()[f.id]);
    }
    return out;
  }
}

/** Coercizione del valore in base al tipo del campo. */
function coerce(type: string, value: unknown): unknown {
  if (type === 'long') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  if (type === 'boolean') {
    return value === true || value === 'true';
  }
  return value == null ? '' : String(value);
}
