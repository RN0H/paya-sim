/**
 * The page side of reading a brain file: the size is checked here first
 * (nothing oversized is even copied to the worker), then the worker
 * (./parseWorker.ts) parses it. A worker that doesn't answer in time is stopped.
 * Browser only; Node code calls `loadPolicyWeights()` directly.
 */
import type { WeightFormat } from "../share/link";
import { POLICY_LIMITS, TOO_BIG } from "./limits";
import { isPickleName, PICKLE_REFUSED, type LoadResult } from "./load";
import { checkMlp } from "./mlp";
// Bundled as a classic worker in the build, like the program worker (src/control/host.ts).
import PolicyWorker from "./parseWorker?worker";

import { PARSE_TIMEOUT, PARSE_TIMEOUT_MS, WORKER_FAILED } from "./limits";
export { PARSE_TIMEOUT, PARSE_TIMEOUT_MS };

let nextId = 1;

/** Read a brain file in a worker. Never rejects. */
export function parsePolicyInWorker(bytes: Uint8Array, format: WeightFormat, name = ""): Promise<LoadResult> {
  if (bytes.length > POLICY_LIMITS.maxFileBytes) return Promise.resolve({ ok: false, error: TOO_BIG });
  if (isPickleName(name)) return Promise.resolve({ ok: false, error: PICKLE_REFUSED });
  return new Promise((resolve) => {
    const id = nextId++;
    const worker = new PolicyWorker();
    const done = (result: LoadResult) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(result);
    };
    const timer = setTimeout(() => done({ ok: false, error: PARSE_TIMEOUT }), PARSE_TIMEOUT_MS);
    worker.onmessage = (e: MessageEvent<{ id: number; result: LoadResult }>) => {
      if (e.data?.id !== id) return;
      const r = e.data.result;
      // Re-check what came back: the page never trusts a message's shape.
      try {
        if (r.ok && checkMlp(r.mlp).length) return done({ ok: false, error: WORKER_FAILED });
        done(r.ok ? r : { ok: false, error: String(r.error) });
      } catch {
        done({ ok: false, error: WORKER_FAILED });
      }
    };
    worker.onerror = () => done({ ok: false, error: WORKER_FAILED });
    worker.postMessage({ id, bytes, format, name });
  });
}
