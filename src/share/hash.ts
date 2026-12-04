/**
 * Canonical hashing: the same robot, policy or sim state gets the same
 * SHA-256 on every browser and in Node.
 *
 * Canonical JSON follows RFC 8785 (JSON Canonicalization Scheme): object
 * keys sorted by UTF-16 code units, no whitespace, strings escaped as
 * `JSON.stringify` does, and numbers in ECMAScript's shortest round-trip
 * form (exactly specified by the language, so identical everywhere).
 * `-0` is written as `0`; NaN and infinities can't be hashed.
 *
 * SHA-256 is implemented here in plain JavaScript rather than with
 * `crypto.subtle`: the site is served from the owner's laptop over plain
 * HTTP on the local network, and `crypto.subtle` only exists in secure
 * contexts (HTTPS or localhost), so a phone on Wi-Fi wouldn't have it.
 *
 * Pure logic: no DOM, no Three.js.
 */
import { compileHumanoid } from "../robot/humanoid";
import type { AnyRobotSpec, HumanoidSpec } from "../robot/humanoidSpec";
import type { RobotSpec } from "../robot/spec";
import type { PolicyRef } from "./link";

// ---- SHA-256 (FIPS 180-4) ----------------------------------------------------

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** Incremental SHA-256, for hashing large files (policy weights) in chunks. */
export class Sha256 {
  private h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  private block = new Uint8Array(64);
  private used = 0;
  private bytes = 0;
  private w = new Uint32Array(64);
  private done = false;

  update(data: Uint8Array): this {
    if (this.done) throw new Error("Sha256: update after digest");
    let i = 0;
    this.bytes += data.length;
    if (this.used > 0) {
      const take = Math.min(64 - this.used, data.length);
      this.block.set(data.subarray(0, take), this.used);
      this.used += take;
      i = take;
      if (this.used < 64) return this;
      this.compress(this.block, 0);
      this.used = 0;
    }
    for (; i + 64 <= data.length; i += 64) this.compress(data, i);
    if (i < data.length) {
      this.block.set(data.subarray(i), 0);
      this.used = data.length - i;
    }
    return this;
  }

  /** The digest as 64 lowercase hex characters. */
  hex(): string {
    if (this.done) throw new Error("Sha256: digest twice");
    this.done = true;
    const bitsHi = Math.floor(this.bytes / 0x20000000);
    const bitsLo = (this.bytes * 8) >>> 0;
    const pad = new Uint8Array(((this.used + 9 + 63) & ~63) - this.used);
    pad[0] = 0x80;
    const n = pad.length;
    pad[n - 8] = bitsHi >>> 24;
    pad[n - 7] = bitsHi >>> 16;
    pad[n - 6] = bitsHi >>> 8;
    pad[n - 5] = bitsHi;
    pad[n - 4] = bitsLo >>> 24;
    pad[n - 3] = bitsLo >>> 16;
    pad[n - 2] = bitsLo >>> 8;
    pad[n - 1] = bitsLo;
    this.done = false;
    const total = this.bytes;
    this.update(pad);
    this.bytes = total;
    this.done = true;
    let out = "";
    for (const v of this.h) out += v.toString(16).padStart(8, "0");
    return out;
  }

  private compress(d: Uint8Array, at: number): void {
    const w = this.w;
    for (let t = 0; t < 16; t++) {
      const j = at + t * 4;
      w[t] = ((d[j]! << 24) | (d[j + 1]! << 16) | (d[j + 2]! << 8) | d[j + 3]!) >>> 0;
    }
    for (let t = 16; t < 64; t++) {
      const a = w[t - 15]!;
      const b = w[t - 2]!;
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[t] = (w[t - 16]! + s0 + w[t - 7]! + s1) >>> 0;
    }
    const h = this.h;
    let a = h[0]!, b = h[1]!, c = h[2]!, e = h[4]!, f = h[5]!, g = h[6]!, dd = h[3]!, hh = h[7]!;
    for (let t = 0; t < 64; t++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[t]! + w[t]!) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (dd + t1) >>> 0;
      dd = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0]! + a) >>> 0;
    h[1] = (h[1]! + b) >>> 0;
    h[2] = (h[2]! + c) >>> 0;
    h[3] = (h[3]! + dd) >>> 0;
    h[4] = (h[4]! + e) >>> 0;
    h[5] = (h[5]! + f) >>> 0;
    h[6] = (h[6]! + g) >>> 0;
    h[7] = (h[7]! + hh) >>> 0;
  }
}

/** SHA-256 of `bytes` (or of a string's UTF-8 bytes), as lowercase hex. */
export function sha256Hex(input: Uint8Array | string): string {
  return new Sha256().update(typeof input === "string" ? new TextEncoder().encode(input) : input).hex();
}

/** A SHA-256 hex digest: exactly 64 lowercase hex characters. */
export const isSha256 = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{64}$/.test(x);

// ---- canonical JSON (RFC 8785) ---------------------------------------------------

/**
 * Canonical JSON text for a plain JSON value. Throws on values JSON can't
 * represent exactly (NaN, infinities, functions, undefined in arrays,
 * cycles), because a hash of a guess is worse than no hash.
 * Object properties whose value is `undefined` are left out, as
 * `JSON.stringify` does.
 */
