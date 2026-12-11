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
import { findEnv, PARTS_NOT_BUILT } from "../envs";
import type { Mujoco } from "../physics/engine";
import type { AnyRobotSpec } from "../robot/humanoidSpec";
import type { PreparedIngredient } from "../robot/ingredient";
import { hashBody } from "../share/hash";
import type { ClaimedResult, PolicyIO } from "../share/link";
import { compareEngine, engineNote, verifyOutcome, type VerifyOutcome } from "../share/version";
import { measureClaim, type SeedRun } from "./claim";
import { TOO_MUCH_WORK } from "./cost";
import { BAD_OUTPUT } from "./driver";
import { DOWNLOAD_CANCELLED, DOWNLOAD_FAILED, HASH_MISMATCH, REDIRECT_REFUSED, NOT_HTTPS, PRIVATE_ADDRESS } from "./fetch";
import { PARSE_TIMEOUT, TOO_BIG, TOO_MANY_ENTRIES, TOO_MANY_LAYERS, TOO_MANY_PARAMETERS, TOO_WIDE, WORKER_FAILED } from "./limits";
import { NOT_A_POLICY, PICKLE_REFUSED } from "./load";
import { NOT_AN_MLP, NOT_ONNX } from "./onnx";
import { NO_LAYOUT, NOT_SAFETENSORS } from "./safetensors";
import { OTHER_BODY } from "./live";
import { checkMlp, type Mlp } from "./mlp";
import { claimProblem, isStandardClaim, standardSeeds } from "./score";

export interface CheckRequest {
  /** The recipe's own robot (not whatever is on screen now): a rover or a humanoid. */
  spec: AnyRobotSpec;
  /**
   * The rover's own parts (`spec.ingredients`), as [id, ingredient] pairs:
   * only ingredients that passed the gate on the page (`validateIngredient`,
   * after their file's fingerprint matched the id). A list rather than a
   * function so it can be sent to the check worker. Critic #69.
   */
  parts?: [string, PreparedIngredient][];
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
    if (hashBody(req.spec) !== req.policyRobot) return { ok: false, error: OTHER_BODY };
    const parts = new Map(req.parts ?? []);
    const out = measureClaim(mj, { spec: req.spec, parts: (id) => parts.get(id), env: findEnv(req.env), mlp: req.mlp, io: req.io, seeds: req.seeds, onSeed });
    if (!out.ok) return { ok: false, error: out.errors.join(" ") };
    return { ok: true, traceHash: out.result.traceHash, score: out.result.score, runs: out.result.runs.length };
  } catch {
    return { ok: false, error: "The check stopped unexpectedly." };
  }
}

/** Reasons we wrote ourselves, safe to show as this device's finding. */
const OWN_REASONS = new Set([OTHER_BODY, PARTS_NOT_BUILT, HASH_MISMATCH, DOWNLOAD_FAILED, REDIRECT_REFUSED, DOWNLOAD_CANCELLED, NOT_HTTPS, PRIVATE_ADDRESS, TOO_BIG, PICKLE_REFUSED, TOO_MUCH_WORK]);
const OWN_PATTERNS = [/^We couldn't download this robot's brain file \(the server answered \d{3}\)\.$/];

/** Fixed reasons only Watch shows (see `watchReason`): none quote the link or the file. */
const WATCH_OWN = new Set([
  BAD_OUTPUT, PARSE_TIMEOUT, WORKER_FAILED, TOO_MANY_PARAMETERS, TOO_MANY_LAYERS, TOO_WIDE, TOO_MANY_ENTRIES,
  NOT_A_POLICY, NOT_SAFETENSORS, NO_LAYOUT, NOT_ONNX, NOT_AN_MLP,
]);

/** Shown instead of any reason that could quote text from the link or the brain file. */
export const CANT_RUN = "this robot's brain couldn't run here.";

/**
 * A reason for the "couldn't verify" verdict that can't carry the sharer's
 * words: refusals can quote names from the link or the brain file (sensor
 * names, layer types), and the verdict sits under "Checked on this device"
 * (critic #53). Our own fixed messages pass; anything else is replaced.
 */
export function ownReason(error: string): string {
  if (OWN_REASONS.has(error) || OWN_PATTERNS.some((p) => p.test(error))) return error;
  return CANT_RUN;
}

/**
 * #203: what "Watch it drive itself" says when a link's brain can't start or
 * stops. Same filter as the check (`ownReason`): binding refusals quote the
 * link's I/O labels (sensor, source and motor names) and parse refusals can
 * quote the brain file, so those become one fixed sentence. Our own fixed
 * messages pass, plus the fixed reasons only Watch meets: the driver's
 * `BAD_OUTPUT` (a live run's, so the check path's `ownReason` leaves it out
 * on purpose) and reading the file (`WATCH_OWN`: too slow, over a phone's
 * limits, not a brain file we read), which say something useful about this
 * file or device. Always a sentence that starts with a capital.
 */
