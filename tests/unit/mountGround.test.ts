/**
 * Issue #54: putting an MJCF part on the robot where it reaches into the
 * ground used to spawn the robot inside the floor, so it got kicked (a
 * 30 cm ruler shoved the rover 23 cm; a heavy bar launched it ~15 m).
 *
 * - `fragmentLowestZ` (src/robot/mount.ts) finds an MJCF part's lowest
 *   point exactly as MuJoCo places its geoms (checked against MuJoCo's own
 *   plane distances).
 * - A part that would reach into the ground is refused in plain words,
 *   including a mesh part whose fitted collision box reaches lower than
 *   the mesh itself (`fittedGroundProblems`, src/robot/mountCheck.ts).
 * - Settle check: for every fixture part on every spot and attachment
 *   point, either it's refused, or the robot left alone for 0.5 s moves
 *   less than 2 cm and never goes unstable.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { ROBOT_BODY } from "../../src/robot/compile";
import { parseMjcfFragment, validateIngredient, type IngredientPackage, type PreparedIngredient } from "../../src/robot/ingredient";
import { fragmentLowestZ, mountParts, quatBetween } from "../../src/robot/mount";
import { fittedGroundProblems } from "../../src/robot/mountCheck";
import { MOUNT_SPOTS, SPEC_VERSION, type MountSpot, type RobotSpec } from "../../src/robot/spec";
import { envScene, findEnv } from "../../src/envs";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];

/** MuJoCo's own answer: the signed distance from the floor (z = 0) to the part's lowest point, with the part's body at `pos`/`quat`. */
function mujocoLowest(fragment: string, pos: Vec3, quat: Quat): number {
  const sim = new Sim(
    mj,
    `<mujoco><compiler angle="radian" autolimits="true"/><worldbody>
  <geom name="floor" type="plane" size="10 10 0.1" margin="3"/>
  <body pos="${pos.join(" ")}" quat="${quat.join(" ")}"><freejoint/>${fragment}</body>
</worldbody></mujoco>`,
  );
  try {
    mj.mj_forward(sim.model, sim.data);
    const d = sim.data as unknown as { ncon: number; contact: { get(i: number): { geom1: number; geom2: number; dist: number; delete?: () => void } } };
    let low = Infinity;
    for (let i = 0; i < d.ncon; i++) {
      const c = d.contact.get(i);
      if (c.geom1 === 0 || c.geom2 === 0) low = Math.min(low, c.dist);
      c.delete?.();
    }
    return low;
  } finally {
    sim.dispose();
  }
}

const unitQuat = (q: number[]): Quat => {
  const n = Math.hypot(...q);
  return q.map((v) => v / n) as Quat;
};

