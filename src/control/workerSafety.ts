/**
 * Locks down a program worker's global scope before any user code runs.
 * Programs can come from anyone's share link, so a program gets only what
 * a robot program needs: the JavaScript language itself, timers, a clock,
 * random numbers, text encoding and `console`. Everything else the browser
 * puts in a worker is removed by an **allow-list** (#33): storage (the
 * origin private file system behind `navigator.storage`, `indexedDB`,
 * `caches`), cross-tab signals (`navigator.locks`, `BroadcastChannel`),
 * devices (`navigator.gpu`, `usb`, `hid`, `serial`), the network, messaging
 * the page directly, starting more workers, and any API a browser adds
 * later. `navigator`, `performance` and `crypto` become frozen plain
 * objects with only the harmless parts (so their prototypes can't be used to
 * reach `storage`, `crypto.subtle` or `performance.mark`). Shared by the
 * JavaScript worker (./worker.ts) and the Python worker (./pyWorker.ts,
 * after Pyodide has loaded).
 *
 * No storage API is left, so two links' programs can't leave each other a
 * device ID there. Known gap: a program can still `import()` files from our
 * own site (the policies allow 'self'), which puts them in the browser's HTTP
 * cache. With `performance`'s resource list gone it can't read that back
 * directly, only by timing; closing it needs a stricter frame policy or an
 * interpreter without `import()` (see the #33 PR).
 *
 * This is defence in depth, not the only boundary: removing names can't
 * remove syntax such as `import("https://…")`. That is stopped by the page's
 * Content-Security-Policy (src/app/csp.ts), which the workers inherit
 * because they start from blob: URLs (./sandbox.ts).
 *
 * Pure: works on any object shaped like a global (a worker, or a plain
 * object in the Node unit tests). No DOM.
 */

/**
 * The language's own globals (ECMAScript). They give a program no way to
 * reach outside its worker. A name a newer engine adds is removed until
 * it's listed here, so the list fails closed.
 */
const LANGUAGE_GLOBALS = [
  "globalThis",
  "Infinity",
  "NaN",
  "undefined",
  "eval",
  "isFinite",
  "isNaN",
  "parseFloat",
  "parseInt",
  "decodeURI",
  "decodeURIComponent",
  "encodeURI",
  "encodeURIComponent",
  "escape",
  "unescape",
  "Object",
  "Function",
  "Array",
  "Number",
  "Boolean",
  "String",
  "Symbol",
  "BigInt",
  "Date",
  "RegExp",
  "Math",
  "JSON",
  "Reflect",
  "Proxy",
  "Promise",
  "Map",
  "Set",
  "WeakMap",
  "WeakSet",
  "WeakRef",
  "FinalizationRegistry",
  "Iterator",
  "Intl",
  "Temporal",
  "Atomics",
  "ArrayBuffer",
  "SharedArrayBuffer",
  "DataView",
  "Int8Array",
  "Uint8Array",
  "Uint8ClampedArray",
  "Int16Array",
  "Uint16Array",
  "Float16Array",
  "Int32Array",
  "Uint32Array",
  "Float32Array",
  "Float64Array",
  "BigInt64Array",
  "BigUint64Array",
  "Error",
  "AggregateError",
  "EvalError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "TypeError",
  "URIError",
  "SuppressedError",
  "DisposableStack",
  "AsyncDisposableStack",
  // Python needs it after loading; the JavaScript worker removes it (#84).
  "WebAssembly",
];

/** The few web APIs a program (or Pyodide, while running one) uses. */
const WEB_GLOBALS = [
  "self",
  "console",
  "setTimeout",
  "clearTimeout",
  "setInterval",
  "clearInterval",
  "queueMicrotask",
  // A frozen { now, timeOrigin } (no resource list, no marks).
  "performance",
  // A frozen { getRandomValues, randomUUID }: no `subtle` (#84).
  "crypto",
  "TextEncoder",
  "TextDecoder",
  "atob",
  "btoa",
  "location",
  // Kept for tests/e2e/sandbox.spec.ts, which checks that code loaded through
  // a blob: URL still can't reach another server. Known gap: Blob memory isn't
  // counted by the memory budget (./memoryBudget.ts), and a big one may be
  // spilled to disk by the browser until the worker ends.
  "URL",
  "URLSearchParams",
  "Blob",
  "isSecureContext",
  "crossOriginIsolated",
  // Replaced by a frozen plain object (SAFE_NAVIGATOR_FIELDS).
  "navigator",
  // Set to undefined: the worker's handler keeps getting ticks, but a
  // program can't call it (or replace it).
  "onmessage",
  // Chrome's old file-system constants, the numbers 0 and 1: locked by the
  // browser, and plain numbers reach nothing.
  "TEMPORARY",
  "PERSISTENT",
];

/** Every global a program may reach. Anything else is removed. */
export const ALLOWED_GLOBALS: readonly string[] = [...LANGUAGE_GLOBALS, ...WEB_GLOBALS];

/** What the program's `navigator` keeps: plain values, no storage, locks or devices. */
export const SAFE_NAVIGATOR_FIELDS: readonly string[] = ["userAgent", "language", "languages"];

/**
 * Globals that make or copy memory the program memory budget can't see
 * (./memoryBudget.ts, #84): structured clones (also through a
 * MessageChannel), responses, decompression and images. None of them is
 * on the allow-list, so both workers lose them anyway; they are named here
 * so the memory budget's tests and docs can point at them.
 */
export const UNCOUNTED_MEMORY_APIS: readonly string[] = [
  "structuredClone",
  "MessageChannel",
  "Response",
  "Request",
  "CompressionStream",
  "DecompressionStream",
  "OffscreenCanvas",
  "ImageData",
  "createImageBitmap",
];

