import { Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { BpmnViewerComponent } from '../bpmn/bpmn-viewer.component';

export interface BpmnViewerData {
  title: string;
  xml: string;
  /** metadati opzionali della definizione (id, versione, data deploy). */
  meta?: {
    processId?: string;
    version?: number;
    deployedAt?: string;
  };
}

/**
 * Dialog che mostra un diagramma BPMN (read-only) con toggle verso l'XML grezzo.
 * Il rendering è delegato a {@link BpmnViewerComponent}.
 */
@Component({
  selector: 'app-bpmn-viewer-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, BpmnViewerComponent],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>

    <mat-dialog-content class="content">
      @if (data.meta) {
        <div class="meta">
          <span><strong>ID:</strong> {{ data.meta.processId || '—' }}</span>
          <span><strong>Versione:</strong> v{{ data.meta.version ?? 1 }}</span>
          <span><strong>Deploy:</strong> {{ data.meta.deployedAt || '—' }}</span>
        </div>
      }
      <div class="header">
        <span class="spacer"></span>
        <button mat-button (click)="toggleXml()">
          <mat-icon>{{ showXml() ? 'schema' : 'code' }}</mat-icon>
          {{ showXml() ? 'Diagramma' : 'XML' }}
        </button>
      </div>

      @if (showXml()) {
        <pre class="xml">{{ data.xml }}</pre>
      } @else {
        <div class="viewer">
          <app-bpmn-viewer [xml]="data.xml" />
        </div>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="copy()">
        <mat-icon>content_copy</mat-icon> Copia XML
      </button>
      <button mat-flat-button color="primary" mat-dialog-close>Chiudi</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .content {
        width: 72vw;
        max-width: 900px;
      }
      .meta {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        font-size: 0.8rem;
        color: rgba(0, 0, 0, 0.65);
        margin-bottom: 8px;
      }
      .header {
        display: flex;
        align-items: center;
        margin-bottom: 8px;
      }
      .spacer {
        flex: 1 1 auto;
      }
      .viewer {
        height: 60vh;
        border: 1px solid rgba(0, 0, 0, 0.12);
        border-radius: 4px;
        overflow: hidden;
      }
      .xml {
        height: 60vh;
        overflow: auto;
        background: #f5f5f5;
        padding: 12px;
        border-radius: 4px;
        font-size: 0.8rem;
        white-space: pre-wrap;
        word-break: break-word;
      }
    `,
  ],
})
export class BpmnViewerDialogComponent {
  readonly data = inject<BpmnViewerData>(MAT_DIALOG_DATA);
  readonly showXml = signal(false);

  toggleXml(): void {
    this.showXml.update((v) => !v);
  }

  copy(): void {
    navigator.clipboard?.writeText(this.data.xml);
  }
}
