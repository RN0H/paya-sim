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
 * The program sees what it saw in the browser's worker: `robot`, `console`,
 * the language's own globals, frozen `navigator` / `crypto` / `performance`
 * objects with only the harmless parts (./workerSafety.ts), `self`, timers,
 * `queueMicrotask`, `atob` / `btoa`, `TextEncoder` / `TextDecoder`, and the
 * smallest `Blob` / `URL`. Timers run on the program's own clock
 * (`robot.time`), at the start of the first tick they're due, so they are
 * deterministic too. Not there: `Intl` (QuickJS has none; `localeCompare`
 * compares code units), `location` and `isSecureContext`. A program has no
 * network, storage, messaging or `import()` at all.
 *
 * Nothing big crosses to the page: logs and error messages are built and cut
 * to size inside the interpreter, with the built-ins they need saved before
 * user code runs (#177), kept where a program can't reach them, and every
 * string the page reads is checked for length before it's copied out.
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
 * The memory's hard maximum: the budget plus 25%. The allocator first tries
 * to grow memory 20% past what it has, so its first failed step can come a
 * little before memory is truly full, but only once the program holds more
 * than the budget (1.2 × held > 1.25 × budget): a program is never stopped
 * below its budget.
 */
export const memoryPages = (budget: number): number => Math.ceil((budget * 1.25) / PAGE_BYTES);
/**
 * How deep the interpreter's own stack may go, in bytes (about 1,400 nested
 * calls). If the browser's thread stack runs out first (smaller worker
 * stacks), that is caught too and reads the same.
 */
export const QUICKJS_STACK_BYTES = 256 * 1024;
/** File name user code is evaluated under, to find its frames in stack traces. */
const PROGRAM_FILE = "program.js";
/** The wrapper puts user line 1 on file line 2. */
const HEADER = '(function (robot, console) {"use strict";\n';
const FOOTER = '\n;return typeof loop === "function" ? loop : null;\n})';
/** Longest error message the page reads out (the page's own limit is 500). */
const MAX_MESSAGE_CHARS = 500;

export const RECURSION_MESSAGE = "A function keeps calling itself without stopping (too much recursion).";

/** What a program can learn about the device, captured by the worker before it locks down. */
export interface QuickHost {
  now(): number;
  timeOrigin: number;
  /** `n` (at most 65536) random bytes. */
  randomBytes(n: number): Uint8Array;
  navigator: { userAgent: string; language: string; languages: readonly string[] };
}

/** Parsers the runner borrows (./syntax.ts; the worker passes them). */
export interface ProgramTools {
  /** Check a program reads as a function body, so it can't step outside the wrapper. */
  checkSyntax?: (code: string) => { line: number; message: string } | null;
  /** The source text of the function called at (line, column), for "x is not a function". */
  calleeAt?: (code: string, line: number, column: number) => string | null;
}

/** One interpreter in its own capped memory. One per program run. */
export interface QuickEngine {
  readonly runtime: QuickJSRuntime;
  readonly context: QuickJSContext;
  /** True once the memory couldn't grow (the program held more than the budget). Never resets. */
  readonly tripped: () => boolean;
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
  return { runtime, context, tripped: () => tripped };
}

/**
 * The robot API, console and safe globals, written in JavaScript and run
 * inside the interpreter before user code. It saves every built-in it uses
 * first and keeps its state in objects without prototypes, so a program
 * that replaces `String.prototype.slice` or adds getters to
 * `Array.prototype` can't switch off the caps or feed the page big values.
 * Returns the internal object the runner drives; user code never sees it.
 * Everything it hands the page is a number or a short string.
 */
const PRELUDE = String.raw`(function (host, env) {
  "use strict";
  const call = Function.prototype.call;
  const uncurry = (f) => call.bind(f);
  const sliceS = uncurry(String.prototype.slice);
  const charCodeAt = uncurry(String.prototype.charCodeAt);
  const toFixed = uncurry(Number.prototype.toFixed);
  const toStr16 = uncurry(Number.prototype.toString);
  const execR = uncurry(RegExp.prototype.exec);
  const thenP = uncurry(Promise.prototype.then);
  const resolveP = Promise.resolve.bind(Promise);
  const applyF = Reflect.apply;
  const S = String, N = Number, isInteger = Number.isInteger, isFiniteN = Number.isFinite, fromCharCode = String.fromCharCode;
  const stringify = JSON.stringify, freeze = Object.freeze, keys = Object.keys, defineProperty = Object.defineProperty, create = Object.create;
  const hasOwn = uncurry(Object.prototype.hasOwnProperty);
  const ErrorC = Error, RangeErrorC = RangeError, TypeErrorC = TypeError, InternalErrorC = InternalError;
  const U8 = Uint8Array, typedArrayProto = Object.getPrototypeOf(Int8Array.prototype);
  const taTag = uncurry(Object.getOwnPropertyDescriptor(typedArrayProto, Symbol.toStringTag).get);
  const taBuffer = uncurry(Object.getOwnPropertyDescriptor(typedArrayProto, "buffer").get);
  const taOffset = uncurry(Object.getOwnPropertyDescriptor(typedArrayProto, "byteOffset").get);
  const taLength = uncurry(Object.getOwnPropertyDescriptor(typedArrayProto, "byteLength").get);
  const u8Set = uncurry(U8.prototype.set);
  const min = Math.min, max = Math.max, floor = Math.floor;
  const MAX_LINES = ${MAX_LOG_LINES}, MAX_CHARS = ${MAX_LOG_CHARS}, MAX_MESSAGE = ${MAX_MESSAGE_CHARS};
  const FRAME = /${PROGRAM_FILE.replace(".", "\\.")}:(\d+):(\d+)/;
  /** A list that only this code can add to: no prototype, so no getters or setters from user code. */
  const list = () => create(null);
  const put = (o, i, v) => defineProperty(o, i, { value: v, writable: true, enumerable: true, configurable: true });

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

  let left = 0, right = 0, time = 0, sensors = list(), logs = list(), logCount = 0;

  class RobotUsageError extends ErrorC {}
  defineProperty(RobotUsageError.prototype, "name", { value: "RobotUsageError" });
  const clamp1 = (v) => max(-1, min(1, v));

  const robot = freeze({
    setWheels(l, r) {
      if (typeof l !== "number" || typeof r !== "number" || !isFiniteN(l) || !isFiniteN(r)) {
        throw new RobotUsageError("robot.setWheels(left, right) needs two numbers from -1 to 1, like robot.setWheels(0.5, 0.5). It got (" + cap(S(show(l)), 60) + ", " + cap(S(show(r)), 60) + ").");
      }
      left = clamp1(l);
      right = clamp1(r);
    },
    read(name) {
      if (typeof name === "string" && hasOwn(sensors, name)) return sensors[name];
      const have = keys(sensors);
      let said = "This robot has no sensors (add some in the builder).";
      if (have.length) {
        said = "This robot has: ";
        for (let i = 0; i < have.length; i++) said += (i ? ", " : "") + '"' + have[i] + '"';
        said += ".";
      }
      const what = typeof name === "string" ? stringify(name) : S(show(name));
      throw new RobotUsageError("There's no sensor called " + cap(what, 60) + ". " + said);
    },
    get time() {
      return time;
    },
  });

  function log() {
    if (logCount >= MAX_LINES) return;
    let line = "";
    for (let i = 0; i < arguments.length && line.length <= MAX_CHARS; i++) line += (i ? " " : "") + S(show(arguments[i]));
    put(logs, logCount++, cap(line, MAX_CHARS));
  }
  const programConsole = freeze({ log, info: log, warn: log, error: log });

  // Timers on the program's own clock (robot.time), run at the start of a tick.
  let timers = list(), nextTimer = 1;
  function addTimer(fn, ms, args, every) {
    if (typeof fn !== "function") throw new TypeErrorC("setTimeout and setInterval need a function, like setTimeout(() => robot.setWheels(0, 0), 1000).");
    const wait = max(0, N(ms) || 0) / 1000;
    const id = nextTimer++;
    put(timers, id, { fn, args, at: time + wait, every: every ? wait : -1 });
    return id;
  }
  function setTimeout(fn, ms, ...args) { return addTimer(fn, ms, args, false); }
  function setInterval(fn, ms, ...args) { return addTimer(fn, ms, args, true); }
  function clearTimer(id) { if (typeof id === "number") delete timers[id]; }
  /** Run each timer due by now once, in the order they were made. */
  function runTimers() {
    const due = keys(timers);
    for (let i = 0; i < due.length; i++) {
      const t = timers[due[i]];
      if (t === undefined || t.at > time + 1e-9) continue;
      if (t.every < 0) delete timers[due[i]];
      else t.at = max(t.at + t.every, time + 1e-9);
      applyF(t.fn, undefined, t.args);
    }
  }
  function queueMicrotask(fn) {
    if (typeof fn !== "function") throw new TypeErrorC("queueMicrotask needs a function.");
    thenP(resolveP(), () => fn());
  }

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
    for (let i = 0; i < 16; i++) s += (i === 4 || i === 6 || i === 8 || i === 10 ? "-" : "") + (b[i] < 16 ? "0" : "") + toStr16(b[i], 16);
    return s;
  }

  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function btoa(input) {
    const s = S(input);
    let out = "";
    for (let i = 0; i < s.length; i += 3) {
      const a = charCodeAt(s, i), b = charCodeAt(s, i + 1), c = charCodeAt(s, i + 2);
      if (a > 255 || b > 255 || c > 255) throw new TypeErrorC("btoa can only encode characters from 0 to 255.");
      const n = (a << 16) | ((b || 0) << 8) | (c || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < s.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < s.length ? B64[n & 63] : "=");
    }
    return out;
  }
  function atob(input) {
    let s = "";
    const raw = S(input);
    for (let i = 0; i < raw.length; i++) { const ch = raw[i]; if (ch !== " " && ch !== "\n" && ch !== "\t" && ch !== "\r" && ch !== "\f") s += ch; }
    if (s.length % 4 === 0 && s[s.length - 1] === "=") s = sliceS(s, 0, s[s.length - 2] === "=" ? -2 : -1);
    if (s.length % 4 === 1) throw new TypeErrorC("atob was given text that isn't base64.");
    let out = "", bits = 0, n = 0;
    for (let i = 0; i < s.length; i++) {
      let v = -1;
      for (let k = 0; k < 64; k++) if (B64[k] === s[i]) { v = k; break; }
      if (v < 0) throw new TypeErrorC("atob was given text that isn't base64.");
      n = (n << 6) | v;
      bits += 6;
      if (bits >= 8) { bits -= 8; out += fromCharCode((n >> bits) & 255); }
    }
    return out;
  }
  class TextEncoder {
    get encoding() { return "utf-8"; }
    encode(input = "") {
      const s = S(input);
      const bytes = new U8(s.length * 3);
      let j = 0;
      for (let i = 0; i < s.length; i++) {
        let c = charCodeAt(s, i);
        if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
          const d = charCodeAt(s, i + 1);
          if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
        }
        if (c >= 0xd800 && c < 0xe000) c = 0xfffd;
        if (c < 0x80) bytes[j++] = c;
        else if (c < 0x800) { bytes[j++] = 0xc0 | (c >> 6); bytes[j++] = 0x80 | (c & 63); }
        else if (c < 0x10000) { bytes[j++] = 0xe0 | (c >> 12); bytes[j++] = 0x80 | ((c >> 6) & 63); bytes[j++] = 0x80 | (c & 63); }
        else { bytes[j++] = 0xf0 | (c >> 18); bytes[j++] = 0x80 | ((c >> 12) & 63); bytes[j++] = 0x80 | ((c >> 6) & 63); bytes[j++] = 0x80 | (c & 63); }
      }
      return new U8(taBuffer(bytes), 0, j).slice();
    }
  }
  class TextDecoder {
    get encoding() { return "utf-8"; }
    decode(input) {
      if (input === undefined) return "";
      let b;
      try { b = new U8(taBuffer(input), taOffset(input), taLength(input)); } catch (e) { b = new U8(input); }
      let out = "";
      for (let i = 0; i < b.length; ) {
        const c = b[i];
        let cp = 0xfffd, len = 1;
        if (c < 0x80) cp = c;
        else if (c >= 0xc2 && c < 0xe0 && (b[i + 1] & 0xc0) === 0x80) { cp = ((c & 31) << 6) | (b[i + 1] & 63); len = 2; }
        else if (c >= 0xe0 && c < 0xf0 && (b[i + 1] & 0xc0) === 0x80 && (b[i + 2] & 0xc0) === 0x80) {
          const v = ((c & 15) << 12) | ((b[i + 1] & 63) << 6) | (b[i + 2] & 63);
          if (v >= 0x800 && (v < 0xd800 || v >= 0xe000)) { cp = v; len = 3; }
        } else if (c >= 0xf0 && c < 0xf5 && (b[i + 1] & 0xc0) === 0x80 && (b[i + 2] & 0xc0) === 0x80 && (b[i + 3] & 0xc0) === 0x80) {
          const v = ((c & 7) << 18) | ((b[i + 1] & 63) << 12) | ((b[i + 2] & 63) << 6) | (b[i + 3] & 63);
          if (v >= 0x10000 && v < 0x110000) { cp = v; len = 4; }
        }
        out += cp < 0x10000 ? fromCharCode(cp) : fromCharCode(0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 1023));
        i += len;
      }
      return out;
    }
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
  const globals = {
    self: g,
    console: programConsole,
    navigator: freeze({ userAgent: env.userAgent, language: env.language, languages: freeze(env.languages) }),
    crypto: freeze({ getRandomValues, randomUUID }),
    performance: freeze({ now: () => host.now(), timeOrigin: env.timeOrigin }),
    setTimeout, setInterval, clearTimeout: clearTimer, clearInterval: clearTimer, queueMicrotask,
    atob, btoa,
    TextEncoder: freeze(TextEncoder), TextDecoder: freeze(TextDecoder),
    Blob: freeze(Blob), URL: freeze(URL),
  };
  for (const name of keys(globals)) defineProperty(g, name, { value: globals[name], writable: true, configurable: true });

  /** "line\ncolumn\nmessage", or "R" (recursion) / "M" (memory): always a short string. */
  function describe(e) {
    let line = "", column = "";
    try {
      const stack = e !== null && typeof e === "object" ? e.stack : undefined;
      const m = typeof stack === "string" ? execR(FRAME, stack) : null;
      if (m) { line = S(N(m[1]) - 1); column = S(N(m[2])); }
      else if (e instanceof ErrorC && typeof e.lineNumber === "number" && e.fileName === "${PROGRAM_FILE}") line = S(e.lineNumber - 1);
    } catch (x) {}
    let message;
    try {
      if (e instanceof InternalErrorC && e.message === "stack overflow") return "R";
      if (e instanceof InternalErrorC && e.message === "out of memory") return "M";
      if (e instanceof RobotUsageError) message = S(e.message);
      else if (e instanceof ErrorC) {
        const name = S(e.name), msg = S(e.message);
        message = name && name !== "Error" ? name + ": " + msg : msg;
      } else {
        const s = stringify(e);
        message = typeof s !== "string" ? "Your program threw something that isn't an error." : "Your program threw " + s + ".";
      }
    } catch (x) {
      message = "Your program threw something that isn't an error.";
    }
    if (typeof message !== "string") message = "Your program threw something that isn't an error.";
    return line + "\n" + column + "\n" + cap(message, MAX_MESSAGE);
  }

  return {
    robot,
    console: programConsole,
    sensors() { return list(); },
    begin(t, s) { time = t; sensors = s; logs = list(); logCount = 0; },
    runTimers,
    left() { return left; },
    right() { return right; },
    logCount() { return logCount; },
    logAt(i) { return logs[i]; },
    describe,
  };
})`;

/** QuickJS's wording, said the way browsers say it (beginners search for these). */
function tidy(message: string, callee: string | null): string {
  let m = /^ReferenceError: '([^']*)' is not defined$/.exec(message);
  if (m) return `ReferenceError: ${m[1]} is not defined`;
  m = /^TypeError: cannot read property '([^']*)' of (undefined|null)$/.exec(message);
  if (m) return `TypeError: Cannot read properties of ${m[2]} (reading '${m[1]}')`;
  m = /^TypeError: cannot set property '([^']*)' of (undefined|null)$/.exec(message);
  if (m) return `TypeError: Cannot set properties of ${m[2]} (setting '${m[1]}')`;
  if (message === "TypeError: not a function") return callee ? `TypeError: ${callee} is not a function` : message;
  return message;
}

