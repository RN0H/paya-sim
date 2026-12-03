/**
 * Web Worker that runs the user's controller program (see ./program.ts).
 * The page sends one tick at a time and waits for the reply; a program that
 * never replies is terminated by the page (./host.ts), so a stuck or broken
 * program can't freeze it.
 *
 * Programs may come from share links (M6), so before any user code runs
 * the worker keeps only an allow-list of globals (./workerSafety.ts, #33):
 * no messaging the page directly, no network, no storage. Loading code
 * from other servers (`import()`) is blocked by the page's
 * Content-Security-Policy, which this worker inherits because ./host.ts
 * starts it from a blob: URL (./sandbox.ts).
 */
import { MEMORY_MESSAGE, PROGRAM_MEMORY_BUDGET_BYTES, type TickMessage } from "./api";
import { installMemoryBudget } from "./memoryBudget";
import { ProgramRunner } from "./program";
import { locateSyntaxError } from "./syntax";
import { blockWorkerApis, UNCOUNTED_MEMORY_APIS } from "./workerSafety";

interface WorkerScope {
  onmessage: ((e: MessageEvent<TickMessage>) => void) | null;
  postMessage(msg: unknown): void;
}
// The worker global scope; typed loosely because tsconfig uses the DOM lib.
const scope = self as unknown as WorkerScope & Record<string, unknown>;
const post = scope.postMessage.bind(scope);
// A budget on bulk memory (#84), before any user code runs.
const meter = installMemoryBudget(scope, PROGRAM_MEMORY_BUDGET_BYTES, MEMORY_MESSAGE);
const runner = new ProgramRunner(locateSyntaxError, () => meter.tripped);

/** Set once the lockdown below has finished: no tick runs user code before. */
let locked = false;
scope.onmessage = (e) => {
  if (locked) post(runner.handle(e.data));
};

// JavaScript programs don't need WebAssembly (its modules' own memories would
// escape the budget) or the other APIs that make memory the budget can't see.
blockWorkerApis(scope, ["WebAssembly", ...UNCOUNTED_MEMORY_APIS]);
locked = true;