export function canonicalJson(value: unknown): string {
  const seen = new Set<object>();
  const out: string[] = [];
  const walk = (x: unknown): void => {
    if (x === null) out.push("null");
    else if (typeof x === "boolean") out.push(x ? "true" : "false");
    else if (typeof x === "number") {
      if (!Number.isFinite(x)) throw new Error("canonicalJson: NaN and infinities can't be hashed");
      out.push(Object.is(x, -0) ? "0" : String(x));
    } else if (typeof x === "string") out.push(str(x));
    else if (Array.isArray(x)) {
      if (seen.has(x)) throw new Error("canonicalJson: cycle");
      seen.add(x);
      out.push("[");
      x.forEach((v, i) => {
        if (i) out.push(",");
        if (v === undefined) throw new Error("canonicalJson: undefined in an array");
        walk(v);
      });
      out.push("]");
      seen.delete(x);
    } else if (typeof x === "object") {
      const proto = Object.getPrototypeOf(x) as unknown;
      // Typed arrays, Maps, Dates… have no single JSON form: convert them first.
      if (proto !== Object.prototype && proto !== null) throw new Error("canonicalJson: only plain objects and arrays can be hashed");
      if (seen.has(x)) throw new Error("canonicalJson: cycle");
      seen.add(x);
      const rec = x as Record<string, unknown>;
      // Default sort compares UTF-16 code units, as RFC 8785 requires.
      const keys = Object.keys(rec).filter((k) => rec[k] !== undefined).sort();
      out.push("{");
      keys.forEach((k, i) => {
        if (i) out.push(",");
        out.push(str(k), ":");
        walk(rec[k]);
      });
      out.push("}");
      seen.delete(x);
    } else throw new Error(`canonicalJson: can't hash a ${typeof x}`);
  };
  walk(value);
  return out.join("");
}

/** True when `s` has an unpaired UTF-16 surrogate (RFC 8785 refuses them: they have no UTF-8 form). */
function hasLoneSurrogate(s: string): boolean {
  // A loop, not a lookbehind regex: Safari before 16.4 can't parse lookbehind.
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i++;
      else return true;
    } else if (c >= 0xdc00 && c <= 0xdfff) return true;
  }
  return false;
}
function str(s: string): string {
  if (hasLoneSurrogate(s)) throw new Error("canonicalJson: text with a lone surrogate can't be hashed");
  return JSON.stringify(s);
}

/** SHA-256 of the canonical JSON of `value`. */
export function hashJson(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

// ---- what we hash -------------------------------------------------------------------
// Each hash is domain-separated with a tag, so a robot spec and a policy
// reference that happen to have the same JSON never share a hash.

/**
 * The robot's body fingerprint: the hash a policy names as the body it was
 * trained for (`policy.robot`). Only what changes the physics counts: the
 * name and colour don't, and sensors are a set (their order doesn't matter),
 * so renaming or recolouring a robot keeps its policy's "made for this body".
 *
 * The user's own parts count (critic #69): each one's id (the SHA-256 of its
 * whole package, so its shape, mass and joint), where it sits and which of
 * its points touches the chassis, in the robot's order (the order names the
 * parts in the model). A robot without parts leaves `parts` out, so its
 * fingerprint is the same as before parts existed and older links keep
 * fitting their brains.
 */
export function hashRobotSpec(spec: RobotSpec): string {
  const mounts = spec.ingredients ?? [];
  const body = {
    version: spec.version,
    chassis: spec.chassis,
    wheels: spec.wheels,
    motor: spec.motor,
    caster: spec.caster,
    sensors: [...new Set(spec.sensors)].sort(),
    parts: mounts.length ? mounts.map((m) => ({ id: m.id, spot: m.spot, point: m.point })) : undefined,
  };
  return hashJson({ kind: "paya/robot", v: 1, body });
}

/** The SHA-256 of each bundled humanoid's own model text (computed once). */
const humanoidModels = new Map<string, string>();

/**
 * A humanoid's body fingerprint (A7): which bundled body it is, its format
 * version, and the SHA-256 of its model as this site builds it (named and
 * placed the same way every time). The recipe's name doesn't count, like a
 * rover's. Because the model itself is hashed, any retuning of the body
 * (motors, pose, timestep, shapes) gives a new fingerprint: a brain made for
 * the old body is then honestly "made for a different body" instead of
 * running and being blamed for a different result (critic #41, #69).
 * Tagged apart from rovers, so no rover can ever share it.
 */
export function hashHumanoidSpec(spec: HumanoidSpec): string {
  let model = humanoidModels.get(spec.body);
  if (model === undefined) humanoidModels.set(spec.body, (model = sha256Hex(compileHumanoid(spec.body, { modelName: "paya-body" }))));
  return hashJson({ kind: "paya/humanoid", v: 1, body: { version: spec.version, body: spec.body, model } });
}

/** The body fingerprint of any robot a recipe carries (`policy.robot` names it). */
export function hashBody(spec: AnyRobotSpec): string {
  return (spec as Partial<HumanoidSpec>).kind === "humanoid" ? hashHumanoidSpec(spec as HumanoidSpec) : hashRobotSpec(spec as RobotSpec);
}

/** A full physics state, as a policy runner or verifier records it. */
export interface SimStateSnapshot {
  time: number;
  qpos: ArrayLike<number>;
  qvel: ArrayLike<number>;
  /** Actuator activations (`data.act`), if the model has any. */
  act?: ArrayLike<number>;
  /** Controls applied at this state (`data.ctrl`). */
  ctrl?: ArrayLike<number>;
}

/**
 * Hash of a sim state. Numbers are written in shortest round-trip form,
 * so two states hash the same only when every value is bit-identical
 * (apart from the sign of zero).
 */
export function hashSimState(state: SimStateSnapshot): string {
  const arr = (a: ArrayLike<number> | undefined) => (a === undefined ? undefined : Array.from(a));
  return hashJson({ kind: "paya/state", v: 1, time: state.time, qpos: arr(state.qpos), qvel: arr(state.qvel), act: arr(state.act), ctrl: arr(state.ctrl) });
}

/** Hash of a policy reference (`ShareCore.policy`). */
export function hashPolicyRef(policy: PolicyRef): string {
  return hashJson({ kind: "paya/policy", v: 1, policy });
}