export class QuickProgramRunner {
  private readonly vm: QuickJSContext;
  private readonly api: QuickJSHandle;
  private loopFn: QuickJSHandle | null = null;
  private started = false;
  private failed = false;
  /** The interpreter itself failed (out of stack or memory in a way it can't report): never touch it again. */
  private broken = false;
  private code = "";
  private codeLines = 0;
  /** This tick's logs as far as they were read (kept if the interpreter fails while reading). */
  private logs: string[] = [];

  constructor(
    private readonly engine: QuickEngine,
    host: QuickHost,
    private readonly tools: ProgramTools = {},
  ) {
    const vm = engine.context;
    this.vm = vm;
    const own = <T>(h: QuickJSHandle, fn: (h: QuickJSHandle) => T): T => {
      try {
        return fn(h);
      } finally {
        h.dispose();
      }
    };
    const set = (obj: QuickJSHandle, key: string | number, value: QuickJSHandle) => own(value, (v) => vm.setProp(obj, key, v));
    const hostObj = vm.newObject();
    set(hostObj, "now", vm.newFunction("now", () => vm.newNumber(host.now())));
    set(
      hostObj,
      "randomBytes",
      vm.newFunction("randomBytes", (nHandle) => {
        const n = Math.max(0, Math.min(65536, Math.floor(vm.typeof(nHandle) === "number" ? vm.getNumber(nHandle) : 0) || 0));
        const bytes = host.randomBytes(n);
        return vm.newArrayBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      }),
    );
    const env = vm.newObject();
    const nav = host.navigator;
    set(env, "userAgent", vm.newString(String(nav.userAgent).slice(0, 500)));
    set(env, "language", vm.newString(String(nav.language).slice(0, 100)));
    const langs = vm.newArray();
    nav.languages.slice(0, 20).forEach((l, i) => set(langs, i, vm.newString(String(l).slice(0, 100))));
    set(env, "languages", langs);
    set(env, "timeOrigin", vm.newNumber(host.timeOrigin));
    const prelude = vm.unwrapResult(vm.evalCode(PRELUDE, "robot.js"));
    try {
      this.api = vm.unwrapResult(vm.callFunction(prelude, vm.undefined, hostObj, env));
    } finally {
      prelude.dispose();
      hostObj.dispose();
      env.dispose();
    }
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
    // A fresh object without a prototype, so a program's setters on Object.prototype can't catch the values.
    const sensors = this.callApi("sensors");
    for (const [name, value] of Object.entries(msg.sensors)) {
      const v = vm.newNumber(value);
      vm.setProp(sensors, name, v);
      v.dispose();
    }
    const t = vm.newNumber(msg.time);
    this.callApi("begin", t, sensors).dispose();
    t.dispose();
    sensors.dispose();

    if (!this.started) {
      this.started = true;
      const code = msg.code ?? "";
      this.code = code;
      this.codeLines = code.split("\n").length;
      const bad = this.tools.checkSyntax?.(code) ?? null;
      if (bad) return this.error(msg.seq, { kind: "syntax", line: bad.line, message: `This code can't be read: ${bad.message}` });
      const made = vm.evalCode(HEADER + code + FOOTER, PROGRAM_FILE);
      if (made.error) {
        const err = this.describe(made.error);
        made.error.dispose();
        if (err.message === MEMORY_MESSAGE) return this.error(msg.seq, { kind: "runtime", ...err });
        return this.error(msg.seq, { kind: "syntax", line: err.line, message: `This code can't be read: ${err.message.replace(/^SyntaxError: /, "")}` });
      }
      const robot = vm.getProp(this.api, "robot");
      const cons = vm.getProp(this.api, "console");
      const ran = vm.callFunction(made.value, vm.undefined, robot, cons);
      made.value.dispose();
      robot.dispose();
      cons.dispose();
      if (ran.error) return this.fail(msg.seq, ran.error);
      if (vm.typeof(ran.value) === "function") this.loopFn = ran.value;
      else ran.value.dispose();
    } else {
      const timers = this.call("runTimers");
      if (timers.error) return this.fail(msg.seq, timers.error);
      timers.value.dispose();
      if (this.loopFn) {
        const ran = vm.callFunction(this.loopFn, vm.undefined);
        if (ran.error) return this.fail(msg.seq, ran.error);
        ran.value.dispose();
      }
    }
    this.runJobs();
    return { type: "cmd", seq: msg.seq, left: this.number("left"), right: this.number("right"), logs: this.readLogs() };
  }

