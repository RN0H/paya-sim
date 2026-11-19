/**
 * A9: the builder's pure rules for the user's own ingredients on the robot
 * (src/ui/builderModel.ts), and the "share the ingredient first" message.
 */
import { describe, expect, it } from "vitest";
import {
  freeSpot,
  jointWords,
  mountNotes,
  withMount,
  withMountPoint,
  withMountSpot,
  withoutIngredient,
  withoutMount,
} from "../../src/ui/builderModel";
import { privateIngredientsMessage } from "../../src/ui/myIngredientsModel";
import { templateSpec } from "../../src/robot/templates";
import { validateSpec, type RobotSpec } from "../../src/robot/spec";

const A = "a".repeat(64);
const B = "b".repeat(64);
const C = "c".repeat(64);

function mounted(...ids: string[]): RobotSpec {
  let spec = templateSpec("hauler");
  for (const id of ids) {
    const r = withMount(spec, id, id.slice(0, 1));
    if (!r.ok) throw new Error(r.message);
    spec = r.spec;
  }
  return spec;
}

describe("putting parts on the robot", () => {
  it("fills top, then front, then back, and says where each went", () => {
    const first = withMount(templateSpec("hauler"), A, "Chunky wheel");
    expect(first.ok && first.said).toBe('"Chunky wheel" is on top of your robot.');
    const spec = mounted(A, B, C);
    expect(spec.ingredients!.map((m) => [m.id, m.spot, m.point])).toEqual([
      [A, "top", 0],
      [B, "front", 0],
      [C, "back", 0],
    ]);
    expect(validateSpec(spec).ok).toBe(true);
    expect(freeSpot(spec)).toBeNull();
    const full = withMount(spec, A, "Chunky wheel");
    expect(full.ok ? "" : full.message).toBe('Your robot has a part on top, at the front and at the back. Take one off before adding "Chunky wheel".');
  });

  it("doesn't change the spec it was given", () => {
    const spec = templateSpec("hauler");
    withMount(spec, A, "x");
    expect(spec.ingredients).toBeUndefined();
  });

  it("taking parts off frees their spot, and the list disappears when empty (so the robot's link is as before)", () => {
    const spec = mounted(A, B);
    const off = withoutMount(spec, 0);
    expect(off.ingredients!.map((m) => m.id)).toEqual([B]);
    expect(freeSpot(off)).toBe("top");
    expect(withoutMount(off, 0).ingredients).toBeUndefined();
    expect("ingredients" in withoutMount(off, 0)).toBe(false);
  });

  it("removing an ingredient takes every copy of it off", () => {
    const spec = mounted(A, B, A);
    expect(withoutIngredient(spec, A).ingredients!.map((m) => m.id)).toEqual([B]);
    expect(withoutIngredient(mounted(A), A).ingredients).toBeUndefined();
    expect(withoutIngredient(spec, C)).toEqual(spec);
  });

  it("moving a part to a taken spot swaps the two", () => {
    const spec = mounted(A, B, C);
    const moved = withMountSpot(spec, 0, "back");
    expect(moved.ingredients!.map((m) => m.spot)).toEqual(["back", "front", "top"]);
    expect(validateSpec(moved).ok).toBe(true);
    expect(withMountSpot(mounted(A), 0, "front").ingredients![0]!.spot).toBe("front");
    expect(withMountSpot(spec, 7, "front")).toEqual(spec);
  });

  it("picks another attachment point", () => {
    expect(withMountPoint(mounted(A), 0, 2).ingredients![0]!.point).toBe(2);
  });
});

describe("plain words", () => {
  it("warns when a part at the front sits by a sensor", () => {
    const front = withMountSpot(mounted(A), 0, "front");
    expect(mountNotes(front)).toEqual([]);
    expect(mountNotes({ ...front, sensors: ["distance"] })).toEqual(["The part at the front may block the distance sensor, which looks straight ahead."]);
    expect(mountNotes({ ...front, sensors: ["distance", "line"] })).toHaveLength(2);
    expect(mountNotes({ ...mounted(A), sensors: ["distance", "line"] })).toEqual([]);
  });

  it("says how a part moves", () => {
    expect(jointWords("none")).toBe("It's fixed in place.");
    expect(jointWords("hinge")).toMatch(/spins freely .* like a turntable/);
    expect(jointWords("slide")).toMatch(/slide a little/);
  });

  it("asks to share the ingredient first, naming the parts", () => {
    const one = privateIngredientsMessage(["“Chunky wheel”"]);
    expect(one).toMatch(/^Share the ingredient first\. Your robot uses “Chunky wheel” from My ingredients, which is only in this browser/);
    expect(one).toMatch(/take it off your robot in Build/);
    expect(privateIngredientsMessage(["“A”", "“B”"])).toMatch(/uses “A” and “B” from My ingredients, which are only/);
    const three = privateIngredientsMessage(["“A”", "“B”", "“C”"]);
    expect(three).toMatch(/uses “A”, “B” and “C”/);
    expect(three).toMatch(/take them off/);
  });
});
