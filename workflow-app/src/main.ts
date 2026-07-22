import { bootstrapApplication } from '@angular/platform-browser';
import { environment } from './environments/environment';

/**
 * Configurazione a RUNTIME (roadmap #29): prima del bootstrap si prova a leggere
 * `assets/config.json` e a sovrascrivere `environment` (useMock, baseUrl). Così
 * si cambia ambiente senza ricompilare (start.sh rigenera il file con l'IP LAN).
 * Se il file manca o è illeggibile si usano i default compilati in environment.
 *
 * NB: `app.config` va importato DINAMICAMENTE dopo la mutazione, perché
 * `provideWorkflowApi()` legge `environment.useMock` al momento dell'import.
 */
async function loadRuntimeConfig(): Promise<void> {
  try {
    const res = await fetch('assets/config.json', { cache: 'no-store' });
    if (!res.ok) return;
    const cfg = await res.json();
    if (typeof cfg.useMock === 'boolean') {
      environment.useMock = cfg.useMock;
    }
    if (cfg.api?.baseUrl != null) {
      environment.api.baseUrl = String(cfg.api.baseUrl);
    }
  } catch {
    // nessun config.json raggiungibile: si prosegue coi default compilati.
    // Warning esplicito: evita che un deploy mal configurato parta "muto".
    console.warn(
      '[workflow] assets/config.json non caricato: uso i default compilati ' +
        `(useMock=${environment.useMock}, baseUrl="${environment.api.baseUrl}").`,
    );
  }
}

async function main(): Promise<void> {
  await loadRuntimeConfig();
  const { appConfig } = await import('./app/app.config');
  const { AppComponent } = await import('./app/app.component');
  await bootstrapApplication(AppComponent, appConfig);
}

main().catch((err) => console.error(err));