  /** Promise callbacks the tick queued (errors in them are ignored, as in a worker). */
  private runJobs(): void {
    const jobs = this.engine.runtime.executePendingJobs();
    if (jobs.error) jobs.error.dispose();
  }

  private call(name: string, ...args: QuickJSHandle[]) {
    const fn = this.vm.getProp(this.api, name);
    try {
      return this.vm.callFunction(fn, this.api, ...args);
    } finally {
      fn.dispose();
    }
  }

  private callApi(name: string, ...args: QuickJSHandle[]): QuickJSHandle {
    return this.vm.unwrapResult(this.call(name, ...args));
  }

  private number(name: string): number {
    const h = this.callApi(name);
    const v = this.vm.typeof(h) === "number" ? this.vm.getNumber(h) : 0;
    h.dispose();
    return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
  }

  /** A string the interpreter hands back, copied out only if it's at most `max` characters. */
  private shortString(h: QuickJSHandle, max: number): string | null {
    if (this.vm.typeof(h) !== "string") return null;
    const len = this.vm.getProp(h, "length");
    const n = this.vm.getNumber(len);
    len.dispose();
    return n <= max ? this.vm.getString(h) : null;
  }

  private readLogs(): string[] {
    const count = this.callApi("logCount");
    const n = Math.min(MAX_LOG_LINES, this.vm.getNumber(count) || 0);
    count.dispose();
    for (let i = 0; i < n; i++) {
      const at = this.vm.newNumber(i);
      const line = this.callApi("logAt", at);
      at.dispose();
      this.logs.push(this.shortString(line, MAX_LOG_CHARS) ?? "");
      line.dispose();
    }
    return this.logs;
  }

