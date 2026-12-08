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
import { claimProblem, claimScorePhrase, formatClaimScore, isStandardClaim, standardSeeds, unfinishedWords } from "../policy/score";
import { compareEngine, engineNote, type VerifyOutcome } from "./version";
import { HUMANOID_CREDITS } from "../robot/humanoid";
import { hashBody } from "./hash";
import { licenseLabel } from "./outsideText";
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

/** Paya Sim's physics generation in words ("parts and worlds version 2"); other labels as `versionLabel` shows them. */
const worldLabel = (s: string) => {
  const m = /^paya-world\/(\d{1,6})$/.exec(s);
  return m ? `parts and worlds version ${Number(m[1])}` : `parts and worlds ${versionLabel(s)}`;
};

/** A license shown in other words points to where the real one is (the source row just above). */
const withSource = (shown: string, license: string, what: string) => (shown === license.trim() ? shown : `${shown} (see the ${what}'s source)`);

/** The claim in one plain line for the remix bar, or null when the recipe has none. */
export function claimSummary(state: ShareState): string | null {
  const r = state.result;
  if (!r) return null;
  return `${formatClaimScore(state.env, r.score, r.seeds.length)}, as the sharer says. Not checked on this device yet.`;
}

/** The bar's line for a claim not measured from the world's standard starts (critic #95). */
export const NOT_STANDARD_HEADLINE = "This recipe claims a score, but it wasn't measured from the world's standard starting spots, so it can't be checked.";

/** The bar's line for a claim in a world with no claim score (#104). */
export const NO_SCORE_HEADLINE = "This recipe claims a score, but this world has no score that can be checked yet.";

/** The bar's line for a claimed score no run could produce, such as a lap time below zero (#104). */
export const IMPOSSIBLE_SCORE_HEADLINE = "This recipe claims a score that isn't possible in this world, so it can't be checked.";

/**
 * The remix bar's line for a recipe's claim before any check, and whether
 * "Check it on this device" is worth offering, decided from the link alone
 * (#95, #104). A claim that can't be checked isn't headlined as a number,
 * and isn't offered a check that would download a brain only to say
 * "couldn't verify". `env` is the world the recipe opens in (its own, or
 * the default world when it names none). The one exception is a claim from
 * other starts that also names another version of Paya Sim: its check
 * gives A6's version message without downloading anything, so it stays.
 */
export function claimHeadline(state: ShareState, env: string): { line: string | null; checkable: boolean } {
  const r = state.result;
  if (!r) return { line: null, checkable: false };
  switch (claimProblem(env, r)) {
    case "no-score":
      return { line: NO_SCORE_HEADLINE, checkable: false };
    case "impossible-score":
      return { line: IMPOSSIBLE_SCORE_HEADLINE, checkable: false };
    case "not-standard":
      if (compareEngine(r.engine) === "same") return { line: NOT_STANDARD_HEADLINE, checkable: false };
      // Another version: its check gives the version message, but an impossible number is still never headlined.
      if (!Number.isFinite(r.score) || !(r.score > 0)) return { line: IMPOSSIBLE_SCORE_HEADLINE, checkable: false };
      return { line: claimSummary(state), checkable: true };
    default:
      return { line: claimSummary(state), checkable: true };
  }
}

/**
 * The remix bar's line once a check has finished (#64). A verified check
 * keeps the number on screen: it is the fact that was verified, and the
 * score this device measured equals it exactly (`verifyOutcome()` only
 * verifies an exact match). Every other outcome is its plain message.
 */
export function verdictLine(state: ShareState, outcome: VerifyOutcome): string {
  const r = state.result;
  if (outcome.kind !== "verified" || !r) return outcome.message;
  return `Verified on this device: ${claimScorePhrase(state.env, r.score, r.seeds.length)}, exactly as claimed.`;
}

/**
 * What the page's hint says about a shared brain while it drives (#64), so
 * it agrees with the bar: "(not checked on this device yet)" until a check
 * finishes, then what the check found.
 */
export function sharedBrainCheckWords(verdict: VerifyOutcome["kind"] | null): string {
  switch (verdict) {
    case "verified":
      return " · verified on this device";
    case "couldnt-verify":
      return " (couldn't verify it on this device)";
    default:
      return " (not checked on this device yet)";
  }
}

/**
 * The hint while a recipe's humanoid stands still, waiting for a brain
 * (#147). It can't stand up on its own, so nothing moves until a brain
 * drives it, and the words say what to do, or that there's nothing to do
 * yet, rather than letting it fall and blaming the person.
 */
export function humanoidWaitingHint(hasBrain: boolean, touch: boolean): string {
  if (!hasBrain) return "This humanoid needs a brain (a trained program) to walk, and this recipe has none for it yet";
  return `${touch ? "Tap" : "Press"} “Watch it drive itself” to see its brain walk it`;
}

