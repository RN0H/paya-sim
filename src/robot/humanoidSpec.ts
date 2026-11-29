/**
 * A7: the plain-JSON description of a humanoid robot in a recipe, and its
 * validation. A humanoid isn't built from parts: it's one of the bundled
 * bodies (`HUMANOIDS`, the G1 for alpha), with a name. What share links
 * store, what a walking brain's body fingerprint is taken from
 * (`hashHumanoidSpec`), and what `humanoidScene()` turns into MJCF.
 *
 * Pure logic: no MuJoCo, no DOM.
 */
import type { Environment } from "../envs/types";
import { compileHumanoid, HUMANOIDS, type HumanoidId } from "./humanoid";
import { nameProblem, type RobotSpec } from "./spec";

export const HUMANOID_SPEC_VERSION = 1;

export interface HumanoidSpec {
  /** Says this is a humanoid, not a rover (`RobotSpec` has no `kind`). */
  kind: "humanoid";
  /** Format version, for share links that outlive code changes. */
  version: typeof HUMANOID_SPEC_VERSION;
  /** Which bundled humanoid body. */
  body: HumanoidId;
  /** Shown to people; becomes the MJCF model name. */
  name: string;
}

/** Any robot a recipe can carry. */
export type AnyRobotSpec = RobotSpec | HumanoidSpec;

/** True for a humanoid; false for a rover built from parts. */
export function isHumanoidSpec(spec: AnyRobotSpec): spec is HumanoidSpec {
  return (spec as Partial<HumanoidSpec>).kind === "humanoid";
}

/** Environments a humanoid can go in, for now: the walkway (made for walking robots). */
export const HUMANOID_ENVS: readonly string[] = ["walk"];

/** The humanoid a recipe starts from: the G1, as it is in the showcase. */
export function defaultHumanoid(name = "G1 humanoid"): HumanoidSpec {
  return { kind: "humanoid", version: HUMANOID_SPEC_VERSION, body: "g1", name };
}

const FIELDS = ["kind", "version", "body", "name"] as const;

const BODY_NAMES: Record<HumanoidId, string> = { g1: "G1" };

export type HumanoidValidation = { ok: true; spec: HumanoidSpec } | { ok: false; errors: string[] };

/**
 * Check that `input` is a usable humanoid. Accepts anything (e.g. parsed
 * JSON from a link) and never throws; errors are plain-language sentences.
 * Unknown fields are left out of the result, like a rover's.
 */
export function validateHumanoidSpec(input: unknown): HumanoidValidation {
  try {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return { ok: false, errors: ["A humanoid must be described as an object with a body and a name."] };
    }
    const s: Partial<Record<(typeof FIELDS)[number], unknown>> = {};
    for (const k of FIELDS) if (Object.prototype.hasOwnProperty.call(input, k)) s[k] = (input as Record<string, unknown>)[k];
    const errors: string[] = [];
    if (s.kind !== "humanoid") errors.push("This robot description isn't a humanoid.");
    if (s.version !== HUMANOID_SPEC_VERSION) {
      // Only a short number from the link is repeated back (critic #70: a link's text never fills our messages).
      const said = typeof s.version === "number" && Number.isInteger(s.version) && Math.abs(s.version) < 1e6 ? ` ${s.version}` : " another format";
      errors.push(`This humanoid was saved in${said === " another format" ? said : ` format version${said}`}, but only version ${HUMANOID_SPEC_VERSION} is supported.`);
    }
    if (typeof s.body !== "string" || !(HUMANOIDS as readonly string[]).includes(s.body)) {
      const choices = HUMANOIDS.map((h) => `"${h}" (${BODY_NAMES[h]})`).join(", ");
      // A short, plain body id is named back; anything else isn't quoted (critic #70).
      const said = typeof s.body === "string" && /^[a-z0-9_-]{1,20}$/i.test(s.body) ? ` called "${s.body}"` : " like that";
      errors.push(`There's no humanoid body${said}. Choices: ${choices}.`);
    }
    const badName = nameProblem(s.name);
    if (badName) errors.push(badName);
    if (errors.length) return { ok: false, errors };
    return { ok: true, spec: { kind: "humanoid", version: HUMANOID_SPEC_VERSION, body: s.body as HumanoidId, name: s.name as string } };
  } catch {
    // Only exotic objects (throwing getters, proxies) get here; JSON never does.
    return { ok: false, errors: ["This robot description couldn't be read."] };
  }
}

export type HumanoidScene = { ok: true; xml: string } | { ok: false; errors: string[] };

/** The humanoid standing at `env`'s start, in `env`'s world. Refuses environments it can't go in yet, in plain words. */
export function humanoidScene(env: Environment, spec: HumanoidSpec): HumanoidScene {
  const checked = validateHumanoidSpec(spec);
  if (!checked.ok) return checked;
  if (!HUMANOID_ENVS.includes(env.id)) {
    return { ok: false, errors: [`A humanoid can only go on the walkway for now, not in "${env.name}".`] };
  }
  return { ok: true, xml: compileHumanoid(checked.spec.body, { pose: env.start, world: env.world, modelName: checked.spec.name }) };
}
