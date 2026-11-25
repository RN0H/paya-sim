/**
 * The "Details" behind a shared recipe: fingerprints (hashes), the policy's
 * file, license and source, and the claimed result with the engine that
 * made it. Plain words first, the technical term beside it. Pure: the UI
 * (`RemixBar`) only renders these rows.
 *
 * Two groups, never mixed (critic #53): everything that comes from the link
 * is "The sharer says" and reads as their claim;
 * only `deviceDetails()`, from values this device measured, is "Checked on
 * this device". Nothing a link supplies can land in that group.
 */
import { formatClaimScore, isStandardClaim, standardSeeds } from "../policy/score";
import { compareEngine, engineNote, type VerifyOutcome } from "./version";
import { hashRobotSpec } from "./hash";
import type { ShareState } from "./link";

/**
 * A web address as the browser will really use it (punycode hosts, escaped
 * characters), so a lookalike or right-to-left trick can't hide the real host.
 */
function shownUrl(url: string): string {
  try {
    return new URL(url).href;
  } catch {
    return url;
  }
}

export interface DetailRow {
  /** Plain label, e.g. "Robot fingerprint (hash)". */
  term: string;
  /** The value as text. */
  value: string;
  /** Set when the value is a web address to open. */
  href?: string;
  /** Long unbreakable text (hashes): the UI lets it wrap anywhere. */
  code?: boolean;
  /** "device" only for values this device computed (`deviceDetails()`); everything else is the sharer's. */
  group?: "sharer" | "device";
}

/** A version label as written, if it looks like one; otherwise a neutral phrase (a label can't say "verified"). */
const versionLabel = (s: string) => (/^[A-Za-z0-9._-]{1,32}(\/\d{1,6})?$/.test(s) && !/verif|check/i.test(s) ? s : "a version label we don't recognise");

/** The claim in one plain line for the remix bar, or null when the recipe has none. */
export function claimSummary(state: ShareState): string | null {
  const r = state.result;
  if (!r) return null;
  return `${formatClaimScore(state.env, r.score, r.seeds.length)}, as the sharer says. Not checked on this device yet.`;
}

/** Rows for the Details list of an opened recipe. */
export function shareDetails(state: ShareState): DetailRow[] {
  const rows: DetailRow[] = [];
  const robotHash = state.robot ? hashRobotSpec(state.robot) : null;
  if (robotHash) rows.push({ term: "Robot fingerprint (hash)", value: robotHash, code: true });
  const p = state.policy;
  if (p) {
    rows.push({ term: "Brain file (policy) fingerprint", value: p.weights.sha256, code: true });
    rows.push({ term: "Brain file source", value: shownUrl(p.weights.url), href: shownUrl(p.weights.url), code: true });
    rows.push({ term: "Brain file license", value: p.license });
    rows.push({ term: "Brain file type", value: p.weights.format });
    if (robotHash) {
      rows.push({
        term: "Made for",
        value: robotHash === p.robot ? "this robot's body" : "a different body (it won't drive this one)",
      });
    }
    rows.push({
      term: "Can be checked exactly",
      value: p.deterministic ? "yes, the sharer says (runs the same on every device)" : "no, the sharer says (results can differ between devices)",
    });
    rows.push({
      term: "Inputs and outputs",
      value: `${p.io.observation.map((o) => `${o.source}×${o.size}`).join(", ")} → ${p.io.action.actuators.join(", ")} at ${p.io.controlHz} times a second`,
    });
  }
  const r = state.result;
  if (r) {
    rows.push({ term: "Claimed score", value: `${formatClaimScore(state.env, r.score, r.seeds.length)} (not checked on this device yet)` });
    rows.push({ term: "Exact claimed value", value: String(r.score), code: true });
    rows.push({ term: "Measured over", value: `${r.seeds.length} ${r.seeds.length === 1 ? "run" : "runs"} (seeds ${r.seeds.join(", ")})` });
    if (standardSeeds(state.env) !== null) {
      rows.push({
        term: "From the standard starts",
        value: isStandardClaim(state.env, r.seeds)
          ? "yes, the world's standard starting spots"
          : "no, so this score can't be checked on this device",
      });
    }
    rows.push({ term: "Run fingerprint (trace hash)", value: r.traceHash, code: true });
    rows.push({ term: "Engine", value: `MuJoCo ${versionLabel(r.engine.mujoco)}, runner ${versionLabel(r.engine.runner)}` });
    const note = engineNote(compareEngine(r.engine, undefined, !!state.policy));
    if (note) rows.push({ term: "Version", value: note });
  }
  for (const [i, ing] of (state.ingredients ?? []).entries()) {
    const n = (state.ingredients ?? []).length > 1 ? ` ${i + 1}` : "";
    rows.push({ term: `Ingredient${n} (part) fingerprint`, value: ing.sha256, code: true });
    rows.push({ term: `Ingredient${n} source`, value: shownUrl(ing.url), href: shownUrl(ing.url), code: true });
    rows.push({ term: `Ingredient${n} license`, value: ing.license });
  }
  return rows.map((row) => ({ ...row, group: "sharer" as const }));
}

/** What this device measured in a check, for the "Checked on this device" group. */
export interface DeviceCheck {
  outcome: VerifyOutcome;
  /** The run fingerprint this device measured (absent when it didn't run to the end). */
  traceHash?: string;
  /** The score this device measured, with the recipe's environment and number of runs. */
  score?: { env: string | undefined; value: number | null; runs: number };
}

/** Rows for "Checked on this device": only values this device computed. */
export function deviceDetails(check: DeviceCheck): DetailRow[] {
  const rows: DetailRow[] = [{ term: "Result", value: check.outcome.message }];
  if (check.score) {
    rows.push({
      term: "Measured here",
      value: check.score.value === null ? "no score (not every run finished a clean lap)" : formatClaimScore(check.score.env, check.score.value, check.score.runs),
    });
    if (check.score.value !== null) rows.push({ term: "Exact value measured here", value: String(check.score.value), code: true });
  }
  if (check.traceHash) rows.push({ term: "Run fingerprint measured here", value: check.traceHash, code: true });
  return rows.map((row) => ({ ...row, group: "device" as const }));
}