/**
 * The toast when a shared brain starts driving (#64): it says the run is the
 * shared one, and what a finished check found (or that there's been none).
 */
export function sharedRunToast(steerable: boolean, verdict: VerifyOutcome["kind"] | null): string {
  const checked =
    verdict === "verified"
      ? "It was verified on this device."
      : verdict === "couldnt-verify"
        ? "It couldn't be verified on this device."
        : null;
  if (steerable) {
    return `Its brain is driving. Steer it with the arrows; left alone, this is the shared run. ${checked ?? "It hasn't been checked on this device yet."}`;
  }
  return checked ? `Its brain is driving. This is the shared run. ${checked}` : "Its brain is driving. This is the shared run; it hasn't been checked on this device yet.";
}

/**
 * Rows for the Details list of an opened recipe. `checked`: a check has
 * finished on this device, so the claimed score points to its result in
 * "Checked on this device" instead of saying it hasn't been checked (#64).
 */
export function shareDetails(state: ShareState, checked = false): DetailRow[] {
  const rows: DetailRow[] = [];
  const body = state.robot ?? state.humanoid;
  const robotHash = body ? hashBody(body) : null;
  // The body's own source and licenses come from this site (the link only names which body).
  if (state.humanoid) rows.push({ term: "Body (where it comes from)", value: HUMANOID_CREDITS[state.humanoid.body] });
  if (robotHash) rows.push({ term: "Robot fingerprint (hash)", value: robotHash, code: true });
  const p = state.policy;
  if (p) {
    rows.push({ term: "Brain file (policy) fingerprint", value: p.weights.sha256, code: true });
    rows.push({ term: "Brain file source", value: shownUrl(p.weights.url), href: shownUrl(p.weights.url), code: true });
    rows.push({ term: "Brain file license", value: withSource(licenseLabel(p.license), p.license, "brain file") });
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
    // A claim no check can ever match (#104), or one from other starts made with this version (#95),
    // isn't "not checked yet": it can't be checked. (`state.env` unset means the default world, which
    // has no score, as `claimProblem` treats it; if the default world ever gains a score, pass it here.)
    const problem = claimProblem(state.env, r);
    const never = problem === "no-score" || problem === "impossible-score" || (problem === "not-standard" && compareEngine(r.engine) === "same");
    const status = checked ? "; what this device found is under “Checked on this device”" : never ? " (can't be checked on this device)" : " (not checked on this device yet)";
    rows.push({ term: "Claimed score", value: `${formatClaimScore(state.env, r.score, r.seeds.length)}${status}` });
    rows.push({ term: "Exact claimed value", value: String(r.score), code: true });
    rows.push({ term: "Measured over", value: `${r.seeds.length} ${r.seeds.length === 1 ? "run" : "runs"} (seeds ${r.seeds.join(", ")})` });
    if (standardSeeds(state.env) !== null) {
      rows.push({
        term: "From the standard starts",
        value: isStandardClaim(state.env, r.seeds)
          ? "yes"
          : "no, so this score can't be checked on this device",
      });
    }
    if (problem === "no-score") rows.push({ term: "Can this score be checked", value: "no, this world has no score that can be checked yet" });
    if (problem === "impossible-score") rows.push({ term: "Can this score be checked", value: "no, this score isn't possible in this world" });
    rows.push({ term: "Run fingerprint (trace hash)", value: r.traceHash, code: true });
    const world = r.engine.world === undefined ? "" : `, ${worldLabel(r.engine.world)}`;
    rows.push({ term: "Engine", value: `MuJoCo ${versionLabel(r.engine.mujoco)}, runner ${versionLabel(r.engine.runner)}${world}` });
    const note = engineNote(compareEngine(r.engine, undefined, !!state.policy));
    if (note) rows.push({ term: "Version", value: note });
  }
  for (const [i, ing] of (state.ingredients ?? []).entries()) {
    const n = (state.ingredients ?? []).length > 1 ? ` ${i + 1}` : "";
    rows.push({ term: `Ingredient${n} (part) fingerprint`, value: ing.sha256, code: true });
    rows.push({ term: `Ingredient${n} source`, value: shownUrl(ing.url), href: shownUrl(ing.url), code: true });
    rows.push({ term: `Ingredient${n} license`, value: withSource(licenseLabel(ing.license), ing.license, "ingredient") });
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
      value: check.score.value === null ? `no score (${unfinishedWords(check.score.env)})` : formatClaimScore(check.score.env, check.score.value, check.score.runs),
    });
    if (check.score.value !== null) rows.push({ term: "Exact value measured here", value: String(check.score.value), code: true });
  }
  if (check.traceHash) rows.push({ term: "Run fingerprint measured here", value: check.traceHash, code: true });
  return rows.map((row) => ({ ...row, group: "device" as const }));
}
