/**
 * Issue #133: a part whose joint range leaves out its starting position
 * passed the #54 ground check (made at the start pose), then MuJoCo snapped
 * the joint into its range on the first step, through the floor, and the
 * rover was kicked (a slide "jack" lifted it ~0.5 m at 6 m/s).
 *
 * `settleProblems` (src/robot/mountCheck.ts) leaves the built robot alone
 * for 0.5 s and refuses it in plain words if it moves 2 cm or more, then
 * resets the sim exactly to its start.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { validateIngredient, type IngredientPackage, type PreparedIngredient } from "../../src/robot/ingredient";
import { mountParts } from "../../src/robot/mount";
import { fittedGroundProblems, fittedProblems, kickWords, settleProblems, SETTLE_LIMIT_LINK } from "../../src/robot/mountCheck";
import { MOUNT_SPOTS, SPEC_VERSION, type MountSpot, type RobotSpec } from "../../src/robot/spec";
import { ENVIRONMENTS, envScene, findEnv } from "../../src/envs";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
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

const part = (name: string, xml: string): IngredientPackage => ({
  format: "paya-ingredient",
  version: 1,
  card: { name, material: "plastic", attachments: [{ name: "b", pos: [0, 0, 0], axis: [0, 0, -1] }], joint: "none", collision: "box", license: "MIT" },
  shape: { kind: "mjcf", xml },
});

/** The issue's jack: a heavy block on a slide whose range (-0.5 … -0.4 m) leaves out 0. */
const JACK = `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.01"><joint name="lift" type="slide" axis="0 0 1" limited="true" range="-0.5 -0.4"/><geom type="box" size="0.03 0.03 0.03" mass="5"/></body>`;
/** The issue's hinge arm: a 25 cm arm whose range (2.4 … 2.6 rad, about 140°) leaves out 0, so it flips into the floor. */
const ARM = `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.02"><joint type="hinge" axis="0 1 0" limited="true" range="2.4 2.6"/><geom type="capsule" size="0.01" fromto="0 0 0 0 0 0.25" mass="1"/></body>`;
/** A real knee: its range leaves out 0, but the leg swings in the air and never kicks the robot. Allowed. */
const KNEE = `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.02"><joint type="hinge" axis="0 0 1" limited="true" range="0.3 0.5"/><geom type="capsule" size="0.005" fromto="0 0 0 0.03 0 0" mass="0.01"/></body>`;
/** A spring that pulls a heavy block 0.4 m down on a slide with no limits. */
const SPRING = `<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.01"><joint type="slide" axis="0 0 1" stiffness="2000" damping="100" springref="-0.4"/><geom type="box" size="0.03 0.03 0.03" mass="5"/></body>`;

function gate(pkg: IngredientPackage): PreparedIngredient {
  const checked = validateIngredient(mj, JSON.stringify(pkg));
  if (!checked.ok) throw new Error(checked.reasons.join(" "));
  return checked.value.prepared;
}

/** Fit `preps` (one per spot, in order) and run both of the app's checks on the built robot, as main.ts does. */
function fit(preps: PreparedIngredient[], spots: MountSpot[], env = "playground", spec = base(), limit?: number): { mounted: boolean; ground: string[]; settle: string[] } {
  const ingredients = preps.map((_, i) => ({ id: String(i).repeat(64), spot: spots[i]!, point: 0 }));
  const robot: RobotSpec = { ...spec, ingredients };
  const byId = new Map(ingredients.map((m, i) => [m.id, preps[i]!]));
  const mounted = mountParts(robot, (id) => byId.get(id));
  if (!mounted.ok) return { mounted: false, ground: mounted.reasons, settle: [] };
  const built = envScene(findEnv(env), robot, mounted.value);
  if (!built.ok) throw new Error(built.errors.join(" "));
  const sim = new Sim(mj, built.xml);
  try {
    const name = (i: number) => preps[i]!.pkg.card.name;
    const ground = fittedGroundProblems(sim, robot, name);
    const all = fittedProblems(sim, robot, name, limit);
    // fittedProblems is the app's one entry point (main.ts): the ground check first, then the settle check.
    if (ground.length) expect(all).toEqual(ground);
    return { mounted: true, ground, settle: ground.length ? [] : all };
  } finally {
    sim.dispose();
  }
}

