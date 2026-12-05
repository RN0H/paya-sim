/**
 * Web Worker that runs the user's JavaScript controller program. The page
 * sends one tick at a time and waits for the reply; a program that never
 * replies is terminated by the page (./host.ts), so a stuck or broken
 * program can't freeze it.
 *
 * Programs may come from share links, so they don't run in the browser's
 * own engine: they run inside QuickJS, a JavaScript interpreter compiled to
 * WebAssembly, in a memory that can't grow past the program budget
 * (./quickProgram.ts, #174). A program there has no network, storage,
 * messaging or `import()` at all. The worker loads the interpreter from our
 * own site first, then also locks down its own globals (./workerSafety.ts,
 * #33) as a second layer, before any tick runs user code. It inherits the
 * page's Content-Security-Policy because ./host.ts starts it from a blob:
 * URL (./sandbox.ts).
 */
import quickjsWasmUrl from "@jitl/quickjs-wasmfile-release-sync/wasm?url";
import { type Reply, type TickMessage } from "./api";
import { QuickProgramRunner, startQuickEngine, type QuickHost } from "./quickProgram";
import { calleeAt, checkProgramBody } from "./syntax";
import { blockWorkerApis, UNCOUNTED_MEMORY_APIS } from "./workerSafety";

interface WorkerScope {
  onmessage: ((e: MessageEvent<TickMessage>) => void) | null;
  postMessage(msg: unknown): void;
  location: { origin: string };
}
// The worker global scope; typed loosely because tsconfig uses the DOM lib.
const scope = self as unknown as WorkerScope & Record<string, unknown>;
const post = scope.postMessage.bind(scope);

/** Ticks that arrived while the interpreter was loading (the page sends one at a time). */
const waiting: TickMessage[] = [];
let runner: QuickProgramRunner | null = null;
let loadError: string | null = null;

function answer(msg: TickMessage): void {
  if (msg?.type !== "tick") return;
  if (runner) {
    post(runner.handle(msg));
  } else if (loadError !== null) {
    post({ type: "error", seq: msg.seq, kind: "runtime", line: null, message: loadError, logs: [] } satisfies Reply);
  } else {
    waiting.push(msg);
  }
}
scope.onmessage = (e) => answer(e.data);

/** What a program may know about the device, read now, before the lockdown. */
function deviceHost(): QuickHost {
  const perf = performance;
  const cryptoObj = crypto;
  const nav = navigator as Navigator | undefined;
  return {
    now: () => perf.now(),
    timeOrigin: perf.timeOrigin,
    randomBytes: (n) => cryptoObj.getRandomValues(new Uint8Array(n)),
    navigator: {
      userAgent: String(nav?.userAgent ?? ""),
      language: String(nav?.language ?? ""),
      languages: Array.from(nav?.languages ?? [], String),
    },
  };
}

async function start(): Promise<void> {
  const url = new URL(quickjsWasmUrl, scope.location.origin + "/").href;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const wasm = await WebAssembly.compile(await res.arrayBuffer());
  const host = deviceHost();
  const engine = await startQuickEngine(wasm);
  const ready = new QuickProgramRunner(engine, host, { checkSyntax: checkProgramBody, calleeAt });
  // No user code has run yet. Lock the worker down anyway (a second layer).
  blockWorkerApis(scope, UNCOUNTED_MEMORY_APIS);
  runner = ready;
}

start().then(
  () => {
    for (const msg of waiting.splice(0)) answer(msg);
  },
  (err: unknown) => {
    const why = err instanceof Error ? err.message : String(err);
    loadError = `JavaScript programs couldn't start in this browser (${why.slice(0, 200)}). Reload the page and press Run again.`;
    for (const msg of waiting.splice(0)) answer(msg);
  },
);
