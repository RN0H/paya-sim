/**
 * Issue #144: the #133 settle check watched a fixed 0.5 s. A wound-up
 * spring (its rest position away from where the joint starts) with a heavy
 * `damping` barely moves in 0.5 s, then keeps pushing: the critic's slow
 * jack lifted the rover 25 cm in 6 s, and slow arms laid it on its side or
 * rolled it wheels-up, in the builder and through shared links.
 *
 * The check now judges where the robot ends up: it watches until the robot
 * is still (up to `SETTLE_MAX_SECONDS`), and a part with a wound-up spring
 * is also watched from where its spring will take it, so no amount of
 * damping hides it.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { validateIngredient, type IngredientPackage, type PreparedIngredient } from "../../src/robot/ingredient";
import { mountParts } from "../../src/robot/mount";
import { fittedProblems, kickWords, settle, SETTLE_LIMIT_LINK, SETTLE_MAX_SECONDS } from "../../src/robot/mountCheck";
import { MOUNT_SPOTS, SPEC_VERSION, type MountSpot, type RobotSpec } from "../../src/robot/spec";
import { ENVIRONMENTS, envScene, findEnv } from "../../src/envs";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

const base = (wheels: "wheel_small" | "wheel_large" = "wheel_large"): RobotSpec => ({
  version: SPEC_VERSION,
  name: "Test bot",
  chassis: "chassis_medium",
  wheels,
  motor: "motor_fast",
  caster: "caster_ball",
  sensors: [],
});

const part = (name: string, xml: string): IngredientPackage => ({
  format: "paya-ingredient",
  version: 1,
  card: { name, material: "plastic", attachments: [{ name: "b", pos: [0, 0, 0], axis: [0, 0, -1] }], joint: "none", collision: "box", license: "MIT" },
  shape: { kind: "mjcf", xml },
});

/** The critic's slow jack: a spring that pulls a 5 kg block 0.4 m down, slowed by `damping`. */
const slowJack = (damping: number, name = "") =>
  `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.01"><joint ${name ? `name="${name}" ` : ""}type="slide" axis="0 0 1" stiffness="2000" damping="${damping}" springref="-0.4"/><geom type="box" size="0.03 0.03 0.03" mass="5"/></body>`;
/** A slow arm: a 25 cm, 1 kg arm whose spring swings it about 143° from upright, slowed by `damping`. */
const slowArm = (damping: number) =>
  `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.02"><joint type="hinge" axis="0 1 0" stiffness="50" damping="${damping}" springref="2.5"/><geom type="capsule" size="0.01" fromto="0 0 0 0 0 0.25" mass="1"/></body>`;
/** A light flag whose spring turns it in the air (about the up axis): wound up, but it never pushes the robot. Allowed. */
const FLAG = `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.02"><joint type="hinge" axis="0 0 1" stiffness="0.05" damping="0.5" springref="1"/><geom type="capsule" size="0.004" fromto="0 0 0 0.04 0 0" mass="0.01"/></body>`;
/** A spring at rest where the joint starts, holding a small arm up. Allowed. */
const HELD = `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.02"><joint type="hinge" axis="0 1 0" stiffness="5" damping="2"/><geom type="capsule" size="0.004" fromto="0 0 0 0 0 0.05" mass="0.01"/></body>`;
/** A light flap with no spring that keeps swinging: never still, but harmless. Allowed (the check stops at its cap). */
const FLAP = `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.02"><joint type="hinge" axis="0 0 1" damping="0.0001"/><geom type="capsule" size="0.004" fromto="0 0 0 0.05 0 0" mass="0.01"/></body>`;

function gate(pkg: IngredientPackage): PreparedIngredient {
  const checked = validateIngredient(mj, JSON.stringify(pkg));
  if (!checked.ok) throw new Error(checked.reasons.join(" "));
  return checked.value.prepared;
}