describe("an MJCF part's lowest point", () => {
  const fragments = [
    `<geom type="box" size="0.15 0.015 0.003"/>`,
    `<geom type="box" size="0.05 0.02 0.01" pos="0.02 -0.01 0.03" euler="0.3 -0.7 1.1"/>`,
    `<geom type="sphere" size="0.02" pos="0.1 0 -0.05"/>`,
    `<geom size="0.03"/>`,
    `<geom type="capsule" size="0.01 0.05" axisangle="1 1 0 0.8"/>`,
    `<geom type="cylinder" size="0.03 0.04" quat="0.9 0.3 -0.2 0.1"/>`,
    `<geom type="cylinder" size="0.03 0.002" euler="1.2 0.4 0"/>`,
    `<geom type="ellipsoid" size="0.05 0.02 0.01" euler="0.5 0.2 -0.4"/>`,
    `<geom type="capsule" size="0.01" fromto="0 0 0 0.1 0.05 -0.08"/>`,
    `<geom type="cylinder" size="0.015" fromto="0.02 0 0.01 -0.03 0.04 -0.06"/>`,
    `<geom type="box" size="0.02 0.01" fromto="0 0 0 0.05 0.03 -0.07"/>`,
    `<geom type="box" size="0.02 0.01" fromto="0 0 0 0 0 -0.07"/>`,
    `<geom type="ellipsoid" size="0.02 0.01" fromto="0 0.01 0 0.04 -0.02 -0.05"/>`,
    `<geom type="box" size="0.01 0.01 0.01"/><body pos="0.05 0 0" euler="0 0.9 0"><geom type="capsule" size="0.005 0.06" pos="0 0 -0.02"/><body pos="0 0 -0.1" quat="0.7 0.7 0 0"><joint type="hinge" axis="0 1 0"/><geom type="box" size="0.03 0.01 0.02" euler="0.2 0 0.6"/></body></body>`,
    `<site type="sphere" size="0.5"/><geom type="sphere" size="0.01"/>`,
  ];
  const poses: { pos: Vec3; quat: Quat }[] = [
    { pos: [0, 0, 0.5], quat: [1, 0, 0, 0] },
    { pos: [0.1, -0.2, 0.6], quat: quatBetween([0, 0, -1], [-1, 0, 0]) },
    { pos: [0, 0.1, 0.4], quat: unitQuat([0.4, -0.5, 0.6, 0.2]) },
  ];
  for (const xml of fragments) {
    it(`matches MuJoCo: ${xml.slice(0, 60)}`, () => {
      const parsed = parseMjcfFragment(xml);
      if (!parsed.ok) throw new Error(parsed.reasons.join(" "));
      for (const at of poses) {
        expect(fragmentLowestZ(parsed.value, at)).toBeCloseTo(mujocoLowest(xml, at.pos, at.quat), 5);
      }
    });
  }
});

const base = (): RobotSpec => ({
  version: SPEC_VERSION,
  name: "Test bot",
  chassis: "chassis_medium",
  wheels: "wheel_large",
  motor: "motor_fast",
  caster: "caster_ball",
  sensors: [],
});

/** The ruler from the issue: 30 × 3 × 0.6 cm plastic, attached by its end or its flat base. */
const ruler = (xml = `<geom name="bar" type="box" size="0.15 0.015 0.003"/>`): IngredientPackage => ({
  format: "paya-ingredient",
  version: 1,
  card: {
    name: "Ruler",
    material: "plastic",
    attachments: [
      { name: "end", pos: [-0.15, 0, 0], axis: [-1, 0, 0] },
      { name: "base", pos: [0, 0, -0.003], axis: [0, 0, -1] },
    ],
    joint: "none",
    collision: "box",
    license: "MIT",
  },
  shape: { kind: "mjcf", xml },
});

/** An L-shaped mesh part (8 × 7 cm, 2 cm wide, 0.5 kg), attached at (0, 0, 4 cm) with the given axis; it collides as a box. */
function lMesh(axis: Vec3): IngredientPackage {
  const poly: [number, number][] = [[0, 0], [0.08, 0], [0.08, 0.008], [0.008, 0.008], [0.008, 0.07], [0, 0.07]];
  const W = 0.01;
  let stl = "solid l\n";
  const tri = (a: number[], b: number[], c: number[]) => (stl += `facet normal 0 0 0\nouter loop\nvertex ${a.join(" ")}\nvertex ${b.join(" ")}\nvertex ${c.join(" ")}\nendloop\nendfacet\n`);
  const P = (p: [number, number], y: number) => [p[0], y, p[1]];
  for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]] as const) {
    tri(P(poly[a]!, -W), P(poly[c]!, -W), P(poly[b]!, -W));
    tri(P(poly[a]!, W), P(poly[b]!, W), P(poly[c]!, W));
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    tri(P(a, -W), P(b, -W), P(b, W));
    tri(P(a, -W), P(b, W), P(a, W));
  }
  stl += "endsolid l\n";
  return {
    format: "paya-ingredient",
    version: 1,
    card: { name: "L part", material: "plastic", mass: 0.5, attachments: [{ name: "p", pos: [0, 0, 0.04], axis }], joint: "none", collision: "box", license: "MIT" },
    shape: { kind: "stl", data: Buffer.from(stl).toString("base64") },
  };
}

