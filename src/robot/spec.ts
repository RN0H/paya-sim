/**
 * RobotSpec: the plain-JSON description of a wheeled rover, and its
 * validation. This is what the builder edits, what share links store, and
 * what `compile()` turns into MJCF. Pure logic: no MuJoCo, no DOM.
 */
import {
  CASTERS,
  CHASSIS,
  findPart,
  MOTORS,
  SENSORS,
  WHEELS,
  type CasterId,
  type ChassisId,
  type MotorId,
  type SensorId,
  type WheelId,
} from "./parts";

export const SPEC_VERSION = 1;

export interface RobotSpec {
  /** Format version, for share links that outlive code changes. */
  version: typeof SPEC_VERSION;
  /** Shown to people; becomes the MJCF model name. */
  name: string;
  chassis: ChassisId;
  wheels: WheelId;
  motor: MotorId;
  caster: CasterId;
  /** Sensor parts to mount, each at most once. */
  sensors: SensorId[];
  /** Chassis colour as "#rrggbb". Optional. */
  color?: string;
  /**
   * The user's own ingredients (A9) fitted to the chassis, at most one per
   * spot. Optional: robots made only from library parts leave it out, so
   * their links and hashes are unchanged.
   */
  ingredients?: IngredientMount[];
}

/** Where on the chassis an ingredient can be fitted (the sides hold the wheels). */
export const MOUNT_SPOTS = ["top", "front", "back"] as const;
export type MountSpot = (typeof MOUNT_SPOTS)[number];

/** One of the user's own ingredients, fitted to the robot. */
export interface IngredientMount {
  /** The ingredient: SHA-256 (hex) of its package file. */
  id: string;
  spot: MountSpot;
  /** Which of the ingredient's attachment points touches the chassis (index into its card's list). */
  point: number;
}

/** Most attachment points a card can list (`MAX_ATTACHMENTS` in ingredient.ts). */
const MAX_POINT_INDEX = 15;

/**
 * A deep copy of a spec. Specs are plain JSON, so a JSON round trip is
 * enough, and unlike `structuredClone` it works on iOS Safari < 15.4.
 */
export function cloneSpec(spec: RobotSpec): RobotSpec {
  return JSON.parse(JSON.stringify(spec)) as RobotSpec;
}

export const MAX_NAME_LENGTH = 40;
/** Longest sensors list we look at (there are only a few sensor parts). */
const MAX_SENSORS = 16;
/** Characters XML can't hold (C0 controls, DEL) and unpaired UTF-16 surrogates. */
const BAD_NAME_CHARS = /[\u0000-\u001f\u007f]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** What's wrong with a robot's name, in one plain sentence, or null when it's fine (every kind of robot uses these rules). */
export function nameProblem(name: unknown): string | null {
  if (typeof name !== "string" || name.trim() === "") return "Give the robot a name.";
  if (name.length > MAX_NAME_LENGTH) return `The robot's name is too long (${name.length} characters); keep it to ${MAX_NAME_LENGTH}.`;
  if (BAD_NAME_CHARS.test(name)) return "The robot's name has a hidden or broken character in it (like a line break); use plain text.";
  return null;
}

export type ValidationResult = { ok: true; spec: RobotSpec } | { ok: false; errors: string[] };

/** Thrown by `compile()` for a spec that doesn't validate (before MuJoCo sees anything). */
export class SpecError extends Error {
  constructor(readonly errors: string[]) {
    super(`Invalid robot: ${errors.join(" ")}`);
    this.name = "SpecError";
  }
}

const choices = (parts: readonly { id: string; name: string }[]) =>
  parts.map((p) => `"${p.id}" (${p.name.toLowerCase()})`).join(", ");

/**
 * How a value from outside (a link, a file) is named back in a message: in
 * quotes only when it looks like one of our ids (at most 20 letters, digits,
 * `-` and `_`), and otherwise not at all. A link's own words never fill our
 * sentences, whatever their length (critic #70).
 */
export function quotedId(value: unknown): string | null {
  // An id that borrows the verdict's words ("verified", "checked", "this device") isn't repeated either.
  if (typeof value !== "string" || !/^[a-z0-9_-]{1,20}$/i.test(value) || /verif|check|device|paya/i.test(value)) return null;
  return `"${value}"`;
}

function checkPart(
  errors: string[],
  value: unknown,
  label: string,
  kind: "chassis" | "wheel" | "motor" | "caster",
  all: readonly { id: string; name: string }[],
): void {
  if (typeof value !== "string" || value === "") {
    errors.push(`Pick a ${label}. Choices: ${choices(all)}.`);
  } else if (!findPart(kind, value)) {
    const said = quotedId(value);
    errors.push(`There's no ${label} ${said ? `called ${said}` : "like that"}. Choices: ${choices(all)}.`);
  }
}

/**
 * Check that `input` is a usable RobotSpec. Accepts anything (e.g. parsed
 * JSON from a link) and never throws; errors are plain-language sentences.
 */
export function validateSpec(input: unknown): ValidationResult {
  try {
    return check(input);
  } catch {
    // Only exotic objects (throwing getters, proxies) get here; JSON never does.
    return { ok: false, errors: ["This robot description couldn't be read."] };
  }
}

const FIELDS = ["version", "name", "chassis", "wheels", "motor", "caster", "sensors", "color", "ingredients"] as const;

