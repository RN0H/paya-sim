/**
 * "Check it on this device" (A6), the pure part: re-run a recipe's claimed
 * result exactly the way it was measured (`measureClaim()`, claim.ts) over
 * the claim's own seeds, and turn what this device measured into one of the
 * three honest outcomes (`verifyOutcome()`, share/version.ts).
 *
 * Only values this device computed come out of here; nothing from the link
 * is echoed back as a finding. Pure: no DOM, no Three.js. The page runs it
 * in a worker (./verifyWorker.ts) so a long check never freezes the page.
 */
import { findEnv } from "../envs";
import type { Mujoco } from "../physics/engine";
import type { RobotSpec } from "../robot/spec";
import { hashRobotSpec } from "../share/hash";
import type { ClaimedResult, PolicyIO } from "../share/link";
import { verifyOutcome, type VerifyOutcome } from "../share/version";
import { measureClaim, type SeedRun } from "./claim";
import { OTHER_BODY } from "./live";
import { checkMlp, type Mlp } from "./mlp";

export interface CheckRequest {
  /** The recipe's own robot (not whatever is on screen now). */
  spec: RobotSpec;
  /** The recipe's environment id. */
  env: string;
  io: PolicyIO;
  /** The brain, already downloaded, fingerprint-checked and parsed. */
  mlp: Mlp;
  /** The body the policy says it was made for (`PolicyRef.robot`). */
  policyRobot: string;
  /** The seeds to run: the claim's own, in its order. */
  seeds: number[];
}

/** What this device measured. */
export type CheckRun =
  | { ok: true; traceHash: string; score: number | null; runs: number }
  | { ok: false; error: string };

/** Re-run a claim's seeds on this device. Never throws for bad inputs (returns the reason). */
export function checkClaim(mj: Mujoco, req: CheckRequest, onSeed?: (run: SeedRun, index: number) => void): CheckRun {
  try {
    const problems = checkMlp(req.mlp);
    if (problems.length) return { ok: false, error: problems.join(" ") };
    if (hashRobotSpec(req.spec) !== req.policyRobot) return { ok: false, error: OTHER_BODY };
    const out = measureClaim(mj, { spec: req.spec, env: findEnv(req.env), mlp: req.mlp, io: req.io, seeds: req.seeds, onSeed });
    if (!out.ok) return { ok: false, error: out.errors.join(" ") };
    return { ok: true, traceHash: out.result.traceHash, score: out.result.score, runs: out.result.runs.length };
  } catch {
    return { ok: false, error: "The check stopped unexpectedly." };
  }
}

/**
 * The verdict for a check: `null` means it didn't finish (cancelled or too
 * slow). Our runner (A4) is the deterministic one, whatever the link says,
 * so a match on it is a real match.
 */
export function checkOutcome(claim: ClaimedResult, run: CheckRun | null): VerifyOutcome {
  if (run === null) return verifyOutcome(claim, { traceHash: null, deterministic: true, usesPolicy: true });
  if (!run.ok) {
    return { kind: "couldnt-verify", reason: "cant-run", message: `Couldn't verify on this device: ${run.error}` };
  }
  return verifyOutcome(claim, { traceHash: run.traceHash, deterministic: true, usesPolicy: true, score: run.score });
}