  /** The user's line and a plain message for an error the program threw. */
  private describe(errHandle: QuickJSHandle): { line: number | null; message: string } {
    const res = this.call("describe", errHandle);
    if (res.error) {
      res.error.dispose();
      return { line: null, message: this.engine.tripped() ? MEMORY_MESSAGE : "Your program threw something that isn't an error." };
    }
    const text = this.shortString(res.value, MAX_MESSAGE_CHARS + 40) ?? "";
    res.value.dispose();
    if (text === "R") return { line: null, message: RECURSION_MESSAGE };
    if (text === "M") return { line: null, message: MEMORY_MESSAGE };
    const [lineText = "", columnText = "", ...rest] = text.split("\n");
    const message = rest.join("\n") || "Your program threw something that isn't an error.";
    const n = Number(lineText);
    const line = lineText !== "" && Number.isInteger(n) && n >= 1 && n <= this.codeLines ? n : null;
    const column = Number(columnText);
    const callee = line !== null && columnText !== "" && message === "TypeError: not a function" ? (this.tools.calleeAt?.(this.code, line, column) ?? null) : null;
    return { line, message: tidy(message, callee) };
  }

  private fail(seq: number, errHandle: QuickJSHandle): Reply {
    const err = this.describe(errHandle);
    errHandle.dispose();
    return this.error(seq, { kind: "runtime", ...err });
  }

  private error(seq: number, err: ProgramError): Reply {
    this.failed = true;
    if (!this.broken) {
      try {
        this.logs = [];
        this.readLogs();
      } catch {
        // Keep what was read.
      }
    }
    return { type: "error", seq, ...err, logs: this.logs };
  }
}
