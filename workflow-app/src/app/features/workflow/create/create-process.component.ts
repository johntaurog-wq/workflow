import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';

import Modeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule,
} from 'bpmn-js-properties-panel';

import { WorkflowApi } from '../../../core/workflow';
import { customModelerModule } from '../../../shared/bpmn/custom-module';

/**
 * Diagramma BPMN di partenza: Start → UserTask (assegnato, con notifica) → End.
 * Lo UserTask precompilato serve a mostrare subito il renderer custom (etichetta
 * assegnatario + badge) e il gruppo proprietà "Assegnazione".
 */
const EMPTY_DIAGRAM = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
  targetNamespace="http://bpmn.io/schema/bpmn" id="Definitions_1">
  <bpmn2:process id="New_process" isExecutable="true">
    <bpmn2:startEvent id="StartEvent_1" name="Inizio">
      <bpmn2:outgoing>Flow_1</bpmn2:outgoing>
    </bpmn2:startEvent>
    <bpmn2:userTask id="UserTask_1" name="Nuova attività" camunda:assignee="m.rossi">
      <bpmn2:extensionElements>
        <camunda:taskListener class="com.example.workflow.delegates.NotifyAssignedObservers" event="create"/>
      </bpmn2:extensionElements>
      <bpmn2:incoming>Flow_1</bpmn2:incoming>
      <bpmn2:outgoing>Flow_2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:endEvent id="EndEvent_1" name="Fine">
      <bpmn2:incoming>Flow_2</bpmn2:incoming>
    </bpmn2:endEvent>
    <bpmn2:sequenceFlow id="Flow_1" sourceRef="StartEvent_1" targetRef="UserTask_1"/>
    <bpmn2:sequenceFlow id="Flow_2" sourceRef="UserTask_1" targetRef="EndEvent_1"/>
  </bpmn2:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="New_process">
      <bpmndi:BPMNShape id="StartEvent_1_di" bpmnElement="StartEvent_1">
        <dc:Bounds x="156" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="UserTask_1_di" bpmnElement="UserTask_1">
        <dc:Bounds x="260" y="98" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="EndEvent_1_di" bpmnElement="EndEvent_1">
        <dc:Bounds x="432" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_1_di" bpmnElement="Flow_1">
        <di:waypoint x="192" y="138"/>
        <di:waypoint x="260" y="138"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_2_di" bpmnElement="Flow_2">
        <di:waypoint x="360" y="138"/>
        <di:waypoint x="432" y="138"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn2:definitions>`;

/**
 * Editor BPMN (porting di create-np).
 *
 * Usa bpmn-js (npm) invece del vecchio caricamento via SystemJS. Integra il
 * pannello proprietà standard e registra il moddle extension custom (Camunda)
 * caricato da `WorkflowApi.getModdleExtension()`.
 *
 * NB: il `bpmnCustomModule` originale (palette/renderer/context-pad propri +
 * dialog intent/microservizio/listener) NON è ancora portato — quella parte è
 * profondamente legata agli internals di bpmn-js e va affrontata a parte.
 */
@Component({
  selector: 'app-create-process',
  standalone: true,
  imports: [
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatToolbarModule,
    MatTooltipModule,
    MatProgressBarModule,
  ],
  templateUrl: './create-process.component.html',
  styleUrl: './create-process.component.scss',
})
export class CreateProcessComponent implements AfterViewInit, OnDestroy {
  private readonly api = inject(WorkflowApi);
  private readonly snack = inject(MatSnackBar);

  @ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLDivElement>;
  @ViewChild('properties', { static: true })
  properties!: ElementRef<HTMLDivElement>;

  readonly loading = signal(false);
  private modeler: any;

  async ngAfterViewInit(): Promise<void> {
    this.loading.set(true);
    try {
      const moddle = await this.loadModdle();
      this.modeler = new Modeler({
        container: this.canvas.nativeElement,
        propertiesPanel: { parent: this.properties.nativeElement },
        additionalModules: [
          BpmnPropertiesPanelModule,
          BpmnPropertiesProviderModule,
          customModelerModule,
        ],
        moddleExtensions: moddle ? { camunda: moddle } : {},
      });
      await this.modeler.importXML(EMPTY_DIAGRAM);
      // fit differito: il container potrebbe non avere ancora dimensioni
      setTimeout(() => this.fit());
    } catch (err) {
      console.error('Errore inizializzazione modeler BPMN', err);
      this.notify('Errore nel caricamento dell’editor BPMN');
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.modeler?.destroy();
  }

  // --- azioni toolbar ---
  async newDiagram(): Promise<void> {
    try {
      await this.modeler.importXML(EMPTY_DIAGRAM);
      this.fit();
    } catch (err) {
      console.error(err);
    }
  }

  /** Esporta l'XML, verifica isExecutable e lo carica (mock). */
  async saveAndUpload(): Promise<void> {
    try {
      const { xml } = await this.modeler.saveXML({ format: true });
      if (!this.isExecutable(xml)) {
        this.notify(
          'Imposta isExecutable="true" sul processo per poterlo deployare.',
        );
        return;
      }
      this.loading.set(true);
      const file = new File([xml], 'process.bpmn', { type: 'text/xml' });
      this.api.uploadProcess(file).subscribe({
        next: (res) => {
          this.loading.set(false);
          this.notify(res.message || 'Processo caricato');
        },
        error: () => {
          this.loading.set(false);
          this.notify('Errore durante il caricamento del processo');
        },
      });
    } catch (err) {
      console.error('Errore export BPMN', err);
      this.notify('Errore durante il salvataggio del diagramma');
    }
  }

  /** Scarica l'XML come file .bpmn. */
  async download(): Promise<void> {
    try {
      const { xml } = await this.modeler.saveXML({ format: true });
      const blob = new Blob([xml], { type: 'application/xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'process.bpmn';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
    }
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
      // il container potrebbe non avere ancora dimensioni valide
    }
  }

  // --- helpers ---
  private loadModdle(): Promise<unknown> {
    return new Promise((resolve) => {
      this.api.getModdleExtension().subscribe({
        next: (ext) => resolve(ext),
        error: () => resolve(null), // l'editor funziona anche senza extension
      });
    });
  }

  private isExecutable(xml: string): boolean {
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    // il prefisso del process può essere bpmn2: o bpmn: a seconda dell'export
    const process =
      doc.getElementsByTagName('bpmn2:process')[0] ||
      doc.getElementsByTagName('bpmn:process')[0];
    return process?.getAttribute('isExecutable') === 'true';
  }

  private notify(message: string): void {
    this.snack.open(message, 'OK', { duration: 3000 });
  }
}
