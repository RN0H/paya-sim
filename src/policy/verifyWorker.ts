/**
 * Web Worker for "Check it on this device": loads its own MuJoCo and re-runs
 * a claim's seeds (./verify.ts), so the page stays responsive and Cancel can
 * simply stop the worker. The page (./check.ts) sends
 * `{ wasmUrl, req }` and gets `{ type: "seed", done, total }` after each
 * seed and `{ type: "done", run }` at the end. Nothing here fetches anything
 * except MuJoCo's own WASM from our site; the brain arrives already checked.
 */
import { loadEngine } from "../physics/engine";
import { checkClaim, type CheckRequest, type CheckRun } from "./verify";

export interface CheckMessage {
  wasmUrl: string;
  req: CheckRequest;
}

export type CheckReply = { type: "seed"; done: number; total: number } | { type: "done"; run: CheckRun };

interface WorkerScope {
  onmessage: ((e: MessageEvent<CheckMessage>) => void) | null;
  postMessage(msg: CheckReply): void;
}
const scope = self as unknown as WorkerScope;

scope.onmessage = async (e) => {
  const { wasmUrl, req } = e.data;
  let run: CheckRun;
  try {
    const mj = await loadEngine({ locateFile: () => wasmUrl });
    const total = req.seeds.length;
    run = checkClaim(mj, req, (_r, i) => scope.postMessage({ type: "seed", done: i + 1, total }));
  } catch {
    run = { ok: false, error: "The physics engine couldn't start for the check." };
  }
  scope.postMessage({ type: "done", run });
};