function gate(pkg: IngredientPackage | Uint8Array): PreparedIngredient {
  const checked = validateIngredient(mj, pkg instanceof Uint8Array ? pkg : JSON.stringify(pkg));
  if (!checked.ok) throw new Error(checked.reasons.join(" "));
  return checked.value.prepared;
}

const on = (prep: PreparedIngredient, spot: MountSpot, point: number, spec = base()) =>
  mountParts({ ...spec, ingredients: [{ id: "e".repeat(64), spot, point }] }, () => prep);

describe("a part that would reach into the ground is refused", () => {
  it("the issue's ruler: at the front or back by its base, in plain words; on top, or by its end, it fits", () => {
    const prep = gate(ruler());
    for (const spot of ["front", "back"] as const) {
      const r = on(prep, spot, 1);
      expect(r.ok).toBe(false);
      expect(r.ok ? "" : r.reasons.join(" ")).toBe(`"Ruler" would touch the ground ${spot === "front" ? "at the front" : "at the back"}. Try it on top, or pick another attachment point.`);
    }
    for (const spot of MOUNT_SPOTS) expect(on(prep, spot, 0).ok).toBe(true);
    expect(on(prep, "top", 1).ok).toBe(true);
  });

  it("#70: the page decides how a part's name is said (a link's part is filtered), by the part's id", () => {
    const prep = gate(ruler());
    const asked: string[] = [];
    const r = mountParts({ ...base(), ingredients: [{ id: "e".repeat(64), spot: "front", point: 1 }] }, () => prep, (name, id) => {
      asked.push(`${name} ${id}`);
      return "Untitled part";
    });
    expect(r.ok ? "" : r.reasons.join(" ")).toBe(`"Untitled part" would touch the ground at the front. Try it on top, or pick another attachment point.`);
    expect(asked).toEqual([`Ruler ${"e".repeat(64)}`]);
  });

  it("the issue's heavy 1.9 m bar is refused at the front and back by its base", () => {
    const prep = gate(ruler(`<geom name="bar" type="box" size="0.95 0.02 0.02" mass="50"/>`));
    expect(on(prep, "front", 1).ok).toBe(false);
    expect(on(prep, "back", 1).ok).toBe(false);
  });

  it("on top, a part that reaches down past the robot is told to pick another point, not to go on top", () => {
    const leg = gate(ruler(`<geom name="leg" type="capsule" size="0.01" fromto="0 0.15 0 0 0.15 -0.2"/>`));
    const r = on(leg, "top", 1);
    expect(r.ok ? "" : r.reasons.join(" ")).toBe(`"Ruler" reaches down past the robot and would touch the ground. Pick another attachment point, or use a smaller part.`);
  });

  it("a mesh part whose fitted collision box reaches lower than the mesh is refused on the built robot", () => {
    const prep = gate(lMesh([-1, 0, 0]));
    const spec: RobotSpec = { ...base(), ingredients: [{ id: "e".repeat(64), spot: "front", point: 0 }] };
    const mounted = mountParts(spec, () => prep);
    // Its vertices clear the ground, so the part's own numbers let it through...
    expect(mounted.ok).toBe(true);
    if (!mounted.ok) return;
    const built = envScene(findEnv("playground"), spec, mounted.value);
    if (!built.ok) throw new Error(built.errors.join(" "));
    const sim = new Sim(mj, built.xml);
    try {
      // ...but the box MuJoCo fits around it reaches into the floor.
      expect(fittedGroundProblems(sim, spec, () => "L part")).toEqual([`"L part" would touch the ground at the front. Try it on top, or pick another attachment point.`]);
    } finally {
      sim.dispose();
    }
    // The same part on top is fine, and a robot with no parts has nothing to say.
    const top: RobotSpec = { ...base(), ingredients: [{ id: "e".repeat(64), spot: "top", point: 0 }] };
    const topMounted = mountParts(top, () => prep);
    if (!topMounted.ok) throw new Error(topMounted.reasons.join(" "));
    const topBuilt = envScene(findEnv("playground"), top, topMounted.value);
    if (!topBuilt.ok) throw new Error(topBuilt.errors.join(" "));
    const topSim = new Sim(mj, topBuilt.xml);
    try {
      expect(fittedGroundProblems(topSim, top, () => "L part")).toEqual([]);
      expect(fittedGroundProblems(topSim, base(), () => "L part")).toEqual([]);
    } finally {
      topSim.dispose();
    }
  });

  it("only geoms count: a big site (a marker that touches nothing) below the part doesn't refuse it", () => {
    const prep = gate(ruler(`<geom name="bar" type="box" size="0.15 0.015 0.003"/><site name="mark" type="sphere" size="0.01" pos="0 0 -0.5"/>`));
    expect(on(prep, "top", 1).ok).toBe(true);
  });
});

