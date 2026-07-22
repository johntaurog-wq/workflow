import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnDestroy,
  ViewChild,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import NavigatedViewer from 'bpmn-js/lib/NavigatedViewer';

import {
  customModdleDescriptor,
  customViewerModule,
} from './custom-module';

/**
 * Viewer BPMN riutilizzabile (read-only, zoom/pan) basato su NavigatedViewer.
 * Riceve l'XML via input e ri-renderizza quando cambia. Usato sia nel dialog
 * sia nelle pagine (es. dettaglio processo).
 */
@Component({
  selector: 'app-bpmn-viewer',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    @if (showToolbar) {
      <div class="bpmn-toolbar">
        <button mat-icon-button matTooltip="Zoom +" (click)="zoomIn()">
          <mat-icon>zoom_in</mat-icon>
        </button>
        <button mat-icon-button matTooltip="Zoom −" (click)="zoomOut()">
          <mat-icon>zoom_out</mat-icon>
        </button>
        <button mat-icon-button matTooltip="Adatta alla vista" (click)="fit()">
          <mat-icon>fit_screen</mat-icon>
        </button>
      </div>
    }

    @if (error()) {
      <div class="bpmn-error">
        <mat-icon>error</mat-icon> Impossibile visualizzare il diagramma.
      </div>
    }

    <div #canvas class="bpmn-canvas"></div>
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 240px;
      }
      .bpmn-toolbar {
        display: flex;
        gap: 4px;
        padding: 4px;
      }
      .bpmn-canvas {
        flex: 1 1 auto;
        min-height: 0;
        background-color: #fff;
        background-image:
          linear-gradient(rgba(0, 0, 0, 0.04) 1px, transparent 1px),
          linear-gradient(90deg, rgba(0, 0, 0, 0.04) 1px, transparent 1px);
        background-size: 20px 20px;
      }
      .bpmn-error {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #c62828;
        padding: 8px;
      }

      /* Evidenziazione stato istanza (come nel vecchio workflow):
         completati = verde, corrente = azzurro. */
      :host ::ng-deep .taskIsCompleted .djs-visual > :nth-child(1) {
        stroke: #00c853 !important;
        fill: #00c85380 !important;
      }
      :host ::ng-deep .taskIsCompleted .djs-visual .task-notification-icon {
        stroke: #85e5ad !important;
        fill: #85e5ad !important;
      }
      :host ::ng-deep .taskIsCompleted .djs-visual .task-assignee-rect {
        stroke: #00c853 !important;
      }
      :host ::ng-deep .taskIsActive .djs-visual > :nth-child(1) {
        stroke: #0091ea !important;
        fill: #0091ea80 !important;
      }
      :host ::ng-deep .taskIsActive .djs-visual .task-notification-icon {
        stroke: #85caf5 !important;
        fill: #85caf5 !important;
      }
      :host ::ng-deep .taskIsActive .djs-visual .task-assignee-rect {
        stroke: #0091ea !important;
      }
    `,
  ],
})
export class BpmnViewerComponent implements AfterViewInit, OnDestroy {
  /** mostra la toolbar di zoom interna. */
  @Input() showToolbar = true;

  private _xml = '';
  @Input()
  set xml(value: string) {
    this._xml = value || '';
    if (this.viewer) this.render();
  }
  get xml(): string {
    return this._xml;
  }

  /** Evidenziazioni stato istanza: nodi BPMN da colorare per stato. */
  private _highlights: { nodeId: string; status: string }[] = [];
  @Input()
  set highlights(value: { nodeId: string; status: string }[]) {
    this._highlights = value || [];
    this.applyHighlights();
  }
  get highlights(): { nodeId: string; status: string }[] {
    return this._highlights;
  }

  @ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLDivElement>;

  readonly error = signal(false);
  private viewer: any;
  private markedNodes = new Set<string>();

  ngAfterViewInit(): void {
    this.viewer = new NavigatedViewer({
      container: this.canvas.nativeElement,
      additionalModules: [customViewerModule],
      moddleExtensions: { camunda: customModdleDescriptor },
    });
    this.render();
  }

  ngOnDestroy(): void {
    this.viewer?.destroy();
  }

  zoomIn(): void {
    this.viewer?.get('zoomScroll').stepZoom(1);
  }
  zoomOut(): void {
    this.viewer?.get('zoomScroll').stepZoom(-1);
  }
  fit(): void {
    try {
      this.viewer?.get('canvas').zoom('fit-viewport');
    } catch {
      // il container potrebbe non avere ancora dimensioni valide
    }
  }

  private async render(): Promise<void> {
    if (!this._xml || !this.viewer) return;
    try {
      this.error.set(false);
      await this.viewer.importXML(this._xml);
      this.fit();
      this.markedNodes.clear(); // i marker spariscono col re-import
      this.applyHighlights();
    } catch (err) {
      console.error('Errore rendering BPMN', err);
      this.error.set(true);
    }
  }

  /** Applica i marker di stato (verde=completato, azzurro=corrente) sui nodi. */
  private applyHighlights(): void {
    if (!this.viewer) return;
    let canvas: any;
    try {
      canvas = this.viewer.get('canvas');
    } catch {
      return;
    }
    for (const id of this.markedNodes) {
      try {
        canvas.removeMarker(id, 'taskIsActive');
        canvas.removeMarker(id, 'taskIsCompleted');
      } catch {
        /* nodo non piu' presente */
      }
    }
    this.markedNodes.clear();
    for (const h of this._highlights) {
      if (!h.nodeId) continue;
      const cls = h.status === 'COMPLETED' ? 'taskIsCompleted' : 'taskIsActive';
      try {
        canvas.addMarker(h.nodeId, cls);
        this.markedNodes.add(h.nodeId);
      } catch {
        /* nodo non presente nel diagramma */
      }
    }
  }
}