const ALLOWED = new Set(ALLOWED_GLOBALS);

/** A frozen copy of the harmless fields of `nav` (or of nothing). */
function safeNavigator(nav: unknown): Readonly<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  if (nav && typeof nav === "object") {
    for (const name of SAFE_NAVIGATOR_FIELDS) {
      let value: unknown;
      try {
        value = (nav as Record<string, unknown>)[name];
      } catch {
        continue;
      }
      if (typeof value === "string" || typeof value === "number") out[name] = value;
      else if (Array.isArray(value)) out[name] = Object.freeze(value.filter((v) => typeof v === "string"));
    }
  }
  return Object.freeze(out);
}

/** A frozen { now, timeOrigin } from the real `performance` (Pyodide's clock). */
function safePerformance(perf: unknown): Readonly<Record<string, unknown>> | undefined {
  if (!perf || typeof perf !== "object") return undefined;
  const p = perf as { now?: unknown; timeOrigin?: unknown };
  const out: Record<string, unknown> = {};
  if (typeof p.now === "function") out.now = (p.now as () => number).bind(perf);
  if (typeof p.timeOrigin === "number") out.timeOrigin = p.timeOrigin;
  return Object.freeze(out);
}

/** A frozen { getRandomValues, randomUUID } from the real `crypto` (Python's random uses it). */
function safeCrypto(crypto: unknown): Readonly<Record<string, unknown>> | undefined {
  if (!crypto || typeof crypto !== "object") return undefined;
  const c = crypto as { getRandomValues?: unknown; randomUUID?: unknown };
  const out: Record<string, unknown> = {};
  if (typeof c.getRandomValues === "function") out.getRandomValues = (c.getRandomValues as (a: ArrayBufferView) => ArrayBufferView).bind(crypto);
  if (typeof c.randomUUID === "function") out.randomUUID = (c.randomUUID as () => string).bind(crypto);
  return Object.freeze(out);
}

/** Reads `name` from `obj`, or undefined if its getter throws. */
function read(obj: Record<string, unknown>, name: string): unknown {
  try {
    return obj[name];
  } catch {
    return undefined;
  }
}

function define(obj: object, name: string, value: unknown): void {
  try {
    Object.defineProperty(obj, name, { value, writable: false, configurable: false });
  } catch {
    // Locked by the browser: leave it. `reachableGlobals` still reports it,
    // and the e2e test fails on anything not allowed.
  }
}

/**
 * The global and each prototype above it, up to (not including) the last
 * one, Object.prototype (of whichever realm `scope` belongs to).
 */
function chain(scope: object): object[] {
  const out: object[] = [];
  for (let obj: object | null = scope; obj && Object.getPrototypeOf(obj) !== null; obj = Object.getPrototypeOf(obj) as object | null) out.push(obj);
  return out;
}

/**
 * Remove everything not in ALLOWED_GLOBALS from `scope` and from each
 * prototype above it (so `Object.getPrototypeOf(self).postMessage` and a
 * prototype's getter called on `self` are gone too); replace `navigator`,
 * `performance` and `crypto` with frozen plain objects; and set `onmessage`
 * to undefined (the handler already assigned keeps receiving ticks, but a
 * program can neither call nor replace it). `remove` names allowed globals
 * to remove in this worker only (the JavaScript worker removes WebAssembly).
 */
export function blockWorkerApis(scope: object, remove: readonly string[] = []): void {
  const removed = new Set(remove);
  const s = scope as Record<string, unknown>;
  // Read what we keep before any prototype getter is shadowed.
  const replaced: Record<string, unknown> = {
    navigator: safeNavigator(read(s, "navigator")),
    performance: safePerformance(read(s, "performance")),
    crypto: safeCrypto(read(s, "crypto")),
    onmessage: undefined,
  };
  // Also shadow `subtle` on the real crypto, in case something captured it
  // before the lockdown (#84). Its prototype's getter is out of reach once
  // the global's `crypto` is the frozen copy.
  const realCrypto = read(s, "crypto");
  if (realCrypto && typeof realCrypto === "object") define(realCrypto, "subtle", undefined);

  for (const obj of chain(scope)) {
    const own = obj === scope;
    for (const name of Object.getOwnPropertyNames(obj)) {
      // A prototype's `constructor` is its interface: harmless, since every
      // prototype on this chain is cleared here.
      if (!own && name === "constructor") continue;
      if (Object.prototype.hasOwnProperty.call(replaced, name)) define(obj, name, replaced[name]);
      else if (!ALLOWED.has(name) || removed.has(name)) define(obj, name, undefined);
    }
  }
  // Some engines keep these on a prototype only: give the global its own copies too.
  for (const [name, value] of Object.entries(replaced)) define(scope, name, value);
}

/**
 * The names a program can reach on `scope` and the prototypes above it,
 * sorted. A name counts when its value, or its getter called on `scope`
 * (as `Object.getOwnPropertyDescriptor(proto, name).get.call(self)` would),
 * gives anything but `undefined`. The e2e test runs the same walk inside a
 * real worker and checks the result against ALLOWED_GLOBALS.
 */
export function reachableGlobals(scope: object): string[] {
  const names = new Set<string>();
  for (const obj of chain(scope)) {
    for (const name of Object.getOwnPropertyNames(obj)) {
      if (obj !== scope && name === "constructor") continue;
      const d = Object.getOwnPropertyDescriptor(obj, name);
      let value: unknown = d?.value;
      if (d?.get) {
        try {
          value = d.get.call(scope);
        } catch {
          value = undefined;
        }
      }
      if (value !== undefined || d?.set) names.add(name);
    }
  }
  return [...names].sort();
}
