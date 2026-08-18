import { useCallback, useEffect, useRef, useState } from 'react';
import type { Rules, SimulationConfig, SimulationResult, StrategyTables } from '@bja/engine';
import type { WorkerRequest, WorkerRequestBody, WorkerResponse } from '@/workers/engine.worker';

interface Pending {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  onProgress?: (value: number) => void;
}

/**
 * One shared worker instance per component that needs it, with a small
 * request/response protocol so several jobs can be in flight without confusion.
 */
export function useEngineWorker() {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef(new Map<number, Pending>());
  const nextIdRef = useRef(1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const worker = new Worker(new URL('../workers/engine.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      const pending = pendingRef.current.get(message.id);
      if (!pending) return;
      if (message.kind === 'progress') {
        setProgress(message.value);
        pending.onProgress?.(message.value);
        return;
      }
      pendingRef.current.delete(message.id);
      if (pendingRef.current.size === 0) setBusy(false);
      if (message.kind === 'error') pending.reject(new Error(message.message));
      else pending.resolve(message.payload);
    };
    workerRef.current = worker;
    return () => {
      worker.terminate();
      workerRef.current = null;
      pendingRef.current.clear();
    };
  }, []);

  const send = useCallback(<T,>(request: WorkerRequestBody, onProgress?: (value: number) => void): Promise<T> => {
    const worker = workerRef.current;
    if (!worker) return Promise.reject(new Error('worker is not running'));
    const id = nextIdRef.current++;
    setBusy(true);
    setProgress(0);
    return new Promise<T>((resolve, reject) => {
      pendingRef.current.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        onProgress,
      });
      worker.postMessage({ ...request, id } as WorkerRequest);
    });
  }, []);

  const runSimulation = useCallback(
    (config: SimulationConfig) => send<SimulationResult>({ kind: 'simulate', config }),
    [send],
  );

  const buildStrategy = useCallback((rules: Rules) => send<StrategyTables>({ kind: 'strategy', rules }), [send]);

  return { runSimulation, buildStrategy, busy, progress };
}
