/**
 * #33: a program from a share link gets only an allow-listed set of globals.
 * It used to reach `navigator.storage` (the origin private file system), so
 * one tap could write hundreds of MB that outlived the tab, and leave a
 * device ID that a different link's program could read back.
 *
 * These tests build worker-shaped globals (a real V8 context from `node:vm`
 * with web-API stand-ins on prototypes, the way browsers put them) and
 * check what's left after `blockWorkerApis`. The browser side is in
 * tests/e2e/workerSafety.spec.ts.
 */
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { ALLOWED_GLOBALS, blockWorkerApis, reachableGlobals, SAFE_NAVIGATOR_FIELDS } from "../../src/control/workerSafety";

const fn = () => {};

/** A worker-like global: a fresh V8 context whose prototype chain carries browser-style APIs. */
function workerLike() {
  const storage = { getDirectory: fn, estimate: fn, persist: fn };
  const realNavigator = {
    userAgent: "TestAgent/1.0",
    language: "en-GB",
    languages: ["en-GB", "en"],
    hardwareConcurrency: 4,
    storage,
    locks: { request: fn },
    gpu: {},
    usb: {},
    hid: {},
    serial: {},
    sendBeacon: fn,
  };
  // Like the browser's: `subtle` and `mark` live on prototypes, behind getters or as methods.
  const subtle = { digest: fn };
  const cryptoProto = { getRandomValues: (a: Uint8Array) => a.fill(7), randomUUID: () => "uuid" };
  Object.defineProperty(cryptoProto, "subtle", { get: () => subtle, configurable: true });
  const realCrypto = Object.create(cryptoProto) as object;
  const perfProto = { now: () => 42, mark: fn, getEntriesByType: fn };
  const realPerformance = Object.assign(Object.create(perfProto) as object, { timeOrigin: 1000 });
  const ctx = createContext({});
  const scope = runInContext("globalThis", ctx) as Record<string, unknown>;
  // EventTarget.prototype → WorkerGlobalScope.prototype → DedicatedWorkerGlobalScope.prototype → self.
  const eventTarget = { addEventListener: fn, removeEventListener: fn, dispatchEvent: fn };
  const workerGlobal = Object.create(eventTarget) as Record<string, unknown>;
  Object.defineProperty(workerGlobal, "navigator", { get: () => realNavigator, configurable: true, enumerable: true });
  Object.defineProperty(workerGlobal, "indexedDB", { get: () => ({ open: fn }), configurable: true });
  Object.assign(workerGlobal, { fetch: fn, importScripts: fn, close: fn, reportError: fn });
  const dedicated = Object.create(workerGlobal) as Record<string, unknown>;
  let handler: unknown = fn;
  Object.defineProperty(dedicated, "onmessage", { get: () => handler, set: (v) => (handler = v), configurable: true });
  Object.assign(dedicated, { postMessage: fn });
  Object.setPrototypeOf(dedicated, workerGlobal);
  // The context's global inherits from its own Object.prototype; slot the worker chain in between.
  const ctxObjectProto = Object.getPrototypeOf(scope) as object;
  Object.setPrototypeOf(eventTarget, ctxObjectProto);
  Object.setPrototypeOf(scope, dedicated);
  Object.assign(scope, {
    self: scope,
    console: { log: fn },
    setTimeout: fn,
    crypto: realCrypto,
    performance: realPerformance,
    TextEncoder: fn,
    TextDecoder: fn,
    Blob: fn,
    FileReader: fn,
    BroadcastChannel: fn,
    StorageManager: fn,
    FileSystemDirectoryHandle: fn,
    LockManager: fn,
    WebSocketStream: fn,
    caches: {},
    SomeApiABrowserAddsNextYear: fn,
  });
  return { scope, realNavigator, subtle, getHandler: () => handler, eventTarget, workerGlobal, dedicated };
}

