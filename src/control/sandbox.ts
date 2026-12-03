/**
 * Starts program workers so they run under a Content-Security-Policy that
 * keeps them off the network. Browser only.
 *
 * Two layers, because a program can come from anyone's share link:
 *
 * 1. The page's policy (src/app/csp.ts, a `<meta>` tag) allows scripts only
 *    from our own site. That stops `import("https://…")`: syntax that the
 *    allow-list of globals in ./workerSafety.ts can't remove.
 * 2. The page itself must download models and brain files from https links,
 *    so its `connect-src` allows `https:`. A program must not: a JSON module
 *    import (`import(url, { with: { type: "json" } })`) is checked against
 *    `connect-src`, not `script-src`. So workers are made inside a hidden
 *    `srcdoc` frame whose own `<meta>` policy adds `connect-src 'self'`
 *    (WORKER_POLICY). A `srcdoc` frame inherits the page's policy too, and a
 *    browser enforces every policy, so the frame's workers get both.
 *
 * Workers must start from a `blob:` URL to inherit those policies: a worker
 * started from a script URL takes its policy from that script's response
 * headers, and a static site can't set any. The blob holds one line that
 * loads the real worker script from our own site.
 */
import { WORKER_POLICY } from "../app/csp";

/** Classic workers load with importScripts; module workers with a static import. */
export type WorkerKind = "classic" | "module";

/** The source of the one-line blob that loads `absoluteUrl` (must be absolute: a blob has no base URL). */
export function loaderSource(absoluteUrl: string, kind: WorkerKind): string {
  const url = new URL(absoluteUrl); // throws on a relative URL
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`worker scripts load over http(s), not ${url.protocol}`);
  const quoted = JSON.stringify(url.href);
  return kind === "module" ? `import ${quoted};\n` : `importScripts(${quoted});\n`;
}

/** The document of the frame that workers are made in: just the stricter policy. */
export function sandboxFrameDoc(): string {
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${WORKER_POLICY}"></head><body></body></html>`;
}

let frame: Promise<Window> | null = null;
/** How long the hidden frame may take to load (it's a few bytes, so this is generous). */
const FRAME_TIMEOUT_MS = 10_000;

/** The hidden frame's window, made on first use and kept for the page's life. */
function sandboxWindow(): Promise<Window> {
  frame ??= new Promise<Window>((resolve, reject) => {
    const el = document.createElement("iframe");
    el.hidden = true;
    el.title = "Program sandbox";
    el.tabIndex = -1;
    el.setAttribute("aria-hidden", "true");
    el.srcdoc = sandboxFrameDoc();
    const fail = () => {
      el.removeEventListener("load", onLoad);
      el.remove();
      reject(new Error("the program sandbox didn't start"));
    };
    // Some browsers first fire "load" for the frame's initial about:blank
    // document: wait for the srcdoc one (or give up after a while).
    const giveUp = window.setTimeout(fail, FRAME_TIMEOUT_MS);
    const onLoad = () => {
      const win = el.contentWindow;
      if (win?.location.href !== "about:srcdoc") return;
      window.clearTimeout(giveUp);
      el.removeEventListener("load", onLoad);
      // A frame that didn't take the policy must not be used: fail closed.
      const meta = win.document.querySelector('meta[http-equiv="Content-Security-Policy"]');
      if (meta?.getAttribute("content") === WORKER_POLICY) resolve(win);
      else fail();
    };
    el.addEventListener("load", onLoad);
    document.body.append(el);
  });
  frame.catch(() => {
    frame = null; // let the next Run try again
  });
  return frame;
}

/** The parts of a Worker that ./host.ts uses. */
export interface SandboxedWorker {
  postMessage(msg: unknown): void;
  onmessage: ((e: MessageEvent<unknown>) => void) | null;
  /** Called with a message if the worker crashes or couldn't start. */
  onerror: ((message: string, event?: ErrorEvent) => void) | null;
  terminate(): void;
}

/**
 * A worker running `scriptUrl` (resolved against the page) under the
 * policies above. It starts asynchronously (the frame loads first, a few
 * milliseconds); messages posted meanwhile are delivered once it has.
 */
export function startSandboxedWorker(scriptUrl: string, kind: WorkerKind): SandboxedWorker {
  const source = loaderSource(new URL(scriptUrl, location.href).href, kind);
  let worker: Worker | null = null;
  let blobUrl = "";
  let stopped = false;
  const queue: unknown[] = [];
  const handle: SandboxedWorker = {
    onmessage: null,
    onerror: null,
    postMessage(msg) {
      if (stopped) return;
      if (worker) worker.postMessage(msg);
      else queue.push(msg);
    },
    terminate() {
      stopped = true;
      queue.length = 0;
      worker?.terminate();
      worker = null;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    },
  };
  sandboxWindow().then(
    (win) => {
      if (stopped) return;
      // Made with the frame's own Blob, URL and Worker, so the worker belongs to the frame and inherits its policies.
      const w = win as Window & typeof globalThis;
      try {
        blobUrl = w.URL.createObjectURL(new w.Blob([source], { type: "text/javascript" }));
        worker = new w.Worker(blobUrl, kind === "module" ? { type: "module" } : undefined);
      } catch (err) {
        handle.onerror?.(`the program sandbox didn't start (${err instanceof Error ? err.message : String(err)})`);
        return;
      }
      worker.onmessage = (e) => handle.onmessage?.(e);
      worker.onerror = (e) => {
        e.preventDefault();
        handle.onerror?.(e.message || "unknown error", e);
      };
      for (const msg of queue.splice(0)) worker.postMessage(msg);
    },
    (err: unknown) => {
      if (stopped) return;
      handle.onerror?.(err instanceof Error ? err.message : String(err));
    },
  );
  return handle;
}
