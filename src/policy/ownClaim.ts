/**
 * A6 box 5: a brain the person gave their own robot follows the same rules
 * as a shared one. Its weights are fingerprinted on attach (attach.ts); this
 * is the other half: "Time its laps" measures a claimed result for it on
 * this device, the same way A5's script measured the line rover's (the same
 * `measureClaim()`, run in the check worker), so a link made with it carries
 * a claim that whoever opens it can check with "Check it on this device",
 * and get the same three honest outcomes.
 *
 * A measured claim belongs to the exact brain, body and world it was
 * measured on: change any of them and links leave it out.
 *
 * Pure: no DOM, no Three.js.
 */
import type { RobotSpec } from "../robot/spec";
import { hashRobotSpec } from "../share/hash";
import type { ClaimedResult } from "../share/link";
import { currentEngine } from "../share/version";
import { CLAIM_SCORES, formatClaimScore } from "./score";
import { ownReason, type CheckRun } from "./verify";

/** The seeds a home-made claim is measured over: the line track's standard starts (the same as A5's line rover). */
export const OWN_CLAIM_SEEDS: readonly number[] = CLAIM_SCORES.line!.seeds;

export const TIMING_ONLY_LINE = "Lap times can only be measured on the line track for now. Pick “Line track” as the world first.";
export const NOT_A_CLEAN_LAP = "It didn't finish a clean lap on every run, so links won't claim a lap time.";
export const TIMING_STOPPED = "Timing stopped. Links won't claim a lap time.";
export const TIMING_TOO_SLOW = "Timing didn't finish in time on this device, so links won't claim a lap time.";
export const TIMING_NO_PARTS = "Lap times can't be measured for robots with your own parts yet. Take the parts off to time its laps.";
export const CLAIM_DROPPED = "The robot, its world or its brain changed after it was timed, so links leave the lap time out. Time it again to share one.";

/** A claim measured here, and what it was measured on. */
export interface OwnClaim {
  claim: ClaimedResult;
  /** The brain's weights' SHA-256. */
  sha256: string;
  /** The body's hash (`hashRobotSpec`). */
  body: string;
  /** The world (environment id). */
  env: string;
}

/**
 * The body a lap time is measured on, or null when it can't be timed: the
 * claim runner and the body fingerprint don't include mounted parts yet
 * (critic #69), so a claim made with parts on would describe a different
 * robot from the one that drives.
 */
export function timingBody(spec: RobotSpec): string | null {
  return spec.ingredients?.length ? null : hashRobotSpec(spec);
}

/**
 * Whether lap times can be measured in this world: the line track only.
 * The walkway has a claim score too (A7), but timing a home-made brain
 * there (and the words for it) isn't built yet.
 */
export function canTimeIn(env: string | null | undefined): boolean {
  return env === "line";
}

export type Timed = { ok: true; value: OwnClaim; message: string } | { ok: false; message: string };

/**
 * Turn what this device measured into a claim, or the plain reason it isn't
 * one. `null` means timing didn't finish: `cancelled` when the person
 * stopped it, otherwise it was too slow. Only a run
 * where every seed finished a clean lap makes a claim, as for A5.
 */
export function ownClaimFrom(run: CheckRun | null, on: { sha256: string; body: string; env: string; seeds: readonly number[] }, cancelled = false): Timed {
  if (run === null) return { ok: false, message: cancelled ? TIMING_STOPPED : TIMING_TOO_SLOW };
  if (!run.ok) return { ok: false, message: `Couldn't time it on this device: ${ownReason(run.error)}` };
  if (run.score === null || !Number.isFinite(run.score) || run.runs !== on.seeds.length) return { ok: false, message: NOT_A_CLEAN_LAP };
  const claim: ClaimedResult = { score: run.score, traceHash: run.traceHash, seeds: [...on.seeds], engine: currentEngine() };
  return {
    ok: true,
    value: { claim, sha256: on.sha256, body: on.body, env: on.env },
    message: `${formatClaimScore(on.env, run.score, run.runs)}, measured on this device. Links you share include it, and whoever opens one can check it on their own device.`,
  };
}

/** The claim a link may carry for this brain on this body and world, or null. */
export function ownClaimForLink(own: OwnClaim | null | undefined, now: { sha256: string; body: string | null; env: string }): ClaimedResult | null {
  if (!own || now.body === null) return null;
  return own.sha256 === now.sha256 && own.body === now.body && own.env === now.env ? own.claim : null;
}