/** Build `preps` on `spots` and return the built robot's sim (the caller disposes it), or null if it can't be fitted. */
function build(preps: PreparedIngredient[], spots: MountSpot[], env = "playground", spec = base()): { sim: Sim; robot: RobotSpec } | null {
  const ingredients = preps.map((_, i) => ({ id: String(i).repeat(64), spot: spots[i]!, point: 0 }));
  const robot: RobotSpec = { ...spec, ingredients };
  const byId = new Map(ingredients.map((m, i) => [m.id, preps[i]!]));
  const mounted = mountParts(robot, (id) => byId.get(id));
  if (!mounted.ok) return null;
  const built = envScene(findEnv(env), robot, mounted.value);
  if (!built.ok) throw new Error(built.errors.join(" "));
  return { sim: new Sim(mj, built.xml), robot };
}

/** The app's one entry point (main.ts), as the builder (default limit) or a shared link (`SETTLE_LIMIT_LINK`). */
function check(preps: PreparedIngredient[], spots: MountSpot[], limit?: number, env = "playground", spec = base()): string[] | null {
  const b = build(preps, spots, env, spec);
  if (!b) return null;
  try {
    return fittedProblems(b.sim, b.robot, (i) => preps[i]!.pkg.card.name, limit);
  } finally {
    b.sim.dispose();
  }
}

/** How far the robot moves (m) and how upright it ends (1 = level) if it's really left alone for `seconds`. */
function leftAlone(preps: PreparedIngredient[], spots: MountSpot[], seconds: number): { moved: number; up: number } {
  const b = build(preps, spots);
  if (!b) throw new Error("can't fit");
  try {
    const id = b.sim.bodyId("rover");
    const p = () => [0, 1, 2].map((k) => b.sim.data.xpos[3 * id + k]!);
    const p0 = p();
    b.sim.advance(seconds);
    const p1 = p();
    expect(b.sim.instabilityCount()).toBe(0);
    return { moved: Math.hypot(p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!), up: b.sim.data.xmat[9 * id + 8]! };
  } finally {
    b.sim.dispose();
  }
}

