/**
 * Removes what a controller program doesn't need from a worker's global
 * scope, before any user code runs: messaging the page directly, starting
 * more workers, storage, and the network (no tracking beacons from someone
 * else's code, since programs can come from share links). Shared by the
 * JavaScript worker (./worker.ts) and the Python worker (./pyWorker.ts).
 *
 * This is defence in depth, not the boundary: a deny-list can't remove
 * syntax such as `import("https://…")`. That is stopped by the page's
 * Content-Security-Policy (src/app/csp.ts), which the workers inherit
 * because they start from blob: URLs (./sandbox.ts).
 */

const BLOCKED = [
  "postMessage",
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "importScripts",
  "Worker",
  "SharedWorker",
  "BroadcastChannel",
  "indexedDB",
  "caches",
  "WebTransport",
  "RTCPeerConnection",
  // Fonts load from URLs too.
  "FontFace",
  "fonts",
];

/**
 * Globals that make or copy memory the program memory budget can't see
 * (./memoryBudget.ts, #84): structured clones (also through a
 * MessageChannel), responses, decompression and images. Neither worker's
 * programs need them; each worker removes them once its runtime has loaded.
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

/**
 * Shadow each blocked API on `scope` and its prototypes, and lock `onmessage` to its current handler.
 * `extra` names more globals to remove in this worker only.
 */
export function blockWorkerApis(scope: object, extra: readonly string[] = []): void {
  const blocked = [...BLOCKED, ...extra];
  // Shadow each one on the global and on its prototypes (so
  // `Object.getPrototypeOf(self).postMessage` is gone too).
  for (let obj: object | null = scope; obj && obj !== Object.prototype; obj = Object.getPrototypeOf(obj)) {
    for (const name of blocked) {
      if (obj !== scope && !Object.prototype.hasOwnProperty.call(obj, name)) continue;
      try {
        Object.defineProperty(obj, name, { value: undefined, writable: false, configurable: false });
      } catch {
        // Locked by the browser: leave it (the page checks every reply anyway).
      }
    }
  }
  // crypto.subtle makes copies the memory budget can't see (#84), and programs
  // don't need it. crypto.getRandomValues stays (Python's random uses it).
  try {
    const crypto = (scope as { crypto?: object }).crypto;
    if (crypto) Object.defineProperty(crypto, "subtle", { value: undefined, writable: false, configurable: false });
  } catch {
    // Locked by the browser: leave it.
  }
  // Keep the handler: a program assigning `onmessage` can't take over ticks.
  try {
    const handler = (scope as { onmessage?: unknown }).onmessage;
    Object.defineProperty(scope, "onmessage", { value: handler, writable: false, configurable: false });
  } catch {
    // Older engines: the handler stays assignable; the page still checks every reply.
  }
}
