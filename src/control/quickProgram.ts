/**
 * Runs a JavaScript controller program inside QuickJS, a small JavaScript
 * interpreter compiled to WebAssembly, with a hard memory limit (#174).
 *
 * Why: programs come from anyone's share link. In the browser's own engine
 * a program can keep plain arrays, objects or strings until the whole page
 * crashes (about 10 s on a desktop, sooner on a phone), and a browser gives
 * a worker no way to read or cap its own heap. Here every value the program
 * makes lives in one WebAssembly memory that can't grow past
 * `PROGRAM_MEMORY_BUDGET_BYTES` (plus a margin for the allocator's own
 * growth steps, see `memoryPages`), so nothing a program does can take more.
 * A program that needs more is stopped with MEMORY_MESSAGE, even if it
 * caught the error.
 *
 * The program sees the same things as before: `robot`, `console`, the
 * language's own globals, and frozen `navigator` / `crypto` / `performance`
 * objects with only the harmless parts (./workerSafety.ts). It has no
 * network, storage, messaging or `import()` at all: none of them exist in
 * the interpreter. Logs and error messages are cut to size inside the
 * interpreter, with built-ins saved before user code runs, so the page only
 * ever copies small strings out (#177).
 *
 * Same program shape and replies as ./program.ts (Arduino-like: top-level
 * code once, then `loop()` on every tick). Pure: no DOM; unit tests load the
 * same WebAssembly file in Node.
 */
import { newQuickJSWASMModuleFromVariant, newVariant, type QuickJSContext, type QuickJSHandle, type QuickJSRuntime } from "quickjs-emscripten-core";
import baseVariant from "@jitl/quickjs-wasmfile-release-sync";
import {
  MAX_LOG_CHARS,
  MAX_LOG_LINES,
  MEMORY_MESSAGE,
  PROGRAM_MEMORY_BUDGET_BYTES,
  type ProgramError,
  type Reply,
  type TickMessage,
} from "./api";

const PAGE_BYTES = 65536;
/** The interpreter's starting memory (what its WebAssembly file asks for). */
const INITIAL_PAGES = 256;
/**
 * The memory's hard maximum. The allocator grows memory in steps up to 20%
 * bigger than it needs, so the maximum is the budget plus 25%: a step that
 * fails then always means the program needed more than the budget.
 */
export const memoryPages = (budget: number): number => Math.ceil((budget * 1.25) / PAGE_BYTES);
/**
 * How deep the interpreter's own stack may go, in bytes (about 350 nested
 * calls). Kept small so it runs out before the browser's thread stack does,
 * also in Safari's smaller worker stacks.
 */
export const QUICKJS_STACK_BYTES = 64 * 1024;
/** File name user code is evaluated under, to find its frames in stack traces. */
const PROGRAM_FILE = "program.js";
/** The wrapper puts user line 1 on file line 2. */
const HEADER = '(function (robot, console) {"use strict";\n';
const FOOTER = '\n;return typeof loop === "function" ? loop : null;\n})';

export const RECURSION_MESSAGE = "A function keeps calling itself without stopping (too much recursion).";

/** What a program can learn about the device, captured by the worker before it locks down. */
export interface QuickHost {
  now(): number;
  timeOrigin: number;
  /** `n` (at most 65536) random bytes. */
  randomBytes(n: number): Uint8Array;
  navigator: { userAgent: string; language: string; languages: readonly string[] };
}

/** One interpreter in its own capped memory. One per program run. */
export interface QuickEngine {
  readonly runtime: QuickJSRuntime;
  readonly context: QuickJSContext;
  /** True once the memory couldn't grow (a program asked for more than the budget). Never resets. */
  readonly tripped: () => boolean;
  /** Bytes of the capped memory in use by the interpreter now (its high-water mark). */
  readonly memoryBytes: () => number;
}

/**
 * Start an interpreter from its compiled WebAssembly module, in a fresh
 * memory capped at `budget` (+25%, see `memoryPages`).
 */
