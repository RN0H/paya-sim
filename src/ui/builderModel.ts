/**
 * The builder's pure logic: what the panel offers, how each choice edits the
 * RobotSpec, and which errors belong to which field. No DOM, no MuJoCo, so it
 * is unit-tested in Node (tests/unit/builder.test.ts).
 */
import { tryCompile } from "../robot/compile";
import { CHASSIS, MOTORS, SENSORS, WHEELS, type SensorId } from "../robot/parts";
import { cloneSpec, MOUNT_SPOTS, spotWords, validateSpec, type MountSpot, type RobotSpec } from "../robot/spec";

/** Spec fields the builder lets you pick a part for. */
export type PartField = "chassis" | "wheels" | "motor";

export interface PartOption {
  id: string;
  /** Short label, e.g. "Small chassis". */
  label: string;
  /** One plain-language line about what the choice means. */
  detail: string;
}

const cm = (m: number) => `${Math.round(m * 100)} cm`;
const kg = (k: number) => (k < 1 ? `${Math.round(k * 1000)} g` : `${k.toFixed(1)} kg`);

/** The choices for one part slot, in display order. */
export function partOptions(field: PartField): PartOption[] {
  switch (field) {
    case "chassis":
      return CHASSIS.map((c) => ({
        id: c.id,
        label: c.name,
        detail: `${cm(2 * c.halfSize[0])} × ${cm(2 * c.halfSize[1])}, ${kg(c.mass)}`,
      }));
    case "wheels":
      return WHEELS.map((w) => ({ id: w.id, label: w.name, detail: `${cm(2 * w.radius)} across` }));
    case "motor":
      return MOTORS.map((m) => ({
        id: m.id,
        label: m.name,
        // Ground speed depends on the wheels; describe the trade-off instead.
        detail: m.maxSpeed >= 15 ? "Quick, but weak when pushing" : "Slower, but pushes hard",
      }));
  }
}

export interface SensorOption {
  id: SensorId;
  label: string;
  detail: string;
}

export function sensorOptions(): SensorOption[] {
  return SENSORS.map((s) => ({ id: s.id, label: s.name, detail: s.reads }));
}

/** A copy of `spec` with one part swapped. */
export function withPart(spec: RobotSpec, field: PartField, id: string): RobotSpec {
  return { ...cloneSpec(spec), [field]: id } as RobotSpec;
}

/** A copy of `spec` with a sensor added or removed. Sensors stay in library order. */
export function withSensor(spec: RobotSpec, id: SensorId, on: boolean): RobotSpec {
  const want = new Set(spec.sensors);
  if (on) want.add(id);
  else want.delete(id);
  const next = cloneSpec(spec);
  next.sensors = SENSORS.map((s) => s.id).filter((s) => want.has(s));
  return next;
}

export function withName(spec: RobotSpec, name: string): RobotSpec {
  return { ...cloneSpec(spec), name };
}

export function withColor(spec: RobotSpec, color: string): RobotSpec {
  return { ...cloneSpec(spec), color };
}

/** Errors for the builder: those caused by the name, and everything else. */
export interface BuilderErrors {
  name: string[];
  other: string[];
}

/** A name that always validates, used to tell name errors from the rest. */
const PLACEHOLDER_NAME = "Robot";

export function builderErrors(spec: RobotSpec): BuilderErrors {
  const all = validateSpec(spec);
  if (all.ok) return { name: [], other: [] };
  const rest = validateSpec({ ...spec, name: PLACEHOLDER_NAME });
  const other = rest.ok ? [] : rest.errors;
  return { name: all.errors.filter((e) => !other.includes(e)), other };
}

/**
 * Compile the builder's spec into the "My robot" scene: the robot alone on
 * a floor, at the origin facing +x (the camera can stay where it was). Never
 * throws; invalid specs return plain-language errors.
 */
export function buildScene(spec: RobotSpec): ReturnType<typeof tryCompile> {
  return tryCompile(spec, { pose: { x: 0, y: 0, yaw: 0 }, floor: true });
}

// ---- The user's own ingredients on the robot (A9) ----------------------------------

/** The spot labels in the builder ("On top", "Front", "Back"). */
export const SPOT_CHOICES: ReadonlyArray<{ value: MountSpot; label: string }> = [
  { value: "top", label: "On top" },
  { value: "front", label: "At the front" },
  { value: "back", label: "At the back" },
];

/** The first spot with nothing on it, or null when every spot is taken. */
export function freeSpot(spec: RobotSpec): MountSpot | null {
  const used = new Set((spec.ingredients ?? []).map((m) => m.spot));
  return MOUNT_SPOTS.find((s) => !used.has(s)) ?? null;
}

/** A copy of `spec` with ingredient `id` fitted on the first free spot, or the reason it can't be. */
export function withMount(spec: RobotSpec, id: string, name: string): { ok: true; spec: RobotSpec; said: string } | { ok: false; message: string } {
  const spot = freeSpot(spec);
  if (!spot) return { ok: false, message: `Your robot has a part on top, at the front and at the back. Take one off before adding "${name}".` };
  const next = cloneSpec(spec);
  next.ingredients = [...(spec.ingredients ?? []), { id, spot, point: 0 }];
  return { ok: true, spec: next, said: `"${name}" is ${spotWords(spot)} of your robot.` };
}

/** A copy of `spec` without its `index`th ingredient. */
export function withoutMount(spec: RobotSpec, index: number): RobotSpec {
  const next = cloneSpec(spec);
  const left = (spec.ingredients ?? []).filter((_, i) => i !== index);
  if (left.length) next.ingredients = left;
  else delete next.ingredients;
  return next;
}

/** A copy of `spec` without any mount of ingredient `id` (e.g. after it was removed from My ingredients). */
export function withoutIngredient(spec: RobotSpec, id: string): RobotSpec {
  const next = cloneSpec(spec);
  const left = (spec.ingredients ?? []).filter((m) => m.id !== id);
  if (left.length) next.ingredients = left;
  else delete next.ingredients;
  return next;
}

/** Move the `index`th ingredient to `spot`; whatever was there swaps to the spot it left. */
export function withMountSpot(spec: RobotSpec, index: number, spot: MountSpot): RobotSpec {
  const next = cloneSpec(spec);
  const list = next.ingredients ?? [];
  const moving = list[index];
  if (!moving || moving.spot === spot) return next;
  const other = list.find((m) => m.spot === spot);
  if (other) other.spot = moving.spot;
  moving.spot = spot;
  return next;
}

/** Use attachment point `point` of the `index`th ingredient. */
export function withMountPoint(spec: RobotSpec, index: number, point: number): RobotSpec {
  const next = cloneSpec(spec);
  const m = next.ingredients?.[index];
  if (m) m.point = point;
  return next;
}

/** Plain notes about how the fitted ingredients interact with the robot's sensors. */
export function mountNotes(spec: RobotSpec): string[] {
  const front = (spec.ingredients ?? []).some((m) => m.spot === "front");
  const notes: string[] = [];
  if (front && spec.sensors.includes("distance")) notes.push("The part at the front may block the distance sensor, which looks straight ahead.");
  if (front && spec.sensors.includes("line")) notes.push("If the part at the front reaches under the robot, it can block the line sensor.");
  return notes;
}

/** One plain line about how an ingredient moves on the robot, from its card's joint. */
export function jointWords(joint: "none" | "hinge" | "slide"): string {
  switch (joint) {
    case "hinge":
      return "It spins freely where it's attached, like a turntable on that spot.";
    case "slide":
      return "It can slide a little in and out at the point where it's attached.";
    default:
      return "It's fixed in place.";
  }
}
