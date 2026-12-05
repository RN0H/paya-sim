/**
 * A memory budget for Python controller programs (#84). JavaScript
 * programs no longer need it: they run inside QuickJS in a memory with a
 * hard cap (./quickProgram.ts, #174). Programs can come from
 * anyone's share link, and one that keeps everything it makes grows the tab
 * until a phone's OS kills it, with nothing on screen to say why. Browsers
 * give a worker no way to read its own heap (`performance.memory` and
 * `measureUserAgentSpecificMemory` aren't available here), so the budget is
 * kept inside the worker, before any user code runs:
 *
 * - Binary memory is counted per buffer: `ArrayBuffer`, `SharedArrayBuffer`
 *   and every typed array's constructor, the typed-array and buffer methods
 *   that copy (`slice`, `map`, `filter`, `toSorted`, `toReversed`, `with`,
 *   `transfer`), `TextEncoder.encode`, `Uint8Array.fromBase64`/`fromHex`,
 *   and `WebAssembly.Memory` with its
 *   `grow`. An allocation that would go over the budget is refused (a
 *   RangeError) before it happens where its size is known first, and the
 *   meter stays "tripped", so the runner stops the program even if it
 *   caught the error.
 * - A WebAssembly memory made before the budget (Pyodide's heap, where every
 *   Python object lives) may not grow past the budget, and WebAssembly
 *   modules that bring their own memory are refused (`limitWasm`).
 * - Memory the program lets go of is given back when the garbage collector
 *   frees its buffer (a FinalizationRegistry), so a program that makes a big
 *   array on every tick and drops it again keeps running. When that happens
 *   depends on the collector, so a program that makes and drops close to the
 *   whole budget on every tick may be stopped on one device and not another.
 *
 * The APIs that copy memory natively where it can't be counted (structured
 * clones, `MessageChannel`, `Response`, decompression, images,
 * `crypto.subtle`, `performance.mark`) are out of reach in both workers
 * (./workerSafety.ts).
 *
 * Not counted (a known gap, closed for JavaScript by QuickJS, #174; Python
 * can still make JavaScript objects through its `js` module): plain arrays (`concat`, `fill` on a long array,
 * `Array(n)`), strings, objects and `Blob`s. Some of these can still grow
 * fast, so this stops the common case (a program that keeps what it makes)
 * and bulk binary memory, not every hostile program.
 *
 * Works in any JavaScript global (a worker, or Node for the unit tests):
 * no DOM.
 */

/** What the runner reads after each tick. */
export interface MemoryMeter {
  /** Bytes the program holds now, as far as the counter knows. */
  readonly used: number;
  /** True once an allocation went over the budget. It never resets. */
  readonly tripped: boolean;
}

export interface BudgetOptions {
  /**
   * Also cap WebAssembly memories made before the budget at `budget` bytes
   * in total size, and refuse modules that declare their own memory (the
   * Python worker: Pyodide still needs WebAssembly after it has loaded).
   */
  limitWasm?: boolean;
}

const PAGE_BYTES = 65536;
/** Typed arrays this small live inside their object; counting them would cost more than it saves. */
const SMALL_BYTES = 64;
/** How many items of an iterable are read between budget checks. */
const ITER_CHUNK = 4096;

const TYPED_ARRAYS = [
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
] as const;

/** Typed-array methods that make a new array (and so a new buffer). */
const COPYING_METHODS = ["slice", "map", "filter", "toSorted", "toReversed", "with"] as const;

/** A number from a value the way a length is read, without throwing (0 when it can't be read). */
function sizeOf(v: unknown): number {
  try {
    const n = Number(v);
    if (n === Infinity) return Infinity;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0; // a Symbol: the real constructor throws its own TypeError
  }
}

/**
 * An object turned into a number once (its `valueOf` runs once), so a
 * program can't tell the counter one size and the engine another.
 * Primitives are passed on unchanged, so errors stay the engine's own.
 */
function prim(v: unknown): unknown {
  return (typeof v === "object" && v !== null) || typeof v === "function" ? Number(v) : v;
}

type Ctor = new (...args: unknown[]) => object;
type Getter = (this: unknown) => unknown;