describe("a part that moves the robot slowly is refused too: the check judges where it ends up (#144)", () => {
  it("the critic's four slow parts really harm the robot when left alone, and are now refused in the builder and in links", () => {
    const cases: [string, string, MountSpot][] = [
      ["Slow jack", slowJack(8000), "top"],
      ["Slow arm", slowArm(1000), "front"],
      ["Slow jack", slowJack(20000), "front"],
      ["Slow arm", slowArm(400), "back"],
    ];
    for (const [name, xml, spot] of cases) {
      const prep = gate(part(name, xml));
      const label = `${name} ${spot} ${xml.match(/damping="(\d+)"/)![1]}`;
      // The harm is real (so refusing is honest): within 6 s it lifts the robot, or tips it well over.
      const after = leftAlone([prep], [spot], 6);
      expect(after.moved > 0.1 || after.up < 0.97, label).toBe(true);
      expect(check([prep], [spot]), label).toHaveLength(1);
      expect(check([prep], [spot], SETTLE_LIMIT_LINK), label).toHaveLength(1);
    }
  });

  it("the slow jack on top (25 cm in 6 s, unseen in 0.5 s) is refused in plain words naming the spring's joint", () => {
    const r = check([gate(part("Slow jack", slowJack(8000, "lift")))], ["top"]);
    expect(r).toEqual([
      `"Slow jack" has a wound-up spring: left alone, it would slowly push the robot over or off the ground. Its joint "lift" doesn't start where its spring rests. Set the spring's rest position (springref) to 0, or pick another part.`,
    ]);
  });

  it("no amount of damping hides a wound-up spring: one that would take minutes to push is refused all the same", () => {
    // 1e6 is the most damping the ingredient gate allows.
    for (const damping of [8000, 1e5, 1e6]) {
      const r = check([gate(part("Slow jack", slowJack(damping)))], ["top"], SETTLE_LIMIT_LINK);
      expect(r, String(damping)).toHaveLength(1);
      expect(r![0]).toContain("has a wound-up spring");
      expect(r![0]).toContain("One of its joints doesn't start where its spring rests"); // unnamed in the file
    }
  });

  it("a slow arm on top that would tip the robot only after minutes is refused; the harm is real", () => {
    const arm = gate(part("Slow arm", slowArm(1000)));
    expect(leftAlone([arm], ["top"], 0.5).moved).toBeLessThan(0.02); // what the old check saw
    expect(leftAlone([arm], ["top"], 300).up).toBeLessThan(0.97); // leaning more than ~14° after 5 minutes
    expect(check([arm], ["top"])).toHaveLength(1);
  });

  it("harmless parts still go on, on every spot, wheel size and world: a flag that turns in the air, a spring at rest, a flap that keeps swinging", () => {
    const harmless = [gate(part("Flag", FLAG)), gate(part("Held", HELD)), gate(part("Flap", FLAP))];
    let fitted = 0;
    for (const prep of harmless) {
      for (const env of ENVIRONMENTS) {
        for (const wheels of ["wheel_small", "wheel_large"] as const) {
          for (const spot of MOUNT_SPOTS) {
            const r = check([prep], [spot], undefined, env.id, base(wheels));
            if (r === null) continue; // doesn't fit there
            expect(r, `${prep.pkg.card.name} ${env.id} ${wheels} ${spot}`).toEqual([]);
            fitted++;
          }
        }
      }
    }
    expect(fitted).toBeGreaterThan(30);
  });

  it("with two parts the words don't guess which one has the spring", () => {
    const r = check([gate(part("Flag", FLAG)), gate(part("Slow jack", slowJack(8000, "lift")))], ["front", "top"]);
    expect(r).toEqual(["The robot would move on its own after a few seconds: one of its parts has a wound-up spring that pushes it. Try taking the parts off one at a time."]);
    expect(kickWords(null, null, { kind: "spring", joint: "lift" })).not.toMatch(/Flag|lift|cm/);
  });

  it("the sim is reset afterwards bit for bit, even after watching from where the springs go", () => {
    for (const xml of [slowJack(8000), FLAG]) {
      const prep = gate(part("P", xml));
      const checked = build([prep], ["top"])!;
      const fresh = build([prep], ["top"])!;
      try {
        settle(checked.sim, checked.robot);
        expect(checked.sim.time).toBe(0);
        expect(checked.sim.instabilityCount()).toBe(0);
        checked.sim.advance(1);
        fresh.sim.advance(1);
        expect(Float64Array.from(checked.sim.snapshotQpos())).toEqual(Float64Array.from(fresh.sim.snapshotQpos()));
        expect(Array.from(checked.sim.data.qvel)).toEqual(Array.from(fresh.sim.data.qvel));
      } finally {
        checked.sim.dispose();
        fresh.sim.dispose();
      }
    }
  });

  it("stays cheap: a part that never stops swinging is watched at most SETTLE_MAX_SECONDS of simulated time", () => {
    const flap = gate(part("Flap", FLAP));
    const b = build([flap], ["top"])!;
    try {
      let steps = 0;
      const step = b.sim.step.bind(b.sim);
      b.sim.step = () => {
        steps++;
        step();
      };
      expect(settle(b.sim, b.robot)).toBeNull();
      expect(steps * b.sim.timestep).toBeLessThanOrEqual(SETTLE_MAX_SECONDS + 1e-9);
      expect(SETTLE_MAX_SECONDS).toBeLessThanOrEqual(5);
    } finally {
      b.sim.dispose();
    }
  });

  it("a harmless part is judged still within about a second, not the full cap", () => {
    const block = gate(part("Block", `<geom type="box" size="0.01 0.01 0.01"/>`));
    const b = build([block], ["front"])!;
    try {
      let steps = 0;
      const step = b.sim.step.bind(b.sim);
      b.sim.step = () => {
        steps++;
        step();
      };
      expect(settle(b.sim, b.robot)).toBeNull();
      expect(steps * b.sim.timestep).toBeLessThan(1);
    } finally {
      b.sim.dispose();
    }
  });
});