describe("settle check: a part that fits doesn't kick the robot", () => {
  const fixtures = (): [string, PreparedIngredient][] => [
    ["ruler", gate(ruler())],
    ["heavy bar", gate(ruler(`<geom name="bar" type="box" size="0.95 0.02 0.02" mass="50"/>`))],
    ["stick", gate(ruler(`<geom name="bar" type="capsule" size="0.01" fromto="-0.15 0 0 0.15 0 0"/>`))],
    ["bracket", gate(new Uint8Array(readFileSync(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url))))],
    ...([[-1, 0, 0], [0, 1, 0], [-1, 0, -1], [1, 0, 1]] as Vec3[]).map((axis): [string, PreparedIngredient] => [`L mesh ${axis.join(",")}`, gate(lMesh(axis))]),
    ["wheel", gate(new Uint8Array(readFileSync(new URL("../fixtures/ingredients/wheel-stl.json", import.meta.url))))],
  ];

  it("every fixture part, on every spot and attachment point: refused, or the robot moves under 2 cm in 0.5 s with no input", () => {
    let fitted = 0;
    let refused = 0;
    for (const [name, prep] of fixtures()) {
      for (const spot of MOUNT_SPOTS) {
        for (let point = 0; point < prep.pkg.card.attachments.length; point++) {
          for (const wheels of ["wheel_small", "wheel_large"] as const) {
            const spec = { ...base(), wheels };
            const mounted = on(prep, spot, point, spec);
            if (!mounted.ok) {
              refused++;
              continue;
            }
            const built = envScene(findEnv("playground"), { ...spec, ingredients: [{ id: "e".repeat(64), spot, point }] }, mounted.value);
            if (!built.ok) throw new Error(built.errors.join(" "));
            const sim = new Sim(mj, built.xml);
            try {
              // The app's second check, on the built model (main.ts does the same).
              if (fittedGroundProblems(sim, { ...spec, ingredients: [{ id: "e".repeat(64), spot, point }] }, () => name).length) {
                refused++;
                continue;
              }
              const id = sim.bodyId(ROBOT_BODY);
              const p0 = Array.from(sim.data.xpos.slice(3 * id, 3 * id + 3) as ArrayLike<number>);
              for (let i = 0; i < Math.round(0.5 / sim.timestep); i++) sim.step();
              const p1 = Array.from(sim.data.xpos.slice(3 * id, 3 * id + 3) as ArrayLike<number>);
              const moved = Math.hypot(p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!);
              expect(sim.instabilityCount(), `${name} ${spot} ${point} ${wheels}`).toBe(0);
              expect(moved, `${name} ${spot} point ${point} on ${wheels} moved ${moved.toFixed(3)} m`).toBeLessThan(0.02);
              fitted++;
            } finally {
              sim.dispose();
            }
          }
        }
      }
    }
    // Both outcomes happen, so the check isn't vacuous.
    expect(fitted).toBeGreaterThan(5);
    expect(refused).toBeGreaterThan(2);
  });
});