export async function startQuickEngine(wasm: WebAssembly.Module, budget = PROGRAM_MEMORY_BUDGET_BYTES): Promise<QuickEngine> {
  const memory = new WebAssembly.Memory({ initial: INITIAL_PAGES, maximum: Math.max(INITIAL_PAGES, memoryPages(budget)) });
  let tripped = false;
  // The allocator grows memory through this object's grow(): a failure is the budget.
  const grow = memory.grow.bind(memory);
  Object.defineProperty(memory, "grow", {
    value: (pages: number): number => {
      try {
        return grow(pages);
      } catch (err) {
        tripped = true;
        throw err;
      }
    },
  });
  const mod = await newQuickJSWASMModuleFromVariant(newVariant(baseVariant, { wasmModule: wasm, wasmMemory: memory }));
  const runtime = mod.newRuntime();
  runtime.setMaxStackSize(QUICKJS_STACK_BYTES);
  const context = runtime.newContext();
  return { runtime, context, tripped: () => tripped, memoryBytes: () => memory.buffer.byteLength };
}

/**
 * The robot API, console and safe globals, written in JavaScript and run
 * inside the interpreter before user code. It saves every built-in it uses
 * first, so a program that replaces `String.prototype.slice` (say) can't
 * switch off the caps. Returns the internal object the runner drives; user
 * code never sees it.
 */