/** A getter from `proto`, read before any user code can change it. */
function getter(proto: object | undefined, name: string): Getter | null {
  return (proto && (Object.getOwnPropertyDescriptor(proto, name)?.get as Getter | undefined)) ?? null;
}

/** Call `get` on `v`, or give `fallback` if `v` isn't the right kind of object. */
function read<T>(get: Getter | null, v: unknown, fallback: T): T | unknown {
  if (!get) return fallback;
  try {
    return get.call(v);
  } catch {
    return fallback;
  }
}

/** Replace `obj[name]`, locked, so a program can't put the original back. */
function lock(obj: object, name: string, value: unknown): void {
  Object.defineProperty(obj, name, { value, writable: false, enumerable: false, configurable: false });
}

/** Read one unsigned LEB128 number at `at`; returns [value, next offset]. */
function leb(bytes: Uint8Array, at: number): [number, number] {
  let value = 0;
  let shift = 0;
  for (let i = at; i < bytes.length && shift < 35; i++) {
    value += (bytes[i]! & 0x7f) * 2 ** shift;
    shift += 7;
    if (!(bytes[i]! & 0x80)) return [value, i + 1];
  }
  return [value, bytes.length];
}

/**
 * Whether a WebAssembly binary declares memory of its own (a memory
 * section, id 5, with at least one entry). Imported memory is fine: it has
 * to come from a memory that's already counted.
 */
export function wasmDeclaresMemory(bytes: Uint8Array): boolean {
  let at = 8; // magic + version
  while (at < bytes.length) {
    const id = bytes[at]!;
    const [size, body] = leb(bytes, at + 1);
    if (id === 5) return leb(bytes, body)[0] > 0;
    at = body + size;
  }
  return false;
}

/**
 * Wrap the allocating constructors on `scope` with a counter that refuses to
 * go past `budget` bytes. Call once, before any user code runs.
 */
