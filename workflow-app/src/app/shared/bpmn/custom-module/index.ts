import CustomPalette from './custom-palette';
import CustomContextPad from './custom-context-pad';
import CustomRenderer from './custom-renderer';
import UserTaskPropertiesProvider from './user-task-properties-provider';
import customModdle from './custom-moddle.json';

/**
 * Porting del `bpmnCustomModule` originale (modulo legacy) su bpmn-js 18.
 *
 * Portati: palette, context pad e renderer custom.
 * NON portati (legati ad API/sistemi dismessi): il CustomPropertiesProvider +
 * CustomEntriesUserTask (1536 righe sul vecchio properties-panel) e i dialog
 * intent/microservizio/listener (sistema RAD).
 */

/** descriptor moddle "camunda" custom (assignee, listener, form, ...). */
export const customModdleDescriptor = customModdle;

/** Modulo per il viewer (sola lettura): solo il renderer custom. */
export const customViewerModule = {
  __init__: ['customRenderer'],
  customRenderer: ['type', CustomRenderer],
};

/** Modulo per il modeler: palette + context pad + renderer + properties provider. */
export const customModelerModule = {
  __init__: [
    'customPalette',
    'customContextPad',
    'customRenderer',
    'customUserTaskPropertiesProvider',
  ],
  customPalette: ['type', CustomPalette],
  customContextPad: ['type', CustomContextPad],
  customRenderer: ['type', CustomRenderer],
  customUserTaskPropertiesProvider: ['type', UserTaskPropertiesProvider],
};
