import { Provider } from '@angular/core';

import { environment } from '../../../environments/environment';
import { WorkflowApi } from './workflow-api';
import { WorkflowHttpService } from './workflow-http.service';
import { WorkflowMockService } from './workflow-mock.service';

/**
 * Provider del servizio workflow.
 *
 * Espone {@link WorkflowApi} come token: i componenti iniettano `WorkflowApi` e
 * ottengono l'implementazione HTTP reale oppure quella mock, decisa una volta
 * sola in fase di bootstrap da `environment.useMock`.
 *
 * Uso (app.config.ts):
 *   providers: [provideHttpClient(), ...provideWorkflowApi()]
 */
export function provideWorkflowApi(): Provider[] {
  return [
    {
      provide: WorkflowApi,
      useClass: environment.useMock ? WorkflowMockService : WorkflowHttpService,
    },
  ];
}