export function installMemoryBudget(scope: Record<string, unknown>, budget: number, message: string, options: BudgetOptions = {}): MemoryMeter {
  let used = 0;
  let tripped = false;
  const meter: MemoryMeter = {
    get used() {
      return used;
    },
    get tripped() {
      return tripped;
    },
  };

  const Registry = scope.FinalizationRegistry as typeof FinalizationRegistry | undefined;
  const freed = typeof Registry === "function" ? new Registry<number>((n) => (used = Math.max(0, used - n))) : null;
  /** Buffers already counted, so nothing is counted twice. */
  const counted = new WeakSet<object>();

  const refuse = (): never => {
    tripped = true;
    throw new RangeError(message);
  };
  /** Refuse `bytes` more if they'd go over the budget. */
  const reserve = (bytes: number) => {
    if (tripped || used + bytes > budget) refuse();
  };

  // Read before wrapping, so a program can't change what the counter sees.
  const OrigAB = scope.ArrayBuffer as Ctor | undefined;
  const OrigSAB = scope.SharedArrayBuffer as Ctor | undefined;
  const abLength = getter(OrigAB?.prototype, "byteLength");
  const sabLength = getter(OrigSAB?.prototype, "byteLength");
  const abResizable = getter(OrigAB?.prototype, "resizable");
  const abMax = getter(OrigAB?.prototype, "maxByteLength");
  const sabGrowable = getter(OrigSAB?.prototype, "growable");
  const sabMax = getter(OrigSAB?.prototype, "maxByteLength");
  const TypedArray = typeof scope.Int8Array === "function" ? (Object.getPrototypeOf(scope.Int8Array) as Ctor) : undefined;
  const taBuffer = getter(TypedArray?.prototype, "buffer");
  const taLength = getter(TypedArray?.prototype, "length");
  const taByteLength = getter(TypedArray?.prototype, "byteLength");
  const taByteOffset = getter(TypedArray?.prototype, "byteOffset");
  const iteratorKey = Symbol.iterator;

  /** How many bytes `buf` holds or may grow to, or null if it isn't a buffer. */
  const bufferBytes = (buf: unknown): number | null => {
    const ab = read(abLength, buf, null);
    if (typeof ab === "number") return read(abResizable, buf, false) === true ? sizeOf(read(abMax, buf, ab)) : ab;
    const sab = read(sabLength, buf, null);
    if (typeof sab === "number") return read(sabGrowable, buf, false) === true ? sizeOf(read(sabMax, buf, sab)) : sab;
    return null;
  };

  /** Count `buf` (until the garbage collector frees it), unless it already is. */
  const chargeBuffer = (buf: unknown) => {
    if (typeof buf !== "object" || buf === null || counted.has(buf)) return;
    const bytes = bufferBytes(buf);
    if (bytes === null) return;
    counted.add(buf);
    if (!(bytes > 0)) return;
    used += bytes;
    freed?.register(buf, bytes);
    if (used > budget) refuse();
  };

  /** Count the buffer behind a new typed array (skipping tiny ones, which have none of their own yet). */
  const chargeView = (view: unknown) => {
    const bytes = read(taByteLength, view, 0);
    if (typeof bytes !== "number" || bytes <= SMALL_BYTES) return;
    chargeBuffer(read(taBuffer, view, null));
  };

  /** The proxy's own `new.target` means "the original". */
  const target = (orig: Ctor, proxy: Ctor, newTarget: Ctor): Ctor => (newTarget === proxy ? orig : newTarget);

  /**
   * Put `proxy` in place of `orig` as `holder[name]` and as its prototype's
   * `constructor` (so `x.constructor`, species and subclasses go through
   * the counter too).
   */
  const replace = (holder: object, name: string, orig: Ctor, proxy: Ctor) => {
    try {
      lock(orig.prototype, "constructor", proxy);
    } catch {
      // locked by the engine: `x.constructor` stays the original (the copying methods are still counted)
    }
    lock(holder, name, proxy);
  };

  // ArrayBuffer and SharedArrayBuffer: (length, { maxByteLength }).
  for (const name of ["ArrayBuffer", "SharedArrayBuffer"] as const) {
    const orig = scope[name] as Ctor | undefined;
    if (typeof orig !== "function") continue;
    const proxy: Ctor = new Proxy(orig, {
      construct(o, args: unknown[], newTarget: Ctor) {
        const len = prim(args[0]);
        const opts = args[1];
        let safeOpts = opts;
        let max = 0;
        if (typeof opts === "object" && opts !== null) {
          // Read once and pass on what was read, so a getter can't say one size to the counter and another to the engine.
          const m = prim((opts as { maxByteLength?: unknown }).maxByteLength);
          safeOpts = m === undefined ? {} : { maxByteLength: m };
          max = sizeOf(m);
        }
        // A growable buffer can reach its maximum without another call: count that up front.
        reserve(Math.max(sizeOf(len), max));
        const made = Reflect.construct(o, safeOpts === undefined ? [len] : [len, safeOpts], target(orig, proxy, newTarget)) as object;
        chargeBuffer(made);
        return made;
      },
    });
    replace(scope, name, orig, proxy);
    const proto = orig.prototype as Record<string, unknown>;
    // slice() copies; transfer() makes a new buffer of any size (keeping a resizable one's maximum).
    for (const method of ["slice", "transfer", "transferToFixedLength"] as const) {
      const fn = proto[method];
      if (typeof fn !== "function") continue;
      lock(proto, method, function (this: unknown, ...rest: unknown[]) {
        const args = rest.map(prim);
        if (method !== "slice") {
          const current = sizeOf(read(abLength, this, 0));
          const len = args[0] === undefined ? current : sizeOf(args[0]);
          const keepsMax = method === "transfer" && read(abResizable, this, false) === true;
          reserve(Math.max(len, keepsMax ? sizeOf(read(abMax, this, 0)) : 0));
        }
        const made = Reflect.apply(fn, this, args) as unknown;
        chargeBuffer(made);
        return made;
      });
    }
  }

  // Typed arrays: (length) or (array-like / iterable) make new memory; (buffer, …) doesn't.
  for (const name of TYPED_ARRAYS) {
    const orig = scope[name] as (Ctor & { BYTES_PER_ELEMENT: number }) | undefined;
    if (typeof orig !== "function") continue;
    const per = orig.BYTES_PER_ELEMENT;
    const proxy: Ctor = new Proxy(orig, {
      construct(o, args: unknown[], newTarget: Ctor) {
        const nt = target(orig, proxy, newTarget);
        const first = args[0];
        if (bufferBytes(first) !== null) return Reflect.construct(o, args, nt) as object;
        let made: object;
        if (typeof first !== "object" || first === null) {
          // A length (primitives can't change between the check and the engine).
          reserve(sizeOf(first) * per);
          made = Reflect.construct(o, [first], nt) as object;
        } else {
          const viewLength = read(taLength, first, null);
          if (typeof viewLength === "number") {
            // A real typed array: its true length, not a `length` property it may have been given.
            reserve(viewLength * per);
            made = Reflect.construct(o, [first], nt) as object;
          } else {
            // Anything else, proxies included: read it ourselves, checking the budget as it comes in.
            // The copy is a plain array first (8 bytes or more per item), so check against that.
            made = Reflect.construct(o, [snapshot(first, Math.max(per, 8))], nt) as object;
          }
        }
        chargeView(made);
        return made;
      },
    });
    replace(scope, name, orig, proxy);
    // Uint8Array.fromBase64 / fromHex (newer engines) always make a plain Uint8Array, whatever `this`
    // is. The proxy reads statics from the original, so wrapping them there covers both.
    for (const method of ["fromBase64", "fromHex"] as const) {
      const fn = (orig as unknown as Record<string, unknown>)[method];
      if (typeof fn !== "function") continue;
      lock(orig, method, function (this: unknown, ...args: unknown[]) {
        if (tripped) refuse();
        const made = Reflect.apply(fn, orig, args) as unknown;
        chargeView(made);
        return made;
      });
    }
  }

  /** Copy an array-like or iterable into a plain array, checking the budget as it grows. */
  function snapshot(source: object, per: number): unknown[] {
    const out: unknown[] = [];
    const iter = (source as Record<symbol, unknown>)[iteratorKey];
    if (typeof iter === "function") {
      const items: Iterable<unknown> = { [Symbol.iterator]: () => Reflect.apply(iter, source, []) as Iterator<unknown> };
      for (const item of items) {
        if (out.length % ITER_CHUNK === 0) reserve((out.length + ITER_CHUNK) * per);
        out.push(item);
      }
      return out;
    }
    const length = sizeOf((source as { length?: unknown }).length); // read once
    reserve(length * per);
    for (let i = 0; i < length; i++) out.push((source as Record<number, unknown>)[i]);
    return out;
  }

  // Typed-array methods that copy. Some don't go through the constructor (toSorted,
  // toReversed, with, or species tricks such as a `constructor` set to undefined).
  if (TypedArray) {
    const proto = TypedArray.prototype as Record<string, unknown>;
    for (const method of COPYING_METHODS) {
      const fn = proto[method];
      if (typeof fn !== "function") continue;
      lock(proto, method, function (this: unknown, ...args: unknown[]) {
        // The copy is at most as big as the source, which is already counted.
        if (tripped) refuse();
        const made = Reflect.apply(fn, this, args) as unknown;
        chargeView(made);
        return made;
      });
    }
  }

  // TextEncoder.encode makes a new array from a string.
  const Encoder = scope.TextEncoder as Ctor | undefined;
  const encode = Encoder && (Encoder.prototype as Record<string, unknown>).encode;
  if (Encoder && typeof encode === "function") {
    lock(Encoder.prototype, "encode", function (this: unknown, ...args: unknown[]) {
      if (tripped) refuse();
      const made = Reflect.apply(encode, this, args) as unknown;
      chargeView(made);
      return made;
    });
  }

  // WebAssembly memories: counted in pages of 64 KiB, at creation and on grow.
  const wasm = scope.WebAssembly as Record<string, unknown> | undefined;
  const OrigMemory = wasm?.Memory as Ctor | undefined;
  if (wasm && typeof OrigMemory === "function") {
    const ours = new WeakSet<object>();
    const memBuffer = getter(OrigMemory.prototype, "buffer");
    const proxy: Ctor = new Proxy(OrigMemory, {
      construct(o, args: unknown[], newTarget: Ctor) {
        const desc = args[0];
        const safe: Record<string, unknown> = {};
        if (typeof desc === "object" && desc !== null) {
          for (const k of ["initial", "maximum", "shared", "index", "address"]) {
            const v = (desc as Record<string, unknown>)[k];
            if (v !== undefined) safe[k] = k === "initial" || k === "maximum" ? prim(v) : v;
          }
        }
        // Shared memories reserve their maximum up front.
        const bytes = Math.max(sizeOf(safe.initial), safe.shared ? sizeOf(safe.maximum) : 0) * PAGE_BYTES;
        reserve(bytes);
        const made = Reflect.construct(o, typeof desc === "object" && desc !== null ? [safe] : args, target(OrigMemory, proxy, newTarget)) as object;
        ours.add(made);
        if (bytes > 0) {
          used += bytes;
          freed?.register(made, bytes);
        }
        return made;
      },
    });
    const grow = (OrigMemory.prototype as { grow?: (d: unknown) => number }).grow;
    if (typeof grow === "function") {
      lock(OrigMemory.prototype, "grow", function (this: object, raw: unknown) {
        const delta = prim(raw);
        const bytes = sizeOf(delta) * PAGE_BYTES;
        if (ours.has(this)) {
          reserve(bytes);
          const before = Reflect.apply(grow, this, [delta]) as number;
          used += bytes;
          freed?.register(this, bytes);
          return before;
        }
        // A memory from before the budget (Pyodide's heap): it may not grow past the budget.
        if (options.limitWasm) {
          const size = sizeOf(read(abLength, read(memBuffer, this, null), 0));
          if (size + bytes > budget) refuse();
        }
        return Reflect.apply(grow, this, [delta]) as number;
      });
    }
    replace(wasm, "Memory", OrigMemory, proxy);
    if (options.limitWasm) limitModules(wasm);
  }

  /** Refuse WebAssembly modules that declare memory of their own (it could grow out of sight). */
  function limitModules(wasm: Record<string, unknown>): void {
    const OrigModule = wasm.Module as Ctor | undefined;
    /** A private copy of the module's bytes, checked; compiled from the copy, so they can't change after the check. */
    const checked = (source: unknown): Uint8Array => {
      const U8 = scope.Uint8Array as Uint8ArrayConstructor;
      let view: Uint8Array;
      if (bufferBytes(source) !== null) view = new U8(source as ArrayBuffer);
      else {
        const buffer = read(taBuffer, source, null);
        if (buffer === null) throw new TypeError("WebAssembly needs the module's bytes");
        view = new U8(buffer as ArrayBuffer, sizeOf(read(taByteOffset, source, 0)), sizeOf(read(taByteLength, source, 0)));
      }
      const copy = view.slice();
      if (wasmDeclaresMemory(copy)) refuse();
      return copy;
    };
    if (typeof OrigModule === "function") {
      const proxy: Ctor = new Proxy(OrigModule, {
        construct(o, args: unknown[], newTarget: Ctor) {
          return Reflect.construct(o, [checked(args[0]), ...args.slice(1)], target(OrigModule, proxy, newTarget)) as object;
        },
      });
      // Also as `module.constructor`, so every module made from now on is checked.
      replace(wasm, "Module", OrigModule, proxy);
    }
    for (const name of ["compile", "instantiate"] as const) {
      const fn = wasm[name];
      if (typeof fn !== "function") continue;
      lock(wasm, name, function (this: unknown, source: unknown, ...rest: unknown[]) {
        // instantiate(module) takes an already-compiled module: it was checked when it was made.
        const isModule = typeof OrigModule === "function" && source instanceof OrigModule;
        try {
          return Reflect.apply(fn, wasm, [isModule ? source : checked(source), ...rest]) as unknown;
        } catch (err) {
          return Promise.reject(err);
        }
      });
    }
    for (const name of ["compileStreaming", "instantiateStreaming"] as const) {
      if (name in wasm) lock(wasm, name, undefined);
    }
  }

  return meter;
}