describe("a part that kicks the robot when it's left alone is refused (#133)", () => {
  it("the issue's jack on top passes the ground check, but is refused in plain words naming the joint", () => {
    const r = fit([gate(part("Jack", JACK))], ["top"]);
    expect(r.mounted).toBe(true);
    expect(r.ground).toEqual([]);
    expect(r.settle).toHaveLength(1);
    expect(r.settle[0]).toMatch(/^"Jack" would jump and kick the robot when it starts \(it moved \d+ cm\): its joint "lift" starts outside the range the file allows\. Change the range to include 0, or pick another part\.$/);
  });

  it("the issue's hinge arm is refused on every spot where it fits", () => {
    const arm = gate(part("Arm", ARM));
    let refused = 0;
    for (const spot of MOUNT_SPOTS) {
      const r = fit([arm], [spot]);
      if (!r.mounted || r.ground.length) continue;
      expect(r.settle, spot).toHaveLength(1);
      expect(r.settle[0]).toContain(`"Arm" would jump and kick the robot when it starts`);
      expect(r.settle[0]).toContain("one of its joints starts outside the range"); // unnamed in the file
      refused++;
    }
    expect(refused).toBeGreaterThan(0);
  });

  it("a spring that pulls a heavy block into the floor is refused without blaming a joint range", () => {
    const r = fit([gate(part("Spring", SPRING))], ["top"]);
    expect(r.ground).toEqual([]);
    expect(r.settle).toHaveLength(1);
    expect(r.settle[0]).toMatch(/^"Spring" makes the robot move on its own when it starts \(\d+ cm\)\. Try another spot or attachment point, a smaller or lighter part, or another world\.$/);
  });

  it("a knee whose range leaves out 0 but swings in the air is allowed", () => {
    const r = fit([gate(part("Knee", KNEE))], ["top"]);
    expect(r).toEqual({ mounted: true, ground: [], settle: [] });
  });

  it("with two parts the words don't guess which one pushes: a harmless knee is never blamed for a spring", () => {
    const plain = gate(part("Block", `<geom type="box" size="0.01 0.01 0.01"/>`));
    const generic = /^The robot would move on its own as soon as it starts \(\d+ cm\): one of its parts pushes it\. Try taking the parts off one at a time\.$/;
    for (const [first, second] of [[plain, gate(part("Jack", JACK))], [plain, gate(part("Spring", SPRING))], [gate(part("Knee", KNEE)), gate(part("Spring", SPRING))]] as const) {
      const r = fit([first, second], ["front", "top"]);
      expect(r.settle).toHaveLength(1);
      expect(r.settle[0]).toMatch(generic);
      expect(r.settle[0]).not.toContain("Knee");
    }
  });

  it("a heavy part that tips the robot says so, and suggests the top", () => {
    const heavy = gate(part("Weight", `<geom type="capsule" size="0.01" fromto="0 0 0 0.3 0 0" mass="5"/>`));
    const r = fit([heavy], ["back"]);
    expect(r.ground).toEqual([]);
    expect(r.settle).toHaveLength(1);
    expect(r.settle[0]).toMatch(/^"Weight" is too heavy there, so the robot tips over \(it moved \d+ cm\)\. Try it on top, or use a lighter part\.$/);
    expect(kickWords("Weight", "top", { kind: "tips", moved: 0.05 })).toBe(`"Weight" is too heavy there, so the robot tips over (it moved 5 cm). Try another attachment point, or use a lighter part.`);
  });

  it("a part that breaks the physics is refused in honest words, with no made-up distance", () => {
    // A stiff, undamped spring on a feather-light child: the gate's drop test sees it settle on its own (no robot), but
    // the check must never report a distance when the physics fails. Driven here through the words directly.
    expect(kickWords("Wobbly", "top", { kind: "unstable" })).toBe(`"Wobbly" breaks the robot's physics as soon as it starts. Check its joints, masses and stiffness, or pick another part.`);
    expect(kickWords(null, null, { kind: "unstable" })).not.toMatch(/cm/);
  });

  it("a shared recipe is only refused for a real kick: the jack still is, a part that just leans a little isn't", () => {
    expect(fit([gate(part("Jack", JACK))], ["top"], "playground", base(), SETTLE_LIMIT_LINK).settle).toHaveLength(1);
    const lean = gate(part("Weight", `<geom type="capsule" size="0.01" fromto="0 0 0 0.3 0 0" mass="2"/>`));
    expect(fit([lean], ["top"]).settle).toHaveLength(1);
    expect(fit([lean], ["top"], "playground", base(), SETTLE_LIMIT_LINK).settle).toEqual([]);
  });

  it("a robot with no parts, or with a harmless part, is never refused, in every environment", () => {
    const block = gate(part("Block", `<geom type="box" size="0.01 0.01 0.01"/>`));
    for (const env of ENVIRONMENTS) {
      for (const wheels of ["wheel_small", "wheel_large"] as const) {
        const spec = { ...base(), wheels };
        expect(fit([block], ["top"], env.id, spec).settle, `${env.id} ${wheels}`).toEqual([]);
        const built = envScene(env, spec);
        if (!built.ok) throw new Error(built.errors.join(" "));
        const sim = new Sim(mj, built.xml);
        try {
          expect(settleProblems(sim, spec, () => "x")).toEqual([]);
          expect(sim.time).toBe(0); // nothing to check, so not even stepped
        } finally {
          sim.dispose();
        }
      }
    }
  });

  it("the sim is reset afterwards bit for bit: it then runs exactly as a fresh one (with a knee the check really moved)", () => {
    const block = gate(part("Knee", KNEE));
    const ingredients = [{ id: "a".repeat(64), spot: "top" as const, point: 0 }];
    const robot: RobotSpec = { ...base(), ingredients };
    const mounted = mountParts(robot, () => block);
    if (!mounted.ok) throw new Error(mounted.reasons.join(" "));
    const built = envScene(findEnv("line"), robot, mounted.value);
    if (!built.ok) throw new Error(built.errors.join(" "));
    const checked = new Sim(mj, built.xml);
    const fresh = new Sim(mj, built.xml);
    try {
      expect(settleProblems(checked, robot, () => "Knee")).toEqual([]);
      expect(checked.time).toBe(0);
      expect(checked.instabilityCount()).toBe(0);
      const ctrl = (s: Sim) => {
        for (let i = 0; i < s.model.nu; i++) s.data.ctrl[i] = 5 * (i + 1);
      };
      ctrl(checked);
      ctrl(fresh);
      checked.advance(1);
      fresh.advance(1);
      expect(Float64Array.from(checked.snapshotQpos())).toEqual(Float64Array.from(fresh.snapshotQpos()));
      expect(Array.from(checked.data.qvel)).toEqual(Array.from(fresh.data.qvel));
    } finally {
      checked.dispose();
      fresh.dispose();
    }
  });

  it("the issue's parts, on every spot and wheel size: refused, or the robot really moves under 2 cm in 0.5 s", () => {
    const parts = [gate(part("Jack", JACK)), gate(part("Arm", ARM)), gate(part("Spring", SPRING)), gate(part("Knee", KNEE))];
    let refused = 0;
    for (const prep of parts) {
      for (const spot of MOUNT_SPOTS) {
        for (const wheels of ["wheel_small", "wheel_large"] as const) {
          const spec = { ...base(), wheels };
          const r = fit([prep], [spot], "playground", spec);
          if (!r.mounted || r.ground.length || r.settle.length) {
            refused++;
            continue;
          }
          // Fitted: then left alone it must truly stay put (measured on a fresh sim, independent of the check).
          const robot: RobotSpec = { ...spec, ingredients: [{ id: "0".repeat(64), spot, point: 0 }] };
          const mounted = mountParts(robot, () => prep);
          if (!mounted.ok) throw new Error(mounted.reasons.join(" "));
          const built = envScene(findEnv("playground"), robot, mounted.value);
          if (!built.ok) throw new Error(built.errors.join(" "));
          const sim = new Sim(mj, built.xml);
          try {
            const id = sim.bodyId("rover");
            const p0 = Array.from(sim.data.xpos.slice(3 * id, 3 * id + 3) as ArrayLike<number>);
            sim.advance(0.5);
            const p1 = Array.from(sim.data.xpos.slice(3 * id, 3 * id + 3) as ArrayLike<number>);
            expect(sim.instabilityCount()).toBe(0);
            expect(Math.hypot(p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!), `${prep.pkg.card.name} ${spot} ${wheels}`).toBeLessThan(0.02);
          } finally {
            sim.dispose();
          }
        }
      }
    }
    expect(refused).toBeGreaterThan(5);
  });

  it("words: at least 1 cm, never 0", () => {
    expect(kickWords("P", "front", { kind: "moves", moved: 0.004 })).toContain("(1 cm)");
    expect(kickWords("P", "front", { kind: "moves", moved: 0.4 })).toContain("(40 cm)");
  });
});
