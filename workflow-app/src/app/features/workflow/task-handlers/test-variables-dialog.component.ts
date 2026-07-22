import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';

/**
 * Handler di test "test-vars" (porting di `test-variables`): un form minimale con
 * le variabili proposta/test/fase. Alla conferma il dialog restituisce le
 * variabili con cui completare il task.
 *
 * `proposta` è una select (approva/respingi): è la variabile su cui ramifica
 * l'exclusive gateway del processo demo "Valutazione Richiesta".
 */
@Component({
  selector: 'app-test-variables-dialog',
  standalone: true,
  imports: [
    FormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>Completa task — variabili</h2>
    <mat-dialog-content class="content">
      <mat-form-field appearance="outline">
        <mat-label>Proposta</mat-label>
        <mat-select [ngModel]="proposta()" (ngModelChange)="proposta.set($event)">
          <mat-option value="approva">approva</mat-option>
          <mat-option value="respingi">respingi</mat-option>
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Test</mat-label>
        <input matInput [ngModel]="test()" (ngModelChange)="test.set($event)" />
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Fase</mat-label>
        <input matInput [ngModel]="fase()" (ngModelChange)="fase.set($event)" />
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="null">Annulla</button>
      <button mat-flat-button color="primary" [mat-dialog-close]="value()">
        Completa
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .content {
        display: flex;
        flex-direction: column;
        min-width: 340px;
      }
    `,
  ],
})
export class TestVariablesDialogComponent {
  readonly proposta = signal('approva');
  readonly test = signal('');
  readonly fase = signal('');

  value(): Record<string, unknown> {
    return { proposta: this.proposta(), test: this.test(), fase: this.fase() };
  }
}
