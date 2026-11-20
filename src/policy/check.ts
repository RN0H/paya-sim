/**
 * The page side of "Check it on this device" (A6): runs the check in a
 * worker (./verifyWorker.ts) with progress, and stops it when cancelled or
 * when it takes too long. `null` means it didn't finish. Browser only;
 * Node code calls `checkClaim()` (./verify.ts) directly.
 */
import type { CheckRequest, CheckRun } from "./verify";
import type { CheckReply } from "./verifyWorker";
// Bundled as a classic worker in the build, like the brain-file reader (./parse.ts).
import VerifyWorker from "./verifyWorker?worker";

/** How long a whole check may take before it counts as "didn't finish" (a phone runs the 8-lap claim in well under a minute). */
export const CHECK_TIMEOUT_MS = 5 * 60_000;

export interface CheckOptions {
  /** URL of MuJoCo's WASM on our site (the page's own). */
  wasmUrl: string;
  /** After each seed: how many are done out of how many. */
  onProgress?(done: number, total: number): void;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** Re-run a claim on this device. Resolves `null` when cancelled or too slow; never rejects. */
export function checkOnDevice(req: CheckRequest, opts: CheckOptions): Promise<CheckRun | null> {
  if (opts.signal?.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    const worker = new VerifyWorker();
    let finished = false;
    const done = (run: CheckRun | null) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", cancel);
      worker.terminate();
      resolve(run);
    };
    const cancel = () => done(null);
    const timer = setTimeout(cancel, opts.timeoutMs ?? CHECK_TIMEOUT_MS);
    opts.signal?.addEventListener("abort", cancel);
    worker.onmessage = (e: MessageEvent<CheckReply>) => {
      const m = e.data;
      // The page never trusts a message's shape.
      if (m?.type === "seed" && Number.isInteger(m.done) && Number.isInteger(m.total)) opts.onProgress?.(m.done, m.total);
      else if (m?.type === "done" && m.run && typeof m.run === "object") {
        const r = m.run;
        if (r.ok && typeof r.traceHash === "string" && (r.score === null || typeof r.score === "number")) done(r);
        else if (!r.ok && typeof r.error === "string") done(r);
        else done({ ok: false, error: "The check stopped unexpectedly." });
      }
    };
    worker.onerror = () => done({ ok: false, error: "The check stopped unexpectedly." });
    worker.onmessageerror = () => done({ ok: false, error: "The check stopped unexpectedly." });
    worker.postMessage({ wasmUrl: opts.wasmUrl, req });
  });
}
