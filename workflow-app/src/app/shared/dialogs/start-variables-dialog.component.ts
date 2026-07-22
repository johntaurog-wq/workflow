import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

type VarType = 'String' | 'Number' | 'Boolean';

interface VarRow {
  name: string;
  type: VarType;
  value: string;
}

export interface StartVariablesData {
  processName: string;
}

/**
 * Dialog di avvio processo con variabili iniziali (roadmap #20): righe
 * nome/tipo/valore, opzionali. Alla conferma restituisce le variabili tipizzate
 * (`Record<string, unknown>`, anche vuoto = avvio senza variabili); Annulla
 * restituisce `undefined` (avvio annullato).
 *
 * Le variabili impostate qui finiscono nell'istanza e possono pilotare i gateway
 * (es. `proposta` nel processo demo "Valutazione Richiesta").
 */
@Component({
  selector: 'app-start-variables-dialog',
  standalone: true,
  imports: [
    FormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
  ],
  template: `
    <h2 mat-dialog-title>Avvia «{{ data.processName }}»</h2>
    <mat-dialog-content class="content">
      <p class="hint">
        Variabili iniziali dell'istanza (facoltative). Pilotano i gateway del
        processo — es. <code>proposta</code> = <code>approva</code>.
      </p>

      @if (rows().length) {
        @for (row of rows(); track $index) {
          <div class="row">
            <mat-form-field appearance="outline" class="f-name">
              <mat-label>Nome</mat-label>
              <input matInput [(ngModel)]="row.name" list="wf-start-var-names" />
            </mat-form-field>
            <mat-form-field appearance="outline" class="f-type">
              <mat-label>Tipo</mat-label>
              <mat-select [(ngModel)]="row.type">
                <mat-option value="String">String</mat-option>
                <mat-option value="Number">Number</mat-option>
                <mat-option value="Boolean">Boolean</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" class="f-value">
              <mat-label>Valore</mat-label>
              @if (row.type === 'Boolean') {
                <mat-select [(ngModel)]="row.value">
                  <mat-option value="true">true</mat-option>
                  <mat-option value="false">false</mat-option>
                </mat-select>
              } @else if (row.type === 'Number') {
                <input matInput type="number" [(ngModel)]="row.value" />
              } @else {
                <input matInput [(ngModel)]="row.value" />
              }
            </mat-form-field>
            <button
              mat-icon-button
              class="f-remove"
              matTooltip="Rimuovi"
              (click)="removeRow($index)"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>
        }
      } @else {
        <p class="empty">Nessuna variabile — il processo parte senza.</p>
      }

      <button mat-stroked-button class="add" (click)="addRow()">
        <mat-icon>add</mat-icon> Aggiungi variabile
      </button>

      <datalist id="wf-start-var-names">
        @for (name of suggestions; track name) {
          <option [value]="name"></option>
        }
      </datalist>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Annulla</button>
      <button mat-flat-button color="primary" (click)="start()">
        <mat-icon>play_arrow</mat-icon> Avvia
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .content {
        min-width: 520px;
      }
      .hint {
        margin: 0 0 12px;
        font-size: 0.82rem;
        color: rgba(0, 0, 0, 0.6);
      }
      .hint code {
        background: rgba(0, 0, 0, 0.06);
        padding: 0 4px;
        border-radius: 3px;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .f-name {
        flex: 1 1 auto;
      }
      .f-type {
        width: 120px;
        flex: 0 0 120px;
      }
      .f-value {
        width: 150px;
        flex: 0 0 150px;
      }
      .f-remove {
        flex: 0 0 auto;
        margin-bottom: 18px;
      }
      .empty {
        color: rgba(0, 0, 0, 0.45);
        margin: 4px 0 12px;
      }
      .add {
        margin-top: 4px;
      }
    `,
  ],
})
export class StartVariablesDialogComponent {
  readonly data = inject<StartVariablesData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<StartVariablesDialogComponent>);

  readonly rows = signal<VarRow[]>([]);
  readonly suggestions = ['proposta', 'priority', 'reparto', 'approved', 'amount'];

  addRow(): void {
    this.rows.update((r) => [...r, { name: '', type: 'String', value: '' }]);
  }

  removeRow(index: number): void {
    this.rows.update((r) => r.filter((_, i) => i !== index));
  }

  cancel(): void {
    this.ref.close(undefined);
  }

  start(): void {
    const vars: Record<string, unknown> = {};
    for (const row of this.rows()) {
      const name = row.name.trim();
      if (!name) continue;
      vars[name] = this.coerce(row);
    }
    this.ref.close(vars);
  }

  private coerce(row: VarRow): unknown {
    if (row.type === 'Number') {
      const n = Number(row.value);
      return Number.isFinite(n) ? n : 0;
    }
    if (row.type === 'Boolean') {
      return row.value === 'true';
    }
    return row.value;
  }
}
