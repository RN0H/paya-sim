/**
 * #84: a program from a share link can't keep unlimited memory. The worker
 * wraps the bulk allocators with a byte counter (src/control/memoryBudget.ts)
 * and the runners stop a program that went over its budget with a plain
 * message. Each case here installs the budget in a fresh JavaScript realm
 * (node:vm), so Node's own globals are untouched, and runs "program" code
 * inside it. The worker itself is covered by tests/e2e/memoryBudget.spec.ts.
 */
import { createContext, runInContext, type Context } from "node:vm";
import { beforeAll, describe, expect, it } from "vitest";
import { loadPyodide } from "pyodide";
import { MEMORY_MESSAGE, PROGRAM_MEMORY_BUDGET_BYTES, type Reply, type TickMessage } from "../../src/control/api";
import { installMemoryBudget, wasmDeclaresMemory, type MemoryMeter } from "../../src/control/memoryBudget";
import { ProgramRunner } from "../../src/control/program";
import { blockWorkerApis, UNCOUNTED_MEMORY_APIS } from "../../src/control/workerSafety";
import { PythonRunner, pythonHeapBytes, pythonModule, type PythonRuntime } from "../../src/control/python";

const MB = 1024 * 1024;

/** A fresh realm with a budget of `budget` bytes, and a way to run code in it. */
function realm(budget = 10 * MB, before = ""): { meter: MemoryMeter; run: (code: string) => unknown; ctx: Context } {
  const ctx = createContext({});
  if (before) runInContext(before, ctx);
  const scope = runInContext("globalThis", ctx) as Record<string, unknown>;
  const meter = installMemoryBudget(scope, budget, MEMORY_MESSAGE);
  return { meter, ctx, run: (code) => runInContext(code, ctx) };
}