const PRELUDE = String.raw`(function (host, env) {
  "use strict";
  const call = Function.prototype.call;
  const uncurry = (f) => call.bind(f);
  const sliceS = uncurry(String.prototype.slice);
  const toFixed = uncurry(Number.prototype.toFixed);
  const pushA = uncurry(Array.prototype.push);
  const execR = uncurry(RegExp.prototype.exec);
  const S = String, N = Number, isInteger = Number.isInteger, isFiniteN = Number.isFinite;
  const stringify = JSON.stringify, freeze = Object.freeze, keys = Object.keys, defineProperty = Object.defineProperty;
  const hasOwn = uncurry(Object.prototype.hasOwnProperty);
  const ErrorC = Error, RangeErrorC = RangeError, TypeErrorC = TypeError, InternalErrorC = InternalError;
  const U8 = Uint8Array, typedArrayProto = Object.getPrototypeOf(Int8Array.prototype);
  const taTag = uncurry(Object.getOwnPropertyDescriptor(typedArrayProto, Symbol.toStringTag).get);
  const taBuffer = uncurry(Object.getOwnPropertyDescriptor(typedArrayProto, "buffer").get);
  const taOffset = uncurry(Object.getOwnPropertyDescriptor(typedArrayProto, "byteOffset").get);
  const taLength = uncurry(Object.getOwnPropertyDescriptor(typedArrayProto, "byteLength").get);
  const u8Set = uncurry(U8.prototype.set);
  const min = Math.min, max = Math.max;
  const MAX_LINES = ${MAX_LOG_LINES}, MAX_CHARS = ${MAX_LOG_CHARS};
  const FRAME = /${PROGRAM_FILE.replace(".", "\\.")}:(\d+)/;

  function show(v) {
    if (typeof v === "string") return v;
    if (typeof v === "number") return isInteger(v) ? S(v) : S(N(toFixed(v, 4)));
    try {
      const s = stringify(v);
      return s === undefined ? S(v) : s;
    } catch (e) {
      try { return S(v); } catch (e2) { return "?"; }
    }
  }
  const cap = (s, n) => (s.length > n ? sliceS(s, 0, n - 1) + "\u2026" : s);

  let left = 0, right = 0, time = 0, sensors = {}, logs = [];

  class RobotUsageError extends ErrorC {}
  defineProperty(RobotUsageError.prototype, "name", { value: "RobotUsageError" });
  const clamp1 = (v) => max(-1, min(1, v));

  const robot = freeze({
    setWheels(l, r) {
      if (typeof l !== "number" || typeof r !== "number" || !isFiniteN(l) || !isFiniteN(r)) {
        throw new RobotUsageError("robot.setWheels(left, right) needs two numbers from -1 to 1, like robot.setWheels(0.5, 0.5). It got (" + cap(show(l), 60) + ", " + cap(show(r), 60) + ").");
      }
      left = clamp1(l);
      right = clamp1(r);
    },
    read(name) {
      if (typeof name === "string" && hasOwn(sensors, name)) return sensors[name];
      const have = keys(sensors);
      let list = "This robot has no sensors (add some in the builder).";
      if (have.length) {
        list = "This robot has: ";
        for (let i = 0; i < have.length; i++) list += (i ? ", " : "") + '"' + have[i] + '"';
        list += ".";
      }
      const said = typeof name === "string" ? stringify(name) : show(name);
      throw new RobotUsageError("There's no sensor called " + cap(said, 60) + ". " + list);
    },
    get time() {
      return time;
    },
  });

  function log() {
    if (logs.length >= MAX_LINES) return;
    let line = "";
    for (let i = 0; i < arguments.length && line.length <= MAX_CHARS; i++) line += (i ? " " : "") + show(arguments[i]);
    pushA(logs, cap(line, MAX_CHARS));
  }
  const programConsole = freeze({ log, info: log, warn: log, error: log });

  // Safe globals: the same harmless parts the browser's workers keep (./workerSafety.ts).
  function getRandomValues(a) {
    let tag;
    try { tag = taTag(a); } catch (e) { tag = undefined; }
    if (tag === undefined || tag === "Float16Array" || tag === "Float32Array" || tag === "Float64Array") {
      throw new TypeErrorC("crypto.getRandomValues needs an integer typed array.");
    }
    const n = taLength(a);
    if (n > 65536) throw new RangeErrorC("crypto.getRandomValues can fill at most 65536 bytes at once.");
    u8Set(new U8(taBuffer(a), taOffset(a), n), new U8(host.randomBytes(n)));
    return a;
  }
  function randomUUID() {
    const b = new U8(host.randomBytes(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    let s = "";
    for (let i = 0; i < 16; i++) s += (i === 4 || i === 6 || i === 8 || i === 10 ? "-" : "") + (b[i] < 16 ? "0" : "") + b[i].toString(16);
    return s;
  }
  // Blob and URL (on the workers' allow-list) in their smallest form, so a
  // program that uses them still starts: a Blob only knows its size and
  // type, and its blob: name loads nothing (there is no import() here).
  let blobs = 0;
  class Blob {
    constructor(parts, options) {
      let size = 0;
      if (parts !== undefined) for (const p of parts) size += typeof p === "string" ? p.length : typeof p?.byteLength === "number" ? p.byteLength : typeof p?.size === "number" ? p.size : S(p).length;
      defineProperty(this, "size", { value: size, enumerable: true });
      defineProperty(this, "type", { value: options && typeof options.type === "string" ? options.type : "", enumerable: true });
    }
  }
  class URL {
    constructor() {
      throw new TypeErrorC("URL isn't available to robot programs.");
    }
    static createObjectURL(blob) {
      if (!(blob instanceof Blob)) throw new TypeErrorC("URL.createObjectURL needs a Blob.");
      return "blob:program/" + ++blobs;
    }
    static revokeObjectURL() {}
  }
  const g = globalThis;
  delete g.InternalError;
  defineProperty(g, "Blob", { value: freeze(Blob), writable: true, configurable: true });
  defineProperty(g, "URL", { value: freeze(URL), writable: true, configurable: true });
  defineProperty(g, "self", { value: g, writable: true, configurable: true });
  defineProperty(g, "console", { value: programConsole, writable: true, configurable: true });
  defineProperty(g, "navigator", { value: freeze({ userAgent: env.userAgent, language: env.language, languages: freeze(env.languages) }), writable: true, configurable: true });
  defineProperty(g, "crypto", { value: freeze({ getRandomValues, randomUUID }), writable: true, configurable: true });
  defineProperty(g, "performance", { value: freeze({ now: () => host.now(), timeOrigin: env.timeOrigin }), writable: true, configurable: true });

  function describe(e) {
    let message, line = null;
    try {
      const stack = e !== null && typeof e === "object" ? e.stack : undefined;
      const m = typeof stack === "string" ? execR(FRAME, stack) : null;
      if (m) line = N(m[1]) - 1;
      else if (e instanceof ErrorC && typeof e.lineNumber === "number" && e.fileName === "${PROGRAM_FILE}") line = e.lineNumber - 1;
    } catch (x) {}
    try {
      if (e instanceof RobotUsageError) message = S(e.message);
      else if (e instanceof InternalErrorC && e.message === "stack overflow") return stringify({ recursion: true });
      else if (e instanceof InternalErrorC && e.message === "out of memory") return stringify({ memory: true });
      else if (e instanceof ErrorC) {
        const name = S(e.name), msg = S(e.message);
        message = name && name !== "Error" ? name + ": " + msg : msg;
      } else {
        const s = stringify(e);
        message = s === undefined ? "Your program threw something that isn't an error." : "Your program threw " + s + ".";
      }
    } catch (x) {
      message = "Your program threw something that isn't an error.";
    }
    return stringify({ line, message: cap(message, 500) });
  }

  return {
    robot,
    console: programConsole,
    begin(t, s) { time = t; sensors = s; logs = []; },
    left() { return left; },
    right() { return right; },
    logs() { return logs; },
    describe,
  };
})`;

