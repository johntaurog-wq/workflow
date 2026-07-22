import { Component, inject, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';

import { UploadResult, WorkflowApi } from '../../../core/workflow';

/**
 * Carica un file .bpmn (porting di upload-np).
 * Consuma `WorkflowApi.uploadProcess`; in mock conferma sempre l'upload.
 */
@Component({
  selector: 'app-upload-process',
  standalone: true,
  imports: [MatCardModule, MatButtonModule, MatIconModule, MatProgressBarModule],
  template: `
    <mat-card class="upload-card">
      <mat-card-header>
        <mat-card-title>Carica processo</mat-card-title>
        <mat-card-subtitle>Importa un diagramma BPMN (.bpmn)</mat-card-subtitle>
      </mat-card-header>

      @if (uploading()) {
        <mat-progress-bar mode="indeterminate" />
      }

      <mat-card-content>
        <div
          class="dropzone"
          (click)="fileInput.click()"
          (keyup.enter)="fileInput.click()"
          tabindex="0"
          role="button"
        >
          <mat-icon>cloud_upload</mat-icon>
          <p>{{ file()?.name || 'Seleziona o trascina un file .bpmn' }}</p>
        </div>
        <input
          #fileInput
          type="file"
          accept=".bpmn,.xml,text/xml"
          hidden
          (change)="onSelect($event)"
        />

        @if (result(); as r) {
          <div class="result" [class.ok]="r.ok" [class.ko]="!r.ok">
            <mat-icon>{{ r.ok ? 'check_circle' : 'error' }}</mat-icon>
            <span>{{ r.message || (r.ok ? 'Upload completato' : 'Upload fallito') }}</span>
          </div>
        }
      </mat-card-content>

      <mat-card-actions align="end">
        <button mat-button [disabled]="!file()" (click)="clear()">Pulisci</button>
        <button
          mat-flat-button
          color="primary"
          [disabled]="!file() || uploading()"
          (click)="upload()"
        >
          <mat-icon>file_upload</mat-icon> Carica
        </button>
      </mat-card-actions>
    </mat-card>
  `,
  styles: [
    `
      .upload-card {
        max-width: 560px;
        margin: 24px auto;
      }
      .dropzone {
        border: 2px dashed rgba(0, 0, 0, 0.2);
        border-radius: 8px;
        padding: 40px 16px;
        text-align: center;
        cursor: pointer;
        color: rgba(0, 0, 0, 0.6);
        transition: border-color 0.2s;
      }
      .dropzone:hover,
      .dropzone:focus {
        border-color: #1976d2;
        outline: none;
      }
      .dropzone mat-icon {
        font-size: 48px;
        height: 48px;
        width: 48px;
        color: rgba(0, 0, 0, 0.3);
      }
      .result {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 16px;
        padding: 12px;
        border-radius: 4px;
      }
      .result.ok {
        background: #e6f4ea;
        color: #1e7e34;
      }
      .result.ko {
        background: #fdecea;
        color: #c62828;
      }
    `,
  ],
})
export class UploadProcessComponent {
  private readonly api = inject(WorkflowApi);
  private readonly snack = inject(MatSnackBar);

  readonly file = signal<File | null>(null);
  readonly uploading = signal(false);
  readonly result = signal<UploadResult | null>(null);

  onSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files?.[0] ?? null);
    this.result.set(null);
  }

  clear(): void {
    this.file.set(null);
    this.result.set(null);
  }

  upload(): void {
    const f = this.file();
    if (!f) return;
    this.uploading.set(true);
    this.api.uploadProcess(f).subscribe({
      next: (res) => {
        this.uploading.set(false);
        this.result.set(res);
        this.snack.open(res.message || 'Upload completato', 'OK', {
          duration: 3000,
        });
      },
      error: () => {
        this.uploading.set(false);
        this.result.set({ ok: false, message: 'Errore durante il caricamento' });
      },
    });
  }
}
