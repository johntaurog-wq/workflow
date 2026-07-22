import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';

import Modeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule,
} from 'bpmn-js-properties-panel';

import { customModdleDescriptor, customModelerModule } from './custom-module';

export interface BpmnEditorData {
  title: string;
  xml: string;
}

/**
 * Editor BPMN in dialog per modificare un processo GIÀ deployato e ripubblicarlo
 * come nuova versione (porting dell'EditDialog di list-ap).
 *
 * Alla conferma restituisce l'XML aggiornato: chi lo apre si occupa di caricarlo
 * (`uploadProcess`), e il backend incrementa la versione della stessa processKey.
 */
@Component({
  selector: 'app-bpmn-editor-dialog',
  standalone: true,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>

    <mat-dialog-content class="content">
      <div class="toolbar">
        <button mat-icon-button matTooltip="Zoom +" (click)="zoomIn()">
          <mat-icon>zoom_in</mat-icon>
        </button>
        <button mat-icon-button matTooltip="Zoom −" (click)="zoomOut()">
          <mat-icon>zoom_out</mat-icon>
        </button>
        <button mat-icon-button matTooltip="Adatta alla vista" (click)="fit()">
          <mat-icon>fit_screen</mat-icon>
        </button>
        <span class="spacer"></span>
        <span class="hint">Modifica il diagramma, poi pubblica una nuova versione</span>
      </div>

      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (error()) {
        <div class="error"><mat-icon>error</mat-icon> Impossibile caricare il diagramma.</div>
      }

      <div class="editor-body">
        <div #canvas class="bpmn-canvas"></div>
        <div #properties class="bpmn-properties"></div>
      </div>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Annulla</button>
      <button mat-flat-button color="primary" (click)="publish()">
        <mat-icon>cloud_upload</mat-icon> Pubblica nuova versione
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .content {
        width: 82vw;
        max-width: 1200px;
      }
      .toolbar {
        display: flex;
        align-items: center;
        gap: 4px;
        margin-bottom: 4px;
      }
      .spacer {
        flex: 1 1 auto;
      }
      .hint {
        font-size: 0.78rem;
        color: rgba(0, 0, 0, 0.55);
      }
      .editor-body {
        display: flex;
        height: 65vh;
        min-height: 420px;
        border: 1px solid rgba(0, 0, 0, 0.12);
        border-radius: 4px;
        overflow: hidden;
      }
      .bpmn-canvas {
        flex: 1 1 auto;
        min-width: 0;
        background-color: #fff;
        background-image:
          linear-gradient(rgba(0, 0, 0, 0.04) 1px, transparent 1px),
          linear-gradient(90deg, rgba(0, 0, 0, 0.04) 1px, transparent 1px);
        background-size: 20px 20px;
      }
      .bpmn-properties {
        width: 320px;
        flex: 0 0 320px;
        overflow-y: auto;
        border-left: 1px solid rgba(0, 0, 0, 0.12);
        background: #fbfbfb;
      }
      .error {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #c62828;
        padding: 4px 0;
      }
      :host ::ng-deep .djs-palette {
        top: 12px;
        left: 12px;
      }
    `,
  ],
})
export class BpmnEditorDialogComponent implements AfterViewInit, OnDestroy {
  readonly data = inject<BpmnEditorData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<BpmnEditorDialogComponent>);
  private readonly snack = inject(MatSnackBar);

  @ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLDivElement>;
  @ViewChild('properties', { static: true })
  properties!: ElementRef<HTMLDivElement>;

  readonly loading = signal(true);
  readonly error = signal(false);
  private modeler: any;

  async ngAfterViewInit(): Promise<void> {
    try {
      this.modeler = new Modeler({
        container: this.canvas.nativeElement,
        propertiesPanel: { parent: this.properties.nativeElement },
        additionalModules: [
          BpmnPropertiesPanelModule,
          BpmnPropertiesProviderModule,
          customModelerModule,
        ],
        moddleExtensions: { camunda: customModdleDescriptor },
      });
      await this.modeler.importXML(this.data.xml);
      setTimeout(() => this.fit());
    } catch (err) {
      console.error('Errore apertura editor BPMN', err);
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.modeler?.destroy();
  }

  zoomIn(): void {
    this.modeler?.get('zoomScroll').stepZoom(1);
  }
  zoomOut(): void {
    this.modeler?.get('zoomScroll').stepZoom(-1);
  }
  fit(): void {
    try {
      this.modeler?.get('canvas').zoom('fit-viewport');
    } catch {
      /* container non ancora dimensionato */
    }
  }

  /** Esporta l'XML, verifica isExecutable e chiude restituendolo. */
  async publish(): Promise<void> {
    if (!this.modeler) return;
    try {
      const { xml } = await this.modeler.saveXML({ format: true });
      if (!isExecutable(xml)) {
        this.snack.open(
          'Imposta isExecutable="true" sul processo per poterlo pubblicare.',
          'OK',
          { duration: 4000 },
        );
        return;
      }
      this.dialogRef.close(xml);
    } catch (err) {
      console.error('Errore export BPMN', err);
      this.snack.open('Errore durante il salvataggio del diagramma', 'OK', {
        duration: 3000,
      });
    }
  }
}

function isExecutable(xml: string): boolean {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const process =
    doc.getElementsByTagName('bpmn2:process')[0] ||
    doc.getElementsByTagName('bpmn:process')[0];
  return process?.getAttribute('isExecutable') === 'true';
}