function check(input: unknown): ValidationResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: ["A robot must be described as an object with chassis, wheels, motor, caster and sensors."] };
  }
  // Read each field once, own properties only (nothing inherited).
  const s: Partial<Record<(typeof FIELDS)[number], unknown>> = {};
  for (const k of FIELDS) if (Object.prototype.hasOwnProperty.call(input, k)) s[k] = (input as Record<string, unknown>)[k];
  const errors: string[] = [];

  if (s.version !== SPEC_VERSION) {
    // Only a short whole number from the link is repeated back (critic #70).
    const said = typeof s.version === "number" && Number.isInteger(s.version) && Math.abs(s.version) < 1e6 ? `format version ${s.version}` : "another format";
    errors.push(`This robot was saved in ${said}, but only version ${SPEC_VERSION} is supported.`);
  }
  const badName = nameProblem(s.name);
  if (badName) errors.push(badName);
  checkPart(errors, s.chassis, "chassis", "chassis", CHASSIS);
  checkPart(errors, s.wheels, "wheel size", "wheel", WHEELS);
  checkPart(errors, s.motor, "motor", "motor", MOTORS);
  checkPart(errors, s.caster, "caster", "caster", CASTERS);

  if (!Array.isArray(s.sensors)) {
    errors.push("The sensors list is missing (use an empty list for no sensors).");
  } else if (s.sensors.length > MAX_SENSORS) {
    errors.push(`The sensors list has ${s.sensors.length} entries; a robot can have at most one of each sensor.`);
  } else {
    const seen = new Set<string>();
    const unknown = (s.sensors as unknown[]).filter((id) => typeof id !== "string" || !findPart("sensor", id));
    if (unknown.length) {
      // One sentence however many there are, naming at most the first (critic #70: a list of ids is still the sharer's words).
      const said = unknown.length === 1 ? quotedId(unknown[0]) : null;
      errors.push(unknown.length === 1 ? `There's no sensor ${said ? `called ${said}` : "like that"}. Choices: ${choices(SENSORS)}.` : `The robot lists ${unknown.length} sensors that don't exist. Choices: ${choices(SENSORS)}.`);
    }
    for (const id of s.sensors as unknown[]) {
      if (typeof id === "string" && findPart("sensor", id) && seen.has(id)) {
        errors.push(`The ${findPart("sensor", id)!.name.toLowerCase()} is listed twice; a robot can have one of each sensor.`);
      }
      if (typeof id === "string") seen.add(id);
    }
  }

  if (s.color !== undefined && (typeof s.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(s.color))) {
    const said = typeof s.color === "string" && /^#?[0-9a-f]{1,8}$/i.test(s.color) ? ` "${s.color}"` : "";
    errors.push(`The colour${said} isn't valid; use a hex colour like "#3366cc".`);
  }

  const mounts = checkMounts(s.ingredients, errors);

  // Physical fit: the chassis must clear the ground on these wheels. All
  // bundled parts fit; this guards future parts and hand-written specs.
  if (errors.length === 0) {
    const chassis = findPart("chassis", s.chassis as string)!;
    const wheel = findPart("wheel", s.wheels as string)!;
    if (wheel.radius - chassis.halfSize[2] < 0.005) {
      errors.push(`The ${wheel.name.toLowerCase()} are too small for the ${chassis.name.toLowerCase()}: it would scrape the ground.`);
    }
  }

  // The same sentence once (sixteen unknown sensors read as one problem).
  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  const spec: RobotSpec = {
    version: SPEC_VERSION,
    name: s.name as string,
    chassis: s.chassis as ChassisId,
    wheels: s.wheels as WheelId,
    motor: s.motor as MotorId,
    caster: s.caster as CasterId,
    sensors: [...(s.sensors as SensorId[])],
  };
  if (s.color !== undefined) spec.color = s.color as string;
  if (mounts.length) spec.ingredients = mounts;
  return { ok: true, spec };
}

const SPOT_WORDS: Record<MountSpot, string> = { top: "on top", front: "at the front", back: "at the back" };

/** Plain words for a spot: "on top", "at the front", "at the back". */
export const spotWords = (spot: MountSpot): string => SPOT_WORDS[spot];

function checkMounts(input: unknown, errors: string[]): IngredientMount[] {
  if (input === undefined) return [];
  if (!Array.isArray(input)) {
    errors.push("The robot's list of its own ingredients isn't described properly.");
    return [];
  }
  if (input.length > MOUNT_SPOTS.length) {
    errors.push(`A robot can carry at most ${MOUNT_SPOTS.length} of your own ingredients: one on top, one at the front and one at the back.`);
    return [];
  }
  const out: IngredientMount[] = [];
  const used = new Set<string>();
  for (const x of input as unknown[]) {
    const o = typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
    const get = (k: string): unknown => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
    const id = get("id");
    const spot = get("spot");
    const point = get("point");
    const extra = o ? Object.keys(o).filter((k) => !["id", "spot", "point"].includes(k)) : [];
    if (!o || typeof id !== "string" || !/^[0-9a-f]{64}$/.test(id) || extra.length) {
      errors.push("One of the robot's own ingredients isn't described properly.");
    } else if (typeof spot !== "string" || !(MOUNT_SPOTS as readonly string[]).includes(spot)) {
      errors.push(`An ingredient can go ${MOUNT_SPOTS.map((p) => SPOT_WORDS[p]).join(", ")}.`);
    } else if (!Number.isInteger(point) || (point as number) < 0 || (point as number) > MAX_POINT_INDEX) {
      errors.push("One of the robot's own ingredients names an attachment point that doesn't exist.");
    } else if (used.has(spot)) {
      errors.push(`Only one ingredient fits ${SPOT_WORDS[spot as MountSpot]}. Move one of them to another spot.`);
    } else {
      used.add(spot);
      out.push({ id, spot: spot as MountSpot, point: point as number });
    }
  }
  return out;
}