describe("worker lockdown (#33): an allow-list, not a deny-list", () => {
  it("leaves a program only allowed globals, on the global and every prototype above it", () => {
    const { scope } = workerLike();
    expect(reachableGlobals(scope)).toContain("fetch"); // the stand-ins are reachable before
    blockWorkerApis(scope);
    const left = reachableGlobals(scope);
    expect(left.filter((n) => !ALLOWED_GLOBALS.includes(n))).toEqual([]);
    for (const name of ["fetch", "postMessage", "importScripts", "indexedDB", "caches", "BroadcastChannel", "FileReader", "StorageManager", "FileSystemDirectoryHandle", "LockManager", "WebSocketStream", "close", "reportError", "addEventListener", "dispatchEvent", "SomeApiABrowserAddsNextYear"]) {
      expect(scope[name], name).toBeUndefined();
    }
  });

  it("keeps every language global of a real V8 context, so programs and Python still run", () => {
    const { scope } = workerLike();
    const before = Object.getOwnPropertyNames(runInContext("globalThis", createContext({})) as object);
    blockWorkerApis(scope);
    for (const name of before) {
      if (name === "undefined") continue; // reads as undefined by definition
      if (name === "gc") continue; // Node's --expose-gc (the unit tests use it); no browser has it
      expect(ALLOWED_GLOBALS, `${name} is a language global`).toContain(name);
      expect(scope[name], name).toBeDefined();
    }
    for (const name of ["Math", "JSON", "Float64Array", "Promise", "WeakRef", "FinalizationRegistry", "console", "setTimeout", "performance", "TextEncoder", "TextDecoder", "crypto"]) {
      expect(scope[name], name).toBeDefined();
    }
  });

  it("replaces navigator with a frozen plain object: no storage, locks or devices", () => {
    const { scope, realNavigator } = workerLike();
    blockWorkerApis(scope);
    const nav = scope.navigator as Record<string, unknown>;
    expect(nav).not.toBe(realNavigator);
    expect(Object.keys(nav).sort()).toEqual([...SAFE_NAVIGATOR_FIELDS].sort());
    expect(nav).toEqual({ userAgent: "TestAgent/1.0", language: "en-GB", languages: ["en-GB", "en"] });
    expect(Object.isFrozen(nav)).toBe(true);
    expect(Object.isFrozen(nav.languages)).toBe(true);
    for (const name of ["storage", "locks", "gpu", "usb", "hid", "serial", "sendBeacon", "hardwareConcurrency"]) expect(nav[name], name).toBeUndefined();
    // The navigator can't be put back, and the prototype's getter is gone too.
    expect(() => {
      "use strict";
      (scope as { navigator: unknown }).navigator = realNavigator;
    }).toThrow();
    for (let p = Object.getPrototypeOf(scope) as object | null; p && p !== Object.prototype; p = Object.getPrototypeOf(p) as object | null) {
      const d = Object.getOwnPropertyDescriptor(p, "navigator");
      if (!d) continue;
      expect(d.get, "prototype getter").toBeUndefined();
      expect(d.value).not.toBe(realNavigator);
    }
  });

  it("replaces crypto and performance with frozen plain objects, so no prototype getter reaches subtle or marks", () => {
    const { scope, subtle } = workerLike();
    blockWorkerApis(scope);
    const crypto = scope.crypto as Record<string, unknown>;
    const perf = scope.performance as Record<string, unknown>;
    expect(Object.keys(crypto).sort()).toEqual(["getRandomValues", "randomUUID"]);
    expect(Object.keys(perf).sort()).toEqual(["now", "timeOrigin"]);
    expect(Object.isFrozen(crypto) && Object.isFrozen(perf)).toBe(true);
    // They still work (Python's random and clock use them).
    expect(Array.from((crypto.getRandomValues as (a: Uint8Array) => Uint8Array)(new Uint8Array(2)))).toEqual([7, 7]);
    expect((perf.now as () => number)()).toBe(42);
    expect(perf.timeOrigin).toBe(1000);
    // Their prototype is Object.prototype: nothing more to reach.
    for (const obj of [crypto, perf]) {
      expect(Object.getPrototypeOf(obj)).toBe(Object.prototype);
      for (const name of ["subtle", "mark", "getEntriesByType"]) expect(obj[name], name).toBeUndefined();
    }
    expect(JSON.stringify(Object.values(crypto))).not.toContain(JSON.stringify(subtle));
  });

  it("hides onmessage from the program, and the prototype's setter can't replace the handler", () => {
    const { scope, getHandler, dedicated } = workerLike();
    const mine = () => "mine";
    scope.onmessage = mine;
    blockWorkerApis(scope);
    // The handler stays where the worker put it (the browser's own listener), out of the program's reach.
    expect(scope.onmessage).toBeUndefined();
    expect(() => {
      (scope as { onmessage: unknown }).onmessage = fn;
    }).toThrow();
    const d = Object.getOwnPropertyDescriptor(dedicated, "onmessage");
    expect(d?.set).toBeUndefined();
    expect(d?.get).toBeUndefined();
    expect(getHandler()).toBe(mine);
  });

  it("removes an allowed global when the worker asks (the JavaScript worker drops WebAssembly)", () => {
    const { scope } = workerLike();
    blockWorkerApis(scope, ["WebAssembly"]);
    expect(scope.WebAssembly).toBeUndefined();
    expect(scope.Math).toBeDefined();
  });

  it("works on a global with no navigator or prototypes (a plain object)", () => {
    const scope: Record<string, unknown> = { onmessage: null, fetch: fn, Math };
    blockWorkerApis(scope);
    expect(scope.fetch).toBeUndefined();
    expect(scope.Math).toBe(Math);
    expect(scope.navigator).toEqual({});
  });
});
