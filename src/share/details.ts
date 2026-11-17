/**
 * The "Details" behind a shared recipe: fingerprints (hashes), the policy's
 * file, license and source, and the claimed result with the engine that
 * made it. Plain words first, the technical term beside it. Pure: the UI
 * (`RemixBar`) only renders these rows.
 */
import { compareEngine, engineNote } from "./version";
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
        value: robotHash === p.robot ? "this robot's body" : "a different body (it may not work on this robot)",
      });
    }
    rows.push({ term: "Can be checked exactly", value: p.deterministic ? "yes (runs the same on every device)" : "no (results can differ between devices)" });
    rows.push({
      term: "Inputs and outputs",
      value: `${p.io.observation.map((o) => `${o.source}×${o.size}`).join(", ")} → ${p.io.action.actuators.join(", ")} at ${p.io.controlHz} times a second`,
    });
  }
  const r = state.result;
  if (r) {
    rows.push({ term: "Claimed score", value: `${r.score} (not checked on this device yet)` });
    rows.push({ term: "Measured over", value: `${r.seeds.length} ${r.seeds.length === 1 ? "run" : "runs"} (seeds ${r.seeds.join(", ")})` });
    rows.push({ term: "Run fingerprint (trace hash)", value: r.traceHash, code: true });
    rows.push({ term: "Engine", value: `MuJoCo ${r.engine.mujoco}, runner ${r.engine.runner}` });
    const note = engineNote(compareEngine(r.engine, undefined, !!state.policy));
    if (note) rows.push({ term: "Version", value: note });
  }
  for (const [i, ing] of (state.ingredients ?? []).entries()) {
    const n = (state.ingredients ?? []).length > 1 ? ` ${i + 1}` : "";
    rows.push({ term: `Ingredient${n} (part) fingerprint`, value: ing.sha256, code: true });
    rows.push({ term: `Ingredient${n} source`, value: shownUrl(ing.url), href: shownUrl(ing.url), code: true });
    rows.push({ term: `Ingredient${n} license`, value: ing.license });
  }
  return rows;
}
