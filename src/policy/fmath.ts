/**
 * Fixed math for the policy runner: exp, expm1, tanh, sigmoid and ELU built
 * from IEEE-754 basic arithmetic only (+ - * /, plus the exact Math.round /
 * Math.abs), so every browser computes the same bits.
 *
 * `Math.exp`, `Math.tanh` and the other transcendental `Math.*` functions are
 * not specified to the last bit: Safari, Chrome and Firefox may round them
 * differently, and one different bit in one activation changes the whole
 * trajectory. A shared score can only be checked exactly if every device
 * computes every action identically, so the runner never calls them.
 *
 * Accuracy (checked in tests/unit/policy.test.ts against Math.* over
 * dense samples): `fexp` within 4e-16 relative (normal results),
 * `fexpm1` within 8e-16 relative, `ftanh` and `fsigmoid` within 3e-16
 * absolute. That is a few
 * units in the last place: far below float32 weight precision.
 *
 * Pure: no DOM, no Three.js. Changing anything here changes actions, so bump
 * `POLICY_RUNNER` in src/share/version.ts with it.
 */

// ln 2 split in two (fdlibm's constants): LN2_HI has trailing zero bits, so
// k * LN2_HI is exact for every k the range reduction uses.
const LN2_HI = 6.93147180369123816490e-1;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700e0;
/** Above this exp overflows to Infinity; below EXP_UNDER it is 0. */
const EXP_OVER = 709.782712893384;
const EXP_UNDER = -745.1332191019412;

/** 1/n!, n = 0..14, as exact-as-possible doubles (computed by division at load: basic arithmetic, so identical everywhere). */
const INV_FACT: number[] = (() => {
  const out = [1];
  for (let n = 1; n <= 14; n++) out.push(out[n - 1]! / n);
  return out;
})();

const view = new DataView(new ArrayBuffer(8));
/** 2^k exactly, for an integer k in [-1022, 1023] (built from its bits). */
function pow2(k: number): number {
  view.setUint32(0, (k + 1023) << 20);
  view.setUint32(4, 0);
  return view.getFloat64(0);
}

/** 2^-24 (the float16 subnormal step), written out exactly. */
const TWO_POW_M24 = 5.9604644775390625e-8;

/** An IEEE float16 bit pattern as a number (exact: float16 widens to float64 without rounding). */
export function halfToNumber(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const exp = (bits >> 10) & 0x1f;
  const frac = bits & 0x3ff;
  if (exp === 0) return sign * frac * TWO_POW_M24;
  if (exp === 31) return frac ? NaN : sign * Infinity;
  return sign * (1 + frac / 1024) * pow2(exp - 15);
}

/** e^r - 1 for |r| <= 0.35, by its Taylor series to r^14 (truncation < 1e-19). */
function expm1Small(r: number): number {
  let p = INV_FACT[14]!;
  for (let n = 13; n >= 1; n--) p = p * r + INV_FACT[n]!;
  return p * r;
}

/** e^x. */
export function fexp(x: number): number {
  if (x !== x) return NaN;
  if (x > EXP_OVER) return Infinity;
  if (x < EXP_UNDER) return 0;
  const k = Math.round(x * INV_LN2);
  const r = x - k * LN2_HI - k * LN2_LO; // |r| <= ~0.347
  const p = 1 + expm1Small(r);
  if (k > 1023) return p * pow2(1023) * pow2(k - 1023);
  if (k < -1022) return p * pow2(k + 600) * pow2(-600);
  return p * pow2(k);
}

/** e^x - 1, accurate near 0 (where `fexp(x) - 1` would lose digits). */
export function fexpm1(x: number): number {
  if (x !== x) return NaN;
  if (Math.abs(x) <= 0.35) return expm1Small(x);
  if (x < -40) return -1;
  return fexp(x) - 1;
}

/** Hyperbolic tangent: odd (ftanh(-x) === -ftanh(x), except that ftanh(-0) is +0). */
export function ftanh(x: number): number {
  if (x !== x) return NaN;
  const a = Math.abs(x);
  // tanh(a) = 1 to double precision for a > 19.1.
  const t = a > 20 ? 1 : (() => {
    const e = fexpm1(2 * a);
    return e / (e + 2);
  })();
  return x < 0 ? -t : t;
}

/** Logistic sigmoid 1 / (1 + e^-x). */
export function fsigmoid(x: number): number {
  if (x !== x) return NaN;
  if (x >= 0) return 1 / (1 + fexp(-x));
  const e = fexp(x);
  return e / (1 + e);
}

/** ELU: x for x > 0, alpha * (e^x - 1) otherwise. */
export function felu(x: number, alpha = 1): number {
  return x > 0 ? x : alpha * fexpm1(x);
}

/** 1/n!, n = 0..21 (as above, by division only). */
const INV_FACT_TRIG: number[] = (() => {
  const out = [1];
  for (let n = 1; n <= 21; n++) out.push(out[n - 1]! / n);
  return out;
})();

/** π/2 as the nearest double (fdlibm's pio2). */
const HALF_PI = 1.5707963267948966;

/** sin r and cos r for |r| <= π/4, by their Taylor series to r^21 / r^20 (truncation < 1e-22). */
function sinCosSmall(r: number): [number, number] {
  const r2 = r * r;
  let s = INV_FACT_TRIG[21]!;
  for (let n = 19; n >= 1; n -= 2) s = INV_FACT_TRIG[n]! - s * r2;
  let c = INV_FACT_TRIG[20]!;
  for (let n = 18; n >= 0; n -= 2) c = INV_FACT_TRIG[n]! - c * r2;
  return [s * r, c];
}

/**
 * `[sin 2πf, cos 2πf]` for a fraction of a turn `f` (any finite number; only
 * its fractional part matters): a gait clock. Exact quarter turns give exact
 * values (f = 0.25 → [1, 0]). Accuracy: within 1e-15 absolute of `Math.sin`
 * / `Math.cos` (tests/unit/walkInputs.test.ts). Non-finite `f` gives NaNs.
 */
export function fsincos2pi(f: number): [number, number] {
  if (!Number.isFinite(f)) return [NaN, NaN];
  const frac = f - Math.floor(f); // exact: [0, 1)
  const u = frac * 4; // exact (a power of two)
  const k = Math.round(u); // 0..4: the nearest quarter turn
  const [s, c] = sinCosSmall((u - k) * HALF_PI); // u - k is exact
  // `+ 0` turns -0 into +0, so half turns read [0, -1] rather than [-0, -1].
  switch (k & 3) {
    case 0:
      return [s + 0, c + 0];
    case 1:
      return [c + 0, -s + 0];
    case 2:
      return [-s + 0, -c + 0];
    default:
      return [-c + 0, s + 0];
  }
}
