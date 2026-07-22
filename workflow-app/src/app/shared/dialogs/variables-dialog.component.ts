import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';

import { ProcessVariable } from '../../core/workflow';

export interface VariablesDialogData {
  title: string;
  variables: ProcessVariable[];
}

/** Mostra le variabili di un'istanza di processo in una tabella. */
@Component({
  selector: 'app-variables-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatTableModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      @if (data.variables.length) {
        <table mat-table [dataSource]="data.variables" class="vars">
          <ng-container matColumnDef="varName">
            <th mat-header-cell *matHeaderCellDef>Nome</th>
            <td mat-cell *matCellDef="let v">{{ v.varName }}</td>
          </ng-container>
          <ng-container matColumnDef="varValue">
            <th mat-header-cell *matHeaderCellDef>Valore</th>
            <td mat-cell *matCellDef="let v">{{ v.varValue }}</td>
          </ng-container>
          <ng-container matColumnDef="type">
            <th mat-header-cell *matHeaderCellDef>Tipo</th>
            <td mat-cell *matCellDef="let v">{{ v.type || '—' }}</td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let row; columns: columns"></tr>
        </table>
      } @else {
        <p>Nessuna variabile per questa istanza.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button color="primary" mat-dialog-close>Chiudi</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .vars {
        width: 100%;
        min-width: 360px;
      }
    `,
  ],
})
export class VariablesDialogComponent {
  readonly data = inject<VariablesDialogData>(MAT_DIALOG_DATA);
  readonly columns = ['varName', 'varValue', 'type'];
}
