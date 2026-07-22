/**
 * API pubblica del modulo core "workflow".
 * I componenti dovrebbero importare da qui.
 */
export * from './models';
export { WorkflowApi } from './workflow-api';
export { provideWorkflowApi } from './workflow.providers';
export {
  registerTaskHandler,
  getTaskHandler,
  registeredTaskKinds,
} from './task-handlers';
export type {
  TaskHandler,
  TaskHandlerContext,
  TaskHandlerResult,
} from './task-handlers';