/** Parse a function body with a real parser first, so user code can't step outside the wrapper. */
export type SyntaxCheck = (code: string) => { line: number; message: string } | null;

/** QuickJS says "'x' is not defined"; say it like the browsers do. */
const tidy = (message: string): string => message.replace(/^ReferenceError: '([^']*)' is not defined$/, "ReferenceError: $1 is not defined");

export class QuickProgramRunner {
  private readonly vm: QuickJSContext;
  private readonly api: QuickJSHandle;
  private loopFn: QuickJSHandle | null = null;
  private started = false;
  private failed = false;
  /** The interpreter itself failed (out of stack or memory in a way it can't report): never touch it again. */
  private broken = false;
  private codeLines = 0;
  private logs: string[] = [];

  constructor(
    private readonly engine: QuickEngine,
    host: QuickHost,
    private readonly checkSyntax?: SyntaxCheck,
  ) {
    const vm = engine.context;
    this.vm = vm;
    const hostObj = vm.newObject();
    const now = vm.newFunction("now", () => vm.newNumber(host.now()));
    const randomBytes = vm.newFunction("randomBytes", (nHandle) => {
      const n = Math.max(0, Math.min(65536, Math.floor(vm.getNumber(nHandle)) || 0));
      const bytes = host.randomBytes(n);
      return vm.newArrayBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    });
    vm.setProp(hostObj, "now", now);
    vm.setProp(hostObj, "randomBytes", randomBytes);
    now.dispose();
    randomBytes.dispose();
    const env = vm.newObject();
    const nav = host.navigator;
    vm.setProp(env, "userAgent", vm.newString(String(nav.userAgent)));
    vm.setProp(env, "language", vm.newString(String(nav.language)));
    const langs = vm.newArray();
    nav.languages.forEach((l, i) => vm.setProp(langs, i, vm.newString(String(l))));
    vm.setProp(env, "languages", langs);
    langs.dispose();
    vm.setProp(env, "timeOrigin", vm.newNumber(host.timeOrigin));
    const prelude = vm.unwrapResult(vm.evalCode(PRELUDE, "robot.js"));
    this.api = vm.unwrapResult(vm.callFunction(prelude, vm.undefined, hostObj, env));
    prelude.dispose();
    hostObj.dispose();
    env.dispose();
  }

  /** Run one tick. After an error reply the runner stays failed. */
  handle(msg: TickMessage): Reply {
    if (this.failed) return { type: "error", seq: msg.seq, kind: "runtime", line: null, message: "The program has stopped.", logs: [] };
    let reply: Reply;
    try {
      reply = this.step(msg);
    } catch (err) {
      // The interpreter itself gave up (the browser's own stack, or memory it couldn't report).
      this.broken = true;
      const stack = err instanceof RangeError && /call stack/i.test(err.message);
      reply = this.error(msg.seq, { kind: "runtime", line: null, message: stack ? RECURSION_MESSAGE : this.engine.tripped() ? MEMORY_MESSAGE : "The program stopped unexpectedly." });
    }
    if (this.engine.tripped()) return this.error(msg.seq, { kind: "runtime", line: null, message: MEMORY_MESSAGE });
    return reply;
  }

  /** Free the interpreter (tests; a worker is simply terminated). */
  dispose(): void {
    if (this.broken) return;
    this.loopFn?.dispose();
    this.api.dispose();
    this.engine.context.dispose();
    this.engine.runtime.dispose();
  }

