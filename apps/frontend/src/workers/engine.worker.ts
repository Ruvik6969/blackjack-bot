/// <reference lib="webworker" />
import { buildStrategyTables, simulate, type Rules, type SimulationConfig } from '@bja/engine';

/**
 * The heavy engine work runs here so a million-hand simulation never blocks the
 * interface. Progress is streamed back so the UI can show a real progress bar
 * rather than an indefinite spinner.
 */
export type WorkerRequestBody =
  | { kind: 'simulate'; config: SimulationConfig }
  | { kind: 'strategy'; rules: Rules };

export type WorkerRequest = WorkerRequestBody & { id: number };

export type WorkerResponse =
  | { id: number; kind: 'progress'; value: number }
  | { id: number; kind: 'result'; payload: unknown }
  | { id: number; kind: 'error'; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    if (request.kind === 'simulate') {
      let lastPost = 0;
      const result = simulate(request.config, (fraction) => {
        const now = Date.now();
        // Throttle to ~20 messages a second: more than that just floods the main thread.
        if (now - lastPost > 50 || fraction === 1) {
          lastPost = now;
          scope.postMessage({ id: request.id, kind: 'progress', value: fraction } satisfies WorkerResponse);
        }
      });
      scope.postMessage({ id: request.id, kind: 'result', payload: result } satisfies WorkerResponse);
      return;
    }

    if (request.kind === 'strategy') {
      const tables = buildStrategyTables(request.rules, (progress) => {
        if (progress.done % 40 === 0 || progress.done === progress.total) {
          scope.postMessage({
            id: request.id,
            kind: 'progress',
            value: progress.done / progress.total,
          } satisfies WorkerResponse);
        }
      });
      scope.postMessage({ id: request.id, kind: 'result', payload: tables } satisfies WorkerResponse);
    }
  } catch (error: unknown) {
    scope.postMessage({
      id: request.id,
      kind: 'error',
      message: error instanceof Error ? error.message : 'engine failed',
    } satisfies WorkerResponse);
  }
};
