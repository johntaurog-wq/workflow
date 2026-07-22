import BaseRenderer from 'diagram-js/lib/draw/BaseRenderer';
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import {
  append as svgAppend,
  attr as svgAttr,
  classes as svgClasses,
  create as svgCreate,
} from 'tiny-svg';

const HIGH_PRIORITY = 1500;

/** classe del TaskListener che, se presente, indica una notifica sul task. */
const NOTIFICATION_LISTENER_CLASS =
  'com.example.workflow.delegates.NotifyAssignedObservers';

/**
 * Renderer custom (porting di CustomRenderer del bpmnCustomModule), adattato a
 * bpmn-js 18 / diagram-js (estende il vero BaseRenderer invece del wrapper su
 * eventBus dell'originale).
 *
 * Sugli UserTask disegna:
 *  - un'etichetta con l'assegnatario (o i gruppi/utenti candidati);
 *  - un badge se è configurato il TaskListener di notifica.
 *
 * Richiede che il moddle "camunda" custom sia registrato (espone assignee,
 * candidateUsers, candidateGroups, extensionElements sul businessObject).
 */
export default class CustomRenderer extends BaseRenderer {
  static $inject = ['eventBus', 'bpmnRenderer'];

  constructor(
    eventBus: any,
    private bpmnRenderer: any,
  ) {
    super(eventBus, HIGH_PRIORITY);
  }

  canRender(element: any): boolean {
    return is(element, 'bpmn:UserTask') && !element.labelTarget;
  }

  drawShape(parentNode: any, element: any): any {
    const shape = this.bpmnRenderer.drawShape(parentNode, element);

    const label = this.getAssigneeLabel(element);
    if (label) {
      this.drawAssigneeLabel(parentNode, label);
    }
    if (this.hasNotification(element)) {
      this.drawNotificationBadge(parentNode, element);
    }

    return shape;
  }

  getShapePath(shape: any): any {
    return this.bpmnRenderer.getShapePath(shape);
  }

  // --- helpers ---

  private getAssigneeLabel(element: any): string {
    const bo = getBusinessObject(element);
    const value = bo.assignee || bo.candidateGroups || bo.candidateUsers;
    if (!value) return '';
    const text = String(value);
    return text.length > 18 ? text.slice(0, 17) + '…' : text;
  }

  private drawAssigneeLabel(parentNode: any, label: string): void {
    const rect = svgCreate('rect');
    svgAttr(rect, {
      width: 100,
      height: 18,
      rx: 4,
      ry: 4,
      fill: '#e0f2f1',
      stroke: '#00897b',
      strokeWidth: 1,
      transform: 'translate(0, -22)',
    });
    svgClasses(rect).add('task-assignee-rect');
    svgAppend(parentNode, rect);

    const text = svgCreate('text');
    svgAttr(text, {
      transform: 'translate(6, -9)',
      'font-size': '12px',
      'font-family': 'Roboto, sans-serif',
      'font-weight': 600,
      fill: '#004d40',
    });
    svgClasses(text).add('djs-label');
    text.textContent = label;
    svgAppend(parentNode, text);
  }

  private drawNotificationBadge(parentNode: any, element: any): void {
    const circle = svgCreate('circle');
    svgAttr(circle, {
      cx: (element.width ?? 100) - 8,
      cy: 8,
      r: 7,
      fill: '#ff6d00',
      stroke: '#ffffff',
      strokeWidth: 2,
    });
    svgClasses(circle).add('task-notification-icon');
    svgAppend(parentNode, circle);
  }

  private hasNotification(element: any): boolean {
    try {
      const bo = getBusinessObject(element);
      const values = bo.extensionElements?.get('values') ?? [];
      return values.some(
        (v: any) =>
          v.$type === 'camunda:TaskListener' &&
          v.class === NOTIFICATION_LISTENER_CLASS,
      );
    } catch {
      return false;
    }
  }
}