  private step(msg: TickMessage): Reply {
    const vm = this.vm;
    this.logs = [];
    const sensors = vm.newObject();
    for (const [name, value] of Object.entries(msg.sensors)) {
      const v = vm.newNumber(value);
      vm.setProp(sensors, name, v);
      v.dispose();
    }
    const t = vm.newNumber(msg.time);
    this.callApi("begin", t, sensors);
    t.dispose();
    sensors.dispose();

    if (!this.started) {
      this.started = true;
      const code = msg.code ?? "";
      this.codeLines = code.split("\n").length;
      const bad = this.checkSyntax?.(code) ?? null;
      if (bad) return this.error(msg.seq, { kind: "syntax", line: bad.line, message: `This code can't be read: ${bad.message}` });
      const made = vm.evalCode(HEADER + code + FOOTER, PROGRAM_FILE);
      if (made.error) {
        const err = this.describe(made.error);
        made.error.dispose();
        return this.error(msg.seq, { ...err, kind: err.message === MEMORY_MESSAGE ? "runtime" : "syntax", message: err.message === MEMORY_MESSAGE ? err.message : `This code can't be read: ${err.message.replace(/^SyntaxError: /, "")}` });
      }
      const robot = vm.getProp(this.api, "robot");
      const cons = vm.getProp(this.api, "console");
      const ran = vm.callFunction(made.value, vm.undefined, robot, cons);
      made.value.dispose();
      robot.dispose();
      cons.dispose();
      if (ran.error) return this.fail(msg.seq, ran.error);
      this.loopFn = vm.typeof(ran.value) === "function" ? ran.value : (ran.value.dispose(), null);
    } else if (this.loopFn) {
      const ran = vm.callFunction(this.loopFn, vm.undefined);
      if (ran.error) return this.fail(msg.seq, ran.error);
      ran.value.dispose();
    }
    this.runJobs();
    return { type: "cmd", seq: msg.seq, left: this.number("left"), right: this.number("right"), logs: this.readLogs() };
  }

  /** Promise callbacks the tick queued (errors in them are ignored, as in a worker). */
  private runJobs(): void {
    const jobs = this.engine.runtime.executePendingJobs();
    if (jobs.error) jobs.error.dispose();
  }

  private callApi(name: string, ...args: QuickJSHandle[]): QuickJSHandle {
    const fn = this.vm.getProp(this.api, name);
    const out = this.vm.unwrapResult(this.vm.callFunction(fn, this.api, ...args));
    fn.dispose();
    return out;
  }

  private number(name: string): number {
    const h = this.callApi(name);
    const v = this.vm.getNumber(h);
    h.dispose();
    return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
  }

  private readLogs(): string[] {
    const h = this.callApi("logs");
    const out: string[] = [];
    const len = this.vm.getProp(h, "length");
    const n = Math.min(MAX_LOG_LINES, this.vm.getNumber(len) || 0);
    len.dispose();
    for (let i = 0; i < n; i++) {
      const line = this.vm.getProp(h, i);
      out.push(this.vm.getString(line).slice(0, MAX_LOG_CHARS));
      line.dispose();
    }
    h.dispose();
    return out;
  }

  /** The user's line and a plain message for an error the program threw. */
  private describe(errHandle: QuickJSHandle): { line: number | null; message: string } {
    const fn = this.vm.getProp(this.api, "describe");
    const res = this.vm.callFunction(fn, this.api, errHandle);
    fn.dispose();
    if (res.error) {
      res.error.dispose();
      return { line: null, message: this.engine.tripped() ? MEMORY_MESSAGE : "Your program threw something that isn't an error." };
    }
    const text = this.vm.getString(res.value);
    res.value.dispose();
    const d = JSON.parse(text) as { line?: number | null; message?: string; recursion?: boolean; memory?: boolean };
    if (d.recursion) return { line: null, message: RECURSION_MESSAGE };
    if (d.memory) return { line: null, message: MEMORY_MESSAGE };
    const line = typeof d.line === "number" && d.line >= 1 && d.line <= this.codeLines ? d.line : null;
    return { line, message: tidy(String(d.message ?? "")) };
  }

  private fail(seq: number, errHandle: QuickJSHandle): Reply {
    const err = this.describe(errHandle);
    errHandle.dispose();
    return this.error(seq, { kind: "runtime", ...err });
  }

  private error(seq: number, err: ProgramError): Reply {
    this.failed = true;
    return { type: "error", seq, ...err, logs: this.broken ? [] : this.logsSoFar() };
  }

  private logsSoFar(): string[] {
    try {
      return this.readLogs();
    } catch {
      return this.logs;
    }
  }
}
