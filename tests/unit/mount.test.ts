/**
 * A9: fitting the user's own ingredients to a robot (src/robot/mount.ts).
 * Every fixture ingredient that passes the gate can be fitted on every spot
 * it clears the ground on, settles upright, drives forward and stays
 * stable; spec validation and plain-language refusals; robots without
 * ingredients compile exactly as before.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { compile, ROBOT_BODY, tryCompile } from "../../src/robot/compile";
import { validateIngredient, type PreparedIngredient } from "../../src/robot/ingredient";
import { mountParts, mountPose, quatBetween, rotate } from "../../src/robot/mount";
import { MOUNT_SPOTS, SPEC_VERSION, validateSpec, type RobotSpec } from "../../src/robot/spec";
import { templateSpec } from "../../src/robot/templates";
import { envScene, findEnv } from "../../src/envs";
import { sha256Hex } from "../../src/share/hash";

let mj: Mujoco;
const ingredients = new Map<string, PreparedIngredient>();
let wheelId = "";
let bracketId = "";

beforeAll(async () => {
  mj = await loadEngine();
  for (const name of ["wheel-stl.json", "bracket-mjcf.json"]) {
    const bytes = new Uint8Array(readFileSync(new URL(`../fixtures/ingredients/${name}`, import.meta.url)));
    const checked = validateIngredient(mj, bytes);
    if (!checked.ok) throw new Error(checked.reasons.join(" "));
    const id = sha256Hex(bytes);
    ingredients.set(id, checked.value.prepared);
    if (name.startsWith("wheel")) wheelId = id;
    else bracketId = id;
  }
});

const lookup = (id: string) => ingredients.get(id);

const base = (): RobotSpec => ({
  version: SPEC_VERSION,
  name: "Test bot",
  chassis: "chassis_medium",
  wheels: "wheel_large",
  motor: "motor_fast",
  caster: "caster_ball",
  sensors: [],
});

function build(spec: RobotSpec): Sim {
  const mounted = mountParts(spec, lookup);
  if (!mounted.ok) throw new Error(mounted.reasons.join(" "));
  const built = envScene(findEnv("playground"), spec, mounted.value);
  if (!built.ok) throw new Error(built.errors.join(" "));
  return new Sim(mj, built.xml);
}

function driveForward(sim: Sim, seconds: number): { dx: number; upZ: number } {
  const id = sim.bodyId(ROBOT_BODY);
  const l = sim.actuatorId("left");
  const r = sim.actuatorId("right");
  const x0 = sim.data.xpos[3 * id]!;
  for (let i = 0; i < Math.round(seconds / sim.timestep); i++) {
    sim.data.ctrl[l] = 8;
    sim.data.ctrl[r] = 8;
    sim.step();
  }
  return { dx: sim.data.xpos[3 * id]! - x0, upZ: sim.data.xmat[9 * id + 8]! };
}

describe("spec: ingredients on a robot", () => {
  it("accepts up to one ingredient per spot and keeps robots without them unchanged", () => {
    const spec = { ...base(), ingredients: [{ id: "a".repeat(64), spot: "top", point: 0 }] };
    const ok = validateSpec(spec);
    expect(ok.ok).toBe(true);
    expect(ok.ok && ok.spec.ingredients).toEqual([{ id: "a".repeat(64), spot: "top", point: 0 }]);
    // An empty list is dropped, so the robot's hash and link stay the same as before A9.
    const empty = validateSpec({ ...base(), ingredients: [] });
    expect(empty.ok && "ingredients" in empty.spec).toBe(false);
  });

  it("refuses broken mounts in plain words", () => {
    const bad = (ingredients: unknown) => {
      const r = validateSpec({ ...base(), ingredients });
      return r.ok ? "" : r.errors.join(" ");
    };
    expect(bad([{ id: "nope", spot: "top", point: 0 }])).toMatch(/isn't described properly/);
    expect(bad([{ id: "a".repeat(64), spot: "under", point: 0 }])).toMatch(/can go on top, at the front, at the back/);
    expect(bad([{ id: "a".repeat(64), spot: "top", point: -1 }])).toMatch(/attachment point/);
    expect(bad([{ id: "a".repeat(64), spot: "top", point: 0, script: "x" }])).toMatch(/isn't described properly/);
    expect(bad([{ id: "a".repeat(64), spot: "top", point: 0 }, { id: "b".repeat(64), spot: "top", point: 0 }])).toMatch(/Only one ingredient fits on top/);
    expect(bad(new Array(4).fill({ id: "a".repeat(64), spot: "top", point: 0 }))).toMatch(/at most 3/);
    expect(bad("top")).toMatch(/at most 3/);
  });

  it("compile refuses a robot whose ingredients weren't fitted, instead of leaving them off", () => {
    const spec: RobotSpec = { ...base(), ingredients: [{ id: wheelId, spot: "top", point: 0 }] };
    expect(() => compile(spec)).toThrow(/isn't in this browser/);
    const r = tryCompile(spec);
    expect(r.ok).toBe(false);
  });

  it("robots without ingredients compile exactly as before (no compiler, asset or contact blocks)", () => {
    const xml = compile(templateSpec("hauler"));
    expect(xml).not.toMatch(/<compiler|<asset|<contact|ing0_/);
  });
});

describe("rotations", () => {
  it("turns one direction into another, including the opposite one", () => {
    const cases: Array<[[number, number, number], [number, number, number]]> = [
      [[0, 0, 1], [0, 0, -1]],
      [[0, 1, 0], [0, 0, -1]],
      [[1, 0, 0], [-1, 0, 0]],
      [[0, 0, -1], [0, 0, -1]],
      [[0.6, 0, 0.8], [-1, 0, 0]],
    ];
    for (const [a, b] of cases) {
      const r = rotate(quatBetween(a, b), a);
      for (let i = 0; i < 3; i++) expect(r[i]).toBeCloseTo(b[i]!, 9);
    }
  });

  it("puts the attachment point on the spot, its axis pointing into the chassis", () => {
    const spec: RobotSpec = { ...base(), ingredients: [{ id: bracketId, spot: "front", point: 1 }] };
    const prep = lookup(bracketId)!;
    const pose = mountPose(spec, spec.ingredients![0]!, prep)!;
    const pt = prep.pkg.card.attachments[1]!;
    const at = rotate(pose.quat, pt.pos).map((v, i) => v + pose.pos[i]!);
    expect(at[0]).toBeCloseTo(0.11, 9); // the medium chassis's front face
    expect(at[1]).toBeCloseTo(0, 9);
    expect(at[2]).toBeCloseTo(0, 9);
    const axis = rotate(pose.quat, pt.axis!);
    expect(axis[0]).toBeCloseTo(-1, 9);
  });
});

describe("fitted ingredients in the physics", () => {
  it("every fixture fits on top, settles upright, drives forward and stays stable", () => {
    for (const id of [wheelId, bracketId]) {
      for (const motor of ["motor_fast", "motor_strong"] as const) {
        const spec: RobotSpec = { ...base(), motor, ingredients: [{ id, spot: "top", point: 0 }] };
        const sim = build(spec);
        try {
          sim.advance(0.5);
          const { dx, upZ } = driveForward(sim, 2);
          expect(dx, `${id.slice(0, 6)} ${motor}`).toBeGreaterThan(0.3);
          expect(upZ).toBeGreaterThan(0.95);
          expect(sim.instabilityCount()).toBe(0);
          expect(sim.hasInvalidState()).toBe(false);
        } finally {
          sim.dispose();
        }
      }
    }
  });

  it("the part adds its mass and sits on the chassis (top of the bracket above the chassis)", () => {
    const plain = build(base());
    const spec: RobotSpec = { ...base(), ingredients: [{ id: bracketId, spot: "top", point: 0 }] };
    const sim = build(spec);
    try {
      const mass = (s: Sim) => Array.from(s.model.body_mass as ArrayLike<number>).reduce((a, b) => a + b, 0);
      expect(mass(sim) - mass(plain)).toBeCloseTo(prepMass(bracketId), 3);
      // The bracket's body origin (its "base" point) is on the chassis top: z = half height of the medium chassis.
      const part = sim.bodyId("ing0_part");
      const rover = sim.bodyId(ROBOT_BODY);
      expect(sim.data.xpos[3 * part + 2]! - sim.data.xpos[3 * rover + 2]!).toBeCloseTo(0.02, 6);
    } finally {
      sim.dispose();
      plain.dispose();
    }
  });

  it("three ingredients at once (top, front, back) drive and stay stable", () => {
    const spec: RobotSpec = {
      ...base(),
      ingredients: [
        { id: bracketId, spot: "top", point: 0 },
        { id: bracketId, spot: "front", point: 1 },
        { id: wheelId, spot: "back", point: 0 },
      ],
    };
    const sim = build(spec);
    try {
      sim.advance(0.5);
      const { dx, upZ } = driveForward(sim, 2);
      expect(dx).toBeGreaterThan(0.2);
      expect(upZ).toBeGreaterThan(0.95);
      expect(sim.instabilityCount()).toBe(0);
    } finally {
      sim.dispose();
    }
  });

  it("a hinge ingredient turns freely; a part with no joint stays put", () => {
    const spec: RobotSpec = { ...base(), ingredients: [{ id: wheelId, spot: "top", point: 0 }] };
    const sim = build(spec);
    try {
      expect(sim.model.njnt).toBe(1 + 2 + 1); // free joint, two wheels, the ingredient's hinge
    } finally {
      sim.dispose();
    }
    const fixed = build({ ...base(), ingredients: [{ id: bracketId, spot: "top", point: 0 }] });
    try {
      expect(fixed.model.njnt).toBe(3);
    } finally {
      fixed.dispose();
    }
  });

  it("refuses, in plain words, a part that's missing, has no such point, or would touch the ground", () => {
    const why = (spec: RobotSpec) => {
      const r = mountParts(spec, lookup);
      return r.ok ? "" : r.reasons.join(" ");
    };
    expect(why({ ...base(), ingredients: [{ id: "c".repeat(64), spot: "top", point: 0 }] })).toMatch(/isn't in My ingredients any more/);
    expect(why({ ...base(), ingredients: [{ id: bracketId, spot: "top", point: 5 }] })).toMatch(/doesn't have that attachment point/);
    // The 6 cm wheel stands 3 cm below the front face's centre: clear of the ground on 3.5 cm wheels. Twice as big, it isn't.
    const wheel = lookup(wheelId)!;
    const big: PreparedIngredient = { ...wheel, mesh: { ...wheel.mesh!, vertices: wheel.mesh!.vertices.map((v) => v * 2) } };
    const bigWhy = mountParts({ ...base(), wheels: "wheel_small", ingredients: [{ id: wheelId, spot: "front", point: 0 }] }, () => big);
    expect(bigWhy.ok ? "" : bigWhy.reasons.join(" ")).toMatch(/"Chunky wheel" would touch the ground at the front\. Try it on top/);
    expect(why({ ...base(), wheels: "wheel_small", ingredients: [{ id: wheelId, spot: "front", point: 0 }] })).toBe("");
    for (const spot of MOUNT_SPOTS) expect(why({ ...base(), ingredients: [{ id: wheelId, spot, point: 0 }] })).toBe("");
  });
});

function prepMass(id: string): number {
  // The gate's drop test measured it; recompute the same way through a robot-free scene.
  const prep = lookup(id)!;
  const sim = new Sim(mj, `<mujoco><compiler angle="radian" autolimits="true"/><worldbody><body name="p">${prepBody(prep)}</body></worldbody></mujoco>`);
  try {
    return sim.model.body_mass[1]!;
  } finally {
    sim.dispose();
  }
}

function prepBody(prep: PreparedIngredient): string {
  // MJCF-only fixture here (the bracket), so no mesh asset is needed.
  if (prep.mesh) throw new Error("mesh fixture");
  return prep.pkg.shape.kind === "mjcf" ? prep.pkg.shape.xml.replace(/<geom /g, '<geom density="2700" ') : "";
}
