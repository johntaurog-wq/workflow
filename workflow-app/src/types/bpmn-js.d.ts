/**
 * Dichiarazioni ambient per i pacchetti bpmn-io, che non includono tipi TS.
 * Tipizzati come `any`: sufficiente per usare il modeler/properties-panel.
 * Si possono raffinare in futuro con tipi più precisi.
 */

declare module 'bpmn-js/lib/Modeler' {
  const Modeler: any;
  export default Modeler;
}

declare module 'bpmn-js/lib/NavigatedViewer' {
  const NavigatedViewer: any;
  export default NavigatedViewer;
}

declare module 'bpmn-js/lib/Viewer' {
  const Viewer: any;
  export default Viewer;
}

declare module 'bpmn-js-properties-panel' {
  export const BpmnPropertiesPanelModule: any;
  export const BpmnPropertiesProviderModule: any;
  export const CamundaPlatformPropertiesProviderModule: any;
  export function useService(type: string, strict?: boolean): any;
  const _default: any;
  export default _default;
}

declare module '@bpmn-io/properties-panel' {
  export const TextFieldEntry: any;
  export const TextAreaEntry: any;
  export const CheckboxEntry: any;
  export const ToggleSwitchEntry: any;
  export const SelectEntry: any;
  export const NumberFieldEntry: any;
  export const ListGroup: any;
  export const ListEntry: any;
  export const CollapsibleEntry: any;
  export const SimpleEntry: any;
  export function isTextFieldEntryEdited(node: any): boolean;
  export function isCheckboxEntryEdited(node: any): boolean;
  export function isSelectEntryEdited(node: any): boolean;
}

declare module 'camunda-bpmn-moddle' {
  const moddle: any;
  export default moddle;
}

declare module 'camunda-bpmn-moddle/resources/camunda.json' {
  const descriptor: any;
  export default descriptor;
}

declare module 'diagram-js/lib/draw/BaseRenderer' {
  const BaseRenderer: any;
  export default BaseRenderer;
}

declare module 'bpmn-js/lib/util/ModelUtil' {
  export function is(element: any, type: string): boolean;
  export function getBusinessObject(element: any): any;
}

declare module 'htm/preact' {
  export const html: any;
  export function render(...args: any[]): any;
}

declare module 'tiny-svg' {
  export function create(name: string, attrs?: any): any;
  export function append(parent: any, child: any): any;
  export function attr(node: any, attrs: any): any;
  export const classes: (node: any) => { add: (cls: string) => void };
  export function remove(node: any): any;
}
