import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MatIconModule } from '@angular/material/icon';

import { Patient } from '../../../core/workflow';

export interface SelectPatientData {
  patients: Patient[];
}

/**
 * Handler di test "select-patient" (porting di `selectpatient`): mostra la lista
 * pazienti; alla selezione restituisce il paziente scelto. L'handler poi ricava
 * l'`encounterId` e completa il task.
 */
@Component({
  selector: 'app-select-patient-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatTableModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>Seleziona paziente</h2>
    <mat-dialog-content>
      @if (data.patients.length) {
        <table mat-table [dataSource]="data.patients" class="patients">
          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>Paziente</th>
            <td mat-cell *matCellDef="let p">{{ p.surname }} {{ p.name }}</td>
          </ng-container>
          <ng-container matColumnDef="code">
            <th mat-header-cell *matHeaderCellDef>Codice</th>
            <td mat-cell *matCellDef="let p">{{ p.patientCentralCode || p.patientId }}</td>
          </ng-container>
          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Stato</th>
            <td mat-cell *matCellDef="let p">{{ p.status || '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="action">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let p" class="action">
              <button mat-flat-button color="primary" [mat-dialog-close]="p">
                Scegli
              </button>
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let row; columns: columns"></tr>
        </table>
      } @else {
        <p>Nessun paziente disponibile.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="null">Annulla</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .patients {
        width: 100%;
        min-width: 520px;
      }
      .action {
        text-align: right;
      }
    `,
  ],
})
export class SelectPatientDialogComponent {
  readonly data = inject<SelectPatientData>(MAT_DIALOG_DATA);
  readonly columns = ['name', 'code', 'status', 'action'];
}