export function watchReason(error: string): string {
  const reason = WATCH_OWN.has(error) ? error : ownReason(error);
  return reason.charAt(0).toUpperCase() + reason.slice(1);
}

/** Why a claim over anything but the world's standard starts isn't checked (critic #95). */
export const NOT_STANDARD =
  "this score wasn't measured from the world's standard starting spots, so it can't be checked.";

/**
 * The verdict for a claim that can't be checked because of the seeds it
 * lists, decided before anything is fetched or run; null when its seeds are
 * the world's standard ones (or the world has no claim score, which the run
 * itself refuses). The seeds belong to the world, not the sharer: a link
 * that repeats one lucky start, or lists only the starts that worked, would
 * otherwise reproduce exactly and read as "verified" (critic #95). A claim
 * that also names another version of Paya Sim gets the version message
 * instead, like any mismatch in `verifyOutcome()` (either way, never
 * verified). If a world's standard starts ever change, bump `CLAIM_FORMAT`
 * (claim.ts): the engine label alone doesn't record them.
 */
export function unstandardClaim(env: string | null | undefined, claim: ClaimedResult): VerifyOutcome | null {
  if (standardSeeds(env) === null || isStandardClaim(env, claim.seeds)) return null;
  const note = engineNote(compareEngine(claim.engine));
  if (note) return { kind: "couldnt-verify", reason: "version", message: `Couldn't verify on this device. ${note}` };
  return { kind: "couldnt-verify", reason: "not-standard", message: `Couldn't verify on this device: ${NOT_STANDARD}` };
}

/** Why a claim in a world with no claim score isn't checked (#104). */
export const NO_SCORE = "this world has no score that can be checked yet.";

/** Why a claimed score no run could produce isn't checked (#104: a lap time of -1 s). */
export const IMPOSSIBLE_SCORE = "the score it claims isn't possible in this world, so it can't be checked.";

/**
 * The verdict for any claim that can't be checked, decided from the link
 * alone before anything is fetched or run (#104), or null when it can be
 * checked. A world with no claim score and an impossible score are refused
 * whatever version made them: no run here could match. A claim from other
 * starts gets `unstandardClaim()`'s verdict (the version message when it
 * also names another version).
 */
export function uncheckableClaim(env: string | null | undefined, claim: ClaimedResult): VerifyOutcome | null {
  switch (claimProblem(env, claim)) {
    case "no-score":
      return { kind: "couldnt-verify", reason: "no-score", message: `Couldn't verify on this device: ${NO_SCORE}` };
    case "not-standard":
      return unstandardClaim(env, claim);
    case "impossible-score":
      return { kind: "couldnt-verify", reason: "impossible-score", message: `Couldn't verify on this device: ${IMPOSSIBLE_SCORE}` };
    default:
      return null;
  }
}

/** No start listed twice, and seed 0 (the start "Watch it drive itself" plays) included. */
export function seedsLookHonest(seeds: readonly number[]): boolean {
  return seeds.includes(0) && new Set(seeds).size === seeds.length;
}

/**
 * The verdict for a check: `null` means it didn't finish (cancelled or too
 * slow). Our runner (A4) is the deterministic one, whatever the link says,
 * so a match on it is a real match. Pass the recipe's world (`env`) so a
 * claim that wasn't measured from its standard starts is never "verified"
 * (`unstandardClaim()`); the page always does.
 */
export function checkOutcome(claim: ClaimedResult, run: CheckRun | null, env?: string | null): VerifyOutcome {
  if (env !== undefined) {
    const off = uncheckableClaim(env, claim);
    if (off) return off;
  }
  if (run === null) return verifyOutcome(claim, { traceHash: null, deterministic: true, usesPolicy: true });
  if (!run.ok) {
    return { kind: "couldnt-verify", reason: "cant-run", message: `Couldn't verify on this device: ${ownReason(run.error)}` };
  }
  // Belt and braces for callers that don't name the world: a repeated start, or a list without the
  // start everyone watches (seed 0), is never verified.
  if (!seedsLookHonest(claim.seeds)) {
    return { kind: "couldnt-verify", reason: "not-standard", message: `Couldn't verify on this device: ${NOT_STANDARD}` };
  }
  return verifyOutcome(claim, { traceHash: run.traceHash, deterministic: true, usesPolicy: true, score: run.score });
}
