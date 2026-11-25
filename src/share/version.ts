/**
 * Engine versions: which physics build and policy runner made a claimed
 * result, and what to say when that isn't the build this site runs.
 *
 * A claim records `{ mujoco, runner }`. Results only reproduce bit-for-bit on
 * the exact same versions, so when they differ the verify step says so in
 * plain words instead of a generic "couldn't verify", and the recipe still
 * opens and runs. Pure: no DOM, no Three.js, no MuJoCo handle.
 */
import type { ClaimedResult } from "./link";

/**
 * The MuJoCo build this site runs. Pinned for alpha (ground rule 6); a unit
 * test checks it matches package.json and the loaded WASM's
 * `mj_versionString()`, so it can't drift silently.
 */
export const MUJOCO_VERSION = "3.17.0";

/**
 * The deterministic policy runner (A4), as `<name>/<generation>`. Bump the
 * generation whenever a change could alter any action the runner computes
 * (activation code, operation order, observation building).
 */
export const POLICY_RUNNER = "paya-mlp/1";

export interface EngineVersion {
  mujoco: string;
  runner: string;
}

/** What this site runs; record this in every claim it makes. */
export function currentEngine(): EngineVersion {
  return { mujoco: MUJOCO_VERSION, runner: POLICY_RUNNER };
}

/**
 * How a claim's engine relates to this site's:
 * - `same`: identical, so results must match exactly;
 * - `older` / `newer`: every part that differs is older (or newer) here;
 * - `different`: mixed, or a version we can't put in order (another runner,
 *   an unreadable label).
 */
export type EngineMatch = "same" | "older" | "newer" | "different";

/** Dotted numbers ("3.17.0" → [3, 17, 0]); null when it isn't one. */
function dotted(v: string): number[] | null {
  if (!/^\d{1,6}(\.\d{1,6}){0,3}$/.test(v)) return null;
  return v.split(".").map(Number);
}

/** -1 / 0 / 1, or null when the two can't be put in order. */
function compareDotted(a: string, b: string): number | null {
  const x = dotted(a);
  const y = dotted(b);
  if (!x || !y) return null;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** Runners compare by generation only when they're the same runner. */
function compareRunner(a: string, b: string): number | null {
  const m = /^(.+)\/(\d{1,6})$/.exec(a);
  const n = /^(.+)\/(\d{1,6})$/.exec(b);
  if (!m || !n || m[1] !== n[1]) return null;
  return Math.sign(Number(m[2]) - Number(n[2]));
}

/**
 * Compare the engine a claim was made with (`made`) to this site's (`here`).
 * The runner only matters when a policy drove the robot: a program recipe
 * doesn't go through it, so `usesPolicy: false` ignores it.
 */
export function compareEngine(made: EngineVersion, here: EngineVersion = currentEngine(), usesPolicy = true): EngineMatch {
  const sameRunner = !usesPolicy || made.runner === here.runner;
  if (made.mujoco === here.mujoco && sameRunner) return "same";
  const parts = [
    made.mujoco === here.mujoco ? 0 : compareDotted(made.mujoco, here.mujoco),
    sameRunner ? 0 : compareRunner(made.runner, here.runner),
  ];
  if (parts.some((p) => p === null)) return "different";
  // Spelled differently but equal ("3.17" vs "3.17.0"): not older, not newer.
  if (parts.every((p) => p === 0)) return "different";
  if (parts.every((p) => p! <= 0)) return "older";
  if (parts.every((p) => p! >= 0)) return "newer";
  return "different";
}

/** One plain sentence about a version difference; null when the versions match. */
export function engineNote(match: EngineMatch): string | null {
  switch (match) {
    case "same":
      return null;
    case "older":
      return "Made with an older version of Paya Sim, so results may differ.";
    case "newer":
      return "Made with a newer version of Paya Sim, so results may differ.";
    case "different":
      return "Made with a different version of Paya Sim, so results may differ.";
  }
}

/**
 * The outcome of "Check it on this device" (A6 runs it; this decides what it
 * means). Never a false "verified": only an exact trace-hash match on the
 * deterministic runner verifies.
 */
export type VerifyOutcome =
  | { kind: "verified"; message: string }
  | { kind: "couldnt-verify"; reason: "version" | "different-result" | "not-deterministic" | "cant-run" | "not-standard"; message: string }
  | { kind: "didnt-finish"; message: string };

export interface VerifyRun {
  /** Trace hash measured on this device, or null when the run was cancelled or too slow. */
  traceHash: string | null;
  /** Whether it ran deterministically: true for programs (lockstep), the policy's own flag for policies. */
  deterministic: boolean;
  /** Whether a policy drove the robot (so the runner version matters). */
  usesPolicy: boolean;
  /**
   * The score measured on this device, when the claim has one. When given,
   * it must equal the claimed score exactly too: the trace hash doesn't
   * cover the score, so a link could pair a real run with a made-up score.
   */
  score?: number | null;
}

/** Turn a local re-run into one of the three honest outcomes, in plain words. */
export function verifyOutcome(claim: ClaimedResult, run: VerifyRun, here: EngineVersion = currentEngine()): VerifyOutcome {
  if (run.traceHash === null) {
    return { kind: "didnt-finish", message: "Didn't finish on this device, so the result wasn't checked." };
  }
  const sameScore = run.score === undefined || run.score === claim.score;
  if (run.deterministic && run.traceHash === claim.traceHash && sameScore) {
    return { kind: "verified", message: "Verified on this device: it did exactly what was claimed." };
  }
  // A version difference explains a mismatch better than anything else, so say it first.
  const note = engineNote(compareEngine(claim.engine, here, run.usesPolicy));
  if (note) return { kind: "couldnt-verify", reason: "version", message: `Couldn't verify on this device. ${note}` };
  if (!run.deterministic) {
    return {
      kind: "couldnt-verify",
      reason: "not-deterministic",
      message: "Couldn't verify on this device: this robot's brain can give slightly different results on different devices.",
    };
  }
  return {
    kind: "couldnt-verify",
    reason: "different-result",
    message: "Couldn't verify on this device: it ran differently from what was claimed.",
  };
}