/** Run `code`; return the error's message if it threw. */
function thrown(run: (code: string) => unknown, code: string): string | null {
  try {
    run(code);
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}

describe("memory budget: what it counts", () => {
  it("counts typed arrays and buffers, and refuses one that would go over before making it", () => {
    const { meter, run } = realm(10 * MB);
    expect(run("const a = new Float64Array(1024); a[3] = 2.5; a[3] + a.length")).toBe(1026.5);
    expect(meter.used).toBe(8 * 1024);
    run("new ArrayBuffer(1 << 20)");
    expect(meter.used).toBe(8 * 1024 + MB);
    expect(meter.tripped).toBe(false);
    expect(thrown(run, "new Uint8Array(20 * 1024 * 1024)")).toBe(MEMORY_MESSAGE);
    expect(meter.tripped).toBe(true);
    // Refused before it was made: the counter didn't take it.
    expect(meter.used).toBe(8 * 1024 + MB);
  });

  it("stops a program that keeps 1 MB on every tick, and stays stopped", () => {
    const { meter, run } = realm(10 * MB);
    run("globalThis.keep = []; globalThis.loop = () => { const a = new Float64Array(1 << 17); a.fill(1); keep.push(a); }");
    let ticks = 0;
    while (thrown(run, "loop()") === null) ticks++;
    expect(ticks).toBe(10);
    expect(meter.tripped).toBe(true);
    // Once tripped, even a tiny allocation is refused.
    expect(thrown(run, "new Uint8Array(1)")).toBe(MEMORY_MESSAGE);
  });

  it("a view over an existing buffer is free", () => {
    const { meter, run } = realm();
    run("globalThis.buf = new ArrayBuffer(1024)");
    run("for (let i = 0; i < 100000; i++) new Uint8Array(buf, 0, 16), new DataView(buf), buf.byteLength");
    expect(meter.used).toBe(1024);
    run("for (let i = 0; i < 1000; i++) new Float64Array(buf).subarray(1, 3)");
    expect(meter.used).toBe(1024);
  });

  it("every way to a new typed array or buffer is counted: .constructor, from, of, copies and subclasses", () => {
    const { meter, run } = realm(100 * MB);
    expect(run("Float64Array.prototype.constructor === Float64Array && new Float64Array(1).constructor === Float64Array")).toBe(true);
    const counts: [string, number][] = [
      ["new (new Uint8Array(1).constructor)(1000)", 1000],
      ["Uint16Array.from({ length: 500 })", 1000],
      ["Int32Array.of(...Array.from({ length: 100 }, (_, i) => i))", 400],
      ["new Uint8Array(1000).slice()", 2000],
      ["new Float32Array(100).map((x) => x + 1)", 800],
      ["new Float32Array(100).filter(() => true)", 800],
      ["new Float64Array(100).toReversed()", 1600],
      ["new Float64Array(100).toSorted()", 1600],
      ["new Float64Array(100).with(0, 1)", 1600],
      ["new ArrayBuffer(4096).slice(0, 2048)", 6144],
      ["new (class Big extends Float64Array {})(1000)", 8000],
      ["Reflect.construct(Int16Array, [1000], Object)", 2000],
      ["new BigInt64Array(Array.from({ length: 100 }, () => 1n))", 800],
      ["new Uint8Array(new Set(Array.from({ length: 100 }, (_, i) => i)))", 100],
      ["new Uint8Array(Array.from({ length: 100 }, (_, i) => i))", 100],
      ["new Uint8Array(new Uint32Array(100))", 500],
      // Tiny arrays (64 bytes or less) aren't counted: they have no buffer of their own.
      ["new Uint8Array(64); Int32Array.of(1, 2, 3)", 0],
    ];
    for (const [code, bytes] of counts) {
      const before = meter.used;
      run(code);
      expect(meter.used - before, code).toBe(bytes);
    }
  });

  it("a size can't say one thing to the counter and another to the engine", () => {
    const { meter, run } = realm(10 * MB);
    // valueOf is read once: the buffer gets the size the counter saw.
    run("globalThis.n = 0; globalThis.liar = { valueOf() { return n++ ? 512 * 1024 * 1024 : 80; } }");
    expect(run("new ArrayBuffer(liar).byteLength")).toBe(80);
    expect(meter.used).toBe(80);
    // A length getter on an array-like is read once too.
    run("globalThis.k = 0; globalThis.likeArr = { get length() { return k++ ? 1e9 : 40; } }");
    expect(run("new Float64Array(likeArr).length")).toBe(40);
    expect(meter.used).toBe(80 + 320);
    // So is a growable buffer's maximum.
    run("globalThis.m = 0; globalThis.opts = { get maxByteLength() { return m++ ? 1e9 : 640; } }");
    expect(run("new ArrayBuffer(16, opts).maxByteLength")).toBe(640);
    expect(meter.used).toBe(80 + 320 + 640);
  });

  it("a typed array's true length is counted, not a length it was given", () => {
    const { meter, run } = realm(10 * MB);
    run("globalThis.v = new Uint8Array(2 * 1024 * 1024); Object.defineProperty(v, 'length', { value: 0 })");
    expect(meter.used).toBe(2 * MB);
    // 16 MB, whatever `v.length` says: refused before it's made.
    expect(thrown(run, "new Float64Array(v)")).toBe(MEMORY_MESSAGE);
    expect(meter.used).toBe(2 * MB);
  });

  it("an array behind a Proxy is read item by item and refused as it grows", () => {
    const { meter, run } = realm(10 * MB);
    // Says 0 the first time and 4 million after: the engine only ever sees what the counter read.
    run("globalThis.c = 0; globalThis.p = new Proxy([], { get(t, k) { return k === 'length' ? (c++ ? 4e6 : 0) : Reflect.get(t, k); } })");
    expect(run("new Float64Array(p).length")).toBe(0);
    expect(meter.used).toBe(0);
    // Says 4 million every time: refused as it's read, long before 4 million items.
    run("globalThis.q = new Proxy([], { get(t, k) { return k === 'length' ? 4e6 : Reflect.get(t, k); } })");
    expect(thrown(run, "new Float64Array(q)")).toBe(MEMORY_MESSAGE);
    expect(meter.used).toBe(0);
  });

  it("a huge array-like is refused before anything is copied", () => {
    const { run } = realm(10 * MB);
    const start = performance.now();
    expect(thrown(run, "new Uint8Array({ length: 2e8 })")).toBe(MEMORY_MESSAGE);
    expect(performance.now() - start).toBeLessThan(200);
  });

  it("a growable buffer counts its maximum up front, and transfer() counts its new size (and keeps the maximum)", () => {
    const { meter, run } = realm(10 * MB);
    expect(thrown(run, "new ArrayBuffer(8, { maxByteLength: 64 * 1024 * 1024 })")).toBe(MEMORY_MESSAGE);
    expect(meter.used).toBe(0);
    const { meter: m2, run: r2 } = realm(10 * MB);
    r2("globalThis.b = new ArrayBuffer(8, { maxByteLength: 1024 }); b.resize(1024)");
    expect(m2.used).toBe(1024);
    r2("new ArrayBuffer(16).transfer(4096)");
    expect(m2.used).toBe(1024 + 16 + 4096);
    r2("globalThis.g = new ArrayBuffer(0, { maxByteLength: 4096 }).transfer(0)");
    expect(m2.used).toBe(1024 + 16 + 4096 + 4096 + 4096);
    expect(thrown(r2, "new ArrayBuffer(8).transfer(64 * 1024 * 1024)")).toBe(MEMORY_MESSAGE);
    // A resizable buffer moved with transfer(): its maximum is counted again, so it can't grow unseen.
    const { run: r3 } = realm(10 * MB);
    expect(thrown(r3, "new ArrayBuffer(0, { maxByteLength: 6 * 1024 * 1024 }).transfer(0)")).toBe(MEMORY_MESSAGE);
  });

  it("plain arrays are left alone: Array and [].constructor keep their identity", () => {
    const { meter, run } = realm(10 * MB);
    expect(run("[].constructor === Array && Array.prototype.constructor === Array && Array.isArray(Array(3))")).toBe(true);
    run("Array(1000); [1, 2, 3].map((x) => x * 2).filter(Boolean).slice(1)");
    expect(meter.used).toBe(0);
  });

  it("WebAssembly memories are counted in 64 KiB pages, at creation and on grow", () => {
    const { meter, run } = realm(2 * MB, "globalThis.theirs = new WebAssembly.Memory({ initial: 1 })");
    run("globalThis.mem = new WebAssembly.Memory({ initial: 2, maximum: 100 })");
    expect(meter.used).toBe(2 * 65536);
    run("mem.grow(3)");
    expect(meter.used).toBe(5 * 65536);
    // Without limitWasm, memory made before the budget grows freely.
    run("theirs.grow(50)");
    expect(meter.used).toBe(5 * 65536);
    expect(thrown(run, "mem.grow(95)")).toBe(MEMORY_MESSAGE);
    expect(run("mem.buffer.byteLength")).toBe(5 * 65536);
  });

  it("with limitWasm, memory made before the budget (Pyodide's heap) can't grow past it, and modules can't bring their own", () => {
    const realmWasm = () => {
      const ctx = createContext({});
      runInContext("globalThis.theirs = new WebAssembly.Memory({ initial: 1 })", ctx);
      const meter = installMemoryBudget(runInContext("globalThis", ctx) as Record<string, unknown>, 2 * MB, MEMORY_MESSAGE, { limitWasm: true });
      return { meter, run: (code: string) => runInContext(code, ctx) };
    };
    const { meter, run } = realmWasm();
    run("theirs.grow(10)");
    expect(meter.used).toBe(0);
    expect(thrown(run, "theirs.grow(30)")).toBe(MEMORY_MESSAGE);
    expect(meter.tripped).toBe(true);

    const { meter: m2, run: r2 } = realmWasm();
    // A module with no memory of its own (imports nothing) compiles.
    expect(r2("new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])) instanceof WebAssembly.Module")).toBe(true);
    // One with a memory section (one memory, 1 page minimum) is refused, from bytes in any form.
    const withMemory = "[0, 97, 115, 109, 1, 0, 0, 0, 5, 3, 1, 0, 1]";
    expect(thrown(r2, `new WebAssembly.Module(new Uint8Array(${withMemory}))`)).toBe(MEMORY_MESSAGE);
    expect(thrown(r2, `new WebAssembly.Module(new Uint8Array(${withMemory}).buffer)`)).toBe(MEMORY_MESSAGE);
    expect(m2.tripped).toBe(true);
    // A module's own constructor is the checked one too.
    const { run: r4 } = realmWasm();
    expect(r4("new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).constructor === WebAssembly.Module")).toBe(true);
    expect(thrown(r4, `new (new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).constructor)(new Uint8Array(${withMemory}))`)).toBe(MEMORY_MESSAGE);
    const { run: r3 } = realmWasm();
    return expect(r3(`WebAssembly.instantiate(new Uint8Array(${withMemory}))`)).rejects.toThrow(MEMORY_MESSAGE);
  });

  it("finds a memory section in a WebAssembly binary", () => {
    const head = [0, 97, 115, 109, 1, 0, 0, 0];
    expect(wasmDeclaresMemory(new Uint8Array(head))).toBe(false);
    expect(wasmDeclaresMemory(new Uint8Array([...head, 5, 3, 1, 0, 1]))).toBe(true);
    // An empty memory section, and a memory only imported (import section, id 2), are fine.
    expect(wasmDeclaresMemory(new Uint8Array([...head, 5, 1, 0]))).toBe(false);
    expect(wasmDeclaresMemory(new Uint8Array([...head, 2, 11, 1, 1, 109, 3, 109, 101, 109, 2, 0, 1, 0]))).toBe(false);
    // Another section first (type section, empty) is skipped.
    expect(wasmDeclaresMemory(new Uint8Array([...head, 1, 1, 0, 5, 3, 1, 0, 1]))).toBe(true);
  });

  it("a program can't put the originals back", () => {
    const { meter, run } = realm(10 * MB);
    run("try { Float64Array = function () {}; } catch {}; try { delete globalThis.ArrayBuffer; } catch {}");
    run("try { Object.defineProperty(Uint8Array.prototype, 'constructor', { value: Object }); } catch {}");
    run("try { ArrayBuffer.prototype.transfer = function () { return 1; }; } catch {}");
    run("try { Object.getPrototypeOf(Uint8Array).prototype.slice = function () { return 1; }; } catch {}");
    run("new Float64Array(100); new ArrayBuffer(100); new (new Uint8Array(0).constructor)(100); new Uint8Array(100).slice()");
    expect(meter.used).toBe(800 + 100 + 100 + 200);
  });

  describe("kept memory can't slip out of the count (with the garbage collector running)", () => {
    // Needs a garbage collector we can call: vite.config.ts runs the unit tests with --expose-gc.
    const gc = (globalThis as { gc?: () => void }).gc!;
    /** Run `tick` until it's refused (gives the tick count) or 40 ticks pass (gives -1), collecting between ticks. */
    async function ticksUntilStopped(run: (code: string) => unknown, tick: string): Promise<number> {
      for (let i = 0; i < 40; i++) {
        if (thrown(run, tick) !== null) return i;
        gc();
        await new Promise((r) => setTimeout(r, 2));
      }
      return -1;
    }
    const cases: [string, string, string][] = [
      ["keeping only the buffer", "globalThis.keep = []", "keep.push(new Float64Array(1 << 17).buffer)"],
      ["keeping a subarray", "globalThis.keep = []", "keep.push(new Float64Array(1 << 17).subarray(0))"],
      [
        "copying with constructor set to undefined",
        "globalThis.keep = []; globalThis.src = new Uint8Array(1 << 20); Object.defineProperty(src, 'constructor', { value: undefined })",
        "keep.push(src.slice())",
      ],
      [
        "copying with species set to undefined",
        "globalThis.keep = []; globalThis.src = new Uint8Array(1 << 20); Object.defineProperty(src, 'constructor', { value: { [Symbol.species]: undefined } })",
        "keep.push(src.map((x) => x))",
      ],
      [
        "copying a buffer with constructor set to undefined",
        "globalThis.keep = []; globalThis.src = new ArrayBuffer(1 << 20); Object.defineProperty(src, 'constructor', { value: undefined })",
        "keep.push(src.slice())",
      ],
      ["toReversed copies", "globalThis.keep = []; globalThis.src = new Uint8Array(1 << 20)", "keep.push(src.toReversed())"],
    ];
    for (const [what, setup, tick] of cases) {
      it(what, async () => {
        expect(typeof gc).toBe("function");
        const { meter, run } = realm(10 * MB);
        run(setup);
        const ticks = await ticksUntilStopped(run, tick);
        expect(ticks).toBeGreaterThanOrEqual(8);
        expect(ticks).toBeLessThanOrEqual(10);
        expect(meter.tripped).toBe(true);
      });
    }
  });

});

describe("memory budget: APIs that copy memory out of sight are removed", () => {
  it("structured clones, message channels, responses, decompression, images and crypto.subtle go; getRandomValues stays", () => {
    const fn = () => {};
    const crypto = { subtle: {}, getRandomValues: fn };
    const scope: Record<string, unknown> = { onmessage: null, crypto, Blob: fn };
    for (const name of UNCOUNTED_MEMORY_APIS) scope[name] = fn;
    blockWorkerApis(scope, UNCOUNTED_MEMORY_APIS);
    for (const name of ["structuredClone", "MessageChannel", "Response", "DecompressionStream", "OffscreenCanvas", "ImageData", "createImageBitmap"]) {
      expect(scope[name], name).toBeUndefined();
    }
    expect(crypto.subtle).toBeUndefined();
    expect(crypto.getRandomValues).toBe(fn);
  });
});

describe("memory budget: the runner stops the program", () => {
  function ticker(code: string, overBudget: () => boolean) {
    const runner = new ProgramRunner(undefined, overBudget);
    let seq = 0;
    return (): Reply => {
      const msg: TickMessage = { type: "tick", seq: ++seq, time: seq / 50, sensors: {} };
      if (seq === 1) msg.code = code;
      return runner.handle(msg);
    };
  }

  it("with the plain message, even if the program caught the allocation error", () => {
    let over = false;
    const tick = ticker("let n = 0; function loop() { n++; try { robot.setWheels(0.5, 0.5); } catch (e) {} }", () => over);
    expect(tick()).toMatchObject({ type: "cmd" });
    expect(tick()).toMatchObject({ type: "cmd", left: 0.5 });
    over = true;
    expect(tick()).toEqual({ type: "error", seq: 3, kind: "runtime", line: null, message: MEMORY_MESSAGE, logs: [] });
    expect(tick()).toMatchObject({ type: "error", message: MEMORY_MESSAGE });
  });

  it("the budget is 256 MB, and the message is plain words", () => {
    expect(PROGRAM_MEMORY_BUDGET_BYTES).toBe(256 * MB);
    expect(MEMORY_MESSAGE).toMatch(/^Your program stopped: it kept too much memory \(more than 256 MB\)/);
    expect(MEMORY_MESSAGE).not.toMatch(/heap|ArrayBuffer|RangeError|alloc/i);
  });
});

describe("memory budget: Python", () => {
  let py: PythonRuntime;
  beforeAll(async () => {
    py = (await loadPyodide()) as unknown as PythonRuntime;
  }, 60_000);

  it("reads Pyodide's heap, which grows as a program keeps things", () => {
    expect(pythonHeapBytes({})).toBe(0);
    expect(pythonHeapBytes(null)).toBe(0);
    const mod = pythonModule(py);
    const before = pythonHeapBytes(mod);
    expect(before).toBeGreaterThan(MB);
    py.runPython("_test_keep = [bytearray(1 << 20) for _ in range(40)]");
    expect(pythonHeapBytes(mod)).toBeGreaterThanOrEqual(before + 30 * MB);
    py.runPython("del _test_keep");
  });

  it("a program that keeps 1 MB on every tick is stopped with the plain message", () => {
    const mod = pythonModule(py);
    const limit = pythonHeapBytes(mod) + 32 * MB;
    const runner = new PythonRunner(py, () => pythonHeapBytes(mod) > limit);
    const code = ["keep = []", "def loop():", "    robot.set_wheels(0.5, 0.5)", "    keep.append(bytearray(1 << 20))"].join("\n");
    let reply: Reply = { type: "cmd", seq: 0, left: 0, right: 0, logs: [] };
    let seq = 0;
    while (reply.type === "cmd" && seq < 200) {
      const msg: TickMessage = { type: "tick", seq: ++seq, time: seq / 50, sensors: {} };
      if (seq === 1) msg.code = code;
      reply = runner.handle(msg);
    }
    expect(reply).toMatchObject({ type: "error", kind: "runtime", line: null, message: MEMORY_MESSAGE });
    // 32 MB past the heap's size, plus the ~40 MB the test above freed (the heap only grows, and is reused).
    expect(seq).toBeGreaterThan(32);
    expect(seq).toBeLessThan(32 + 50);
    // It stays stopped.
    expect(runner.handle({ type: "tick", seq: ++seq, time: 9, sensors: {} })).toMatchObject({ type: "error" });
  });

  it("the heap is still read after a program replaces pyodide._module (read before any user code)", () => {
    const mod = pythonModule(py);
    const runner = new PythonRunner(py, () => pythonHeapBytes(mod) === 0);
    const reply = runner.handle({ type: "tick", seq: 1, time: 0, sensors: {}, code: "import pyodide_js\npyodide_js._module = None\n" });
    expect(reply).toMatchObject({ type: "cmd" });
    expect(pythonHeapBytes(mod)).toBeGreaterThan(MB);
  });
});
