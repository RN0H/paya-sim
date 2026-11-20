/** The reaching arm: inverse kinematics, and that it really steers the MuJoCo arm. */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { clampTarget, handPosition, maxReach, minHeight, ReachArm, REACH_HOME, solveReach, type Vec3 } from "../../src/app/reach";
import { REACH_ARM } from "../../src/scenes/reach";
import { findScene } from "../../src/scenes";
import { liftWords, tagWords } from "../../src/ui/liftControl";

const A = REACH_ARM;
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const radius = (p: readonly number[]) => Math.hypot(p[0]!, p[1]!);
const fromShoulder = (p: readonly number[]) => dist(p, A.shoulder);

describe("clampTarget", () => {
  it("keeps reachable points as they are, on the floor or in the air", () => {
    for (const p of [
      [0.3, 0.2, A.hover],
      [0.3, 0.2, 0.4],
      [-0.25, 0.1, 0.7],
    ] as Vec3[]) {
      const c = clampTarget(p);
      expect(dist(c.point, p)).toBeLessThan(1e-12);
      expect(c.clamped).toBe(false);
    }
  });
  it("pulls far points in towards the shoulder, keeping the direction", () => {
    const c = clampTarget([5, 5, A.hover]);
    expect(c.clamped).toBe(true);
    expect(fromShoulder(c.point)).toBeCloseTo(maxReach(), 9);
    expect(c.point[0]).toBeCloseTo(c.point[1], 9);
    expect(c.point[2]).toBeGreaterThanOrEqual(minHeight());
  });
  it("keeps the hand above the floor and clear of the base", () => {
    const low = clampTarget([0.4, 0, -1]);
    expect(low.point[2]).toBeCloseTo(minHeight(), 12);
    expect(low.clamped).toBe(false); // just off the floor is where the hand goes anyway
    const near = clampTarget([-0.01, 0, 0.2]);
    expect(radius(near.point)).toBeCloseTo(A.minRadius, 9);
    expect(near.point[0]).toBeLessThan(0);
  });
  it("straight up goes as high as it can, still clear of the base", () => {
    const c = clampTarget([0.3, 0, 5]);
    expect(c.clamped).toBe(true);
    expect(fromShoulder(c.point)).toBeCloseTo(maxReach(), 9);
    expect(radius(c.point)).toBeGreaterThanOrEqual(A.minRadius - 1e-9);
    expect(c.point[2]).toBeGreaterThan(A.shoulder[2] + 0.5);
  });
  it("uses the given direction for a point right on the axis", () => {
    const c = clampTarget([0, 0, 0.3], A, Math.PI / 2);
    expect(c.point[0]).toBeCloseTo(0, 9);
    expect(c.point[1]).toBeCloseTo(A.minRadius, 9);
  });
  it("doesn't flicker: a hair past the edge still counts as reachable", () => {
    const edge = clampTarget([5, 0, A.hover]).point;
    expect(clampTarget([edge[0] + 0.001, 0, edge[2]]).clamped).toBe(false);
  });
});

describe("solveReach", () => {
  it("puts the hand on the target anywhere in the workspace (forward kinematics agrees)", () => {
    for (let a = -Math.PI; a < Math.PI; a += 0.4) {
      for (const r of [A.minRadius, 0.4, 0.6]) {
        for (const z of [A.hover, 0.2, 0.4, 0.7]) {
          const t = clampTarget([r * Math.cos(a), r * Math.sin(a), z]).point;
          const pose = solveReach(t);
          expect(dist(handPosition(pose), t)).toBeLessThan(1e-9);
          expect(pose.elbow).toBeGreaterThanOrEqual(0); // elbow up
        }
      }
    }
  });
  it("turns the base the short way from where it was", () => {
    const behind = clampTarget([-0.4, -0.01, A.hover]).point;
    expect(solveReach(behind, A, 3).yaw).toBeCloseTo(Math.atan2(-0.01, -0.4) + 2 * Math.PI, 9);
    expect(solveReach(behind, A, -3).yaw).toBeCloseTo(Math.atan2(-0.01, -0.4), 9);
  });
  it("keeps turning the same way round and round, never unwinding", () => {
    let yaw = 0;
    for (let a = 0.3; a < 6 * Math.PI; a += 0.3) {
      const next = solveReach(clampTarget([0.4 * Math.cos(a), 0.4 * Math.sin(a), A.hover]).point, A, yaw).yaw;
      expect(next - yaw).toBeCloseTo(0.3, 9);
      yaw = next;
    }
  });
});

describe("reach scene", () => {
  let mj: Mujoco;
  const sims: Sim[] = [];
  beforeAll(async () => {
    mj = await loadEngine();
  });
  afterEach(() => {
    while (sims.length) sims.pop()!.dispose();
  });
  /** The scene; `blocks: false` leaves the blocks out, so they can't get in the hand's way. */
  const make = (blocks = true) => {
    const xml = findScene("reach").xml;
    const s = new Sim(mj, blocks ? xml : xml.replace(/<body name="block\d".*\n/g, ""));
    sims.push(s);
    return s;
  };
  const bodyPos = (sim: Sim, name: string): Vec3 => {
    const id = sim.bodyId(name);
    return [sim.data.xpos[3 * id]!, sim.data.xpos[3 * id + 1]!, sim.data.xpos[3 * id + 2]!];
  };
  const run = (sim: Sim, arm: ReachArm, seconds: number) => {
    const n = Math.round(seconds / sim.timestep);
    for (let i = 0; i < n; i++) {
      arm.apply(sim);
      sim.step();
    }
  };

  it("is found in the reach scene and not in others", () => {
    expect(ReachArm.find(make())).not.toBeNull();
    const arm = new Sim(mj, findScene("arm").xml);
    sims.push(arm);
    expect(ReachArm.find(arm)).toBeNull();
  });

  it("the XML matches the IK's geometry, and starts where the arm rests", () => {
    const sim = make();
    expect(dist(bodyPos(sim, "upper"), A.shoulder)).toBeLessThan(1e-9);
    expect(dist(bodyPos(sim, "hand"), handPosition({ yaw: 0, shoulder: 0, elbow: 0 }))).toBeLessThan(1e-9);
    expect(dist(bodyPos(sim, "target"), REACH_HOME)).toBeLessThan(1e-9);
    expect(dist(ReachArm.find(sim)!.point, REACH_HOME)).toBeLessThan(1e-12);
  });

  it("knows its own bodies (pointing at the arm does nothing), and not the blocks or the world", () => {
    const sim = make();
    const arm = ReachArm.find(sim)!;
    for (const b of ["base", "upper", "fore", "hand", "target"]) expect(arm.ownsBody(sim.bodyId(b)), b).toBe(true);
    for (const b of ["world", "block1"]) expect(arm.ownsBody(sim.bodyId(b)), b).toBe(false);
  });

  it("the hand reaches targets all round and up in the air", () => {
    const sim = make(false);
    expect(sim.bodyId("block1")).toBe(-1);
    const arm = ReachArm.find(sim)!;
    const aims: [number, number, number, number][] = [
      // x, y, z of the surface point, lift
      [0.45, 0, 0, 0],
      [0.3, 0.35, 0, 0],
      [-0.2, 0.4, 0, 0.3],
      [-0.45, -0.1, 0, 0.5],
      [0.1, -0.5, 0, 0.15],
      [0.25, 0, 0, 0],
      [2, 2, 0, 0], // out of reach: goes as far as it can
      [0.3, 0, 0, 0.5], // high up, near the base
    ];
    for (const [x, y, z, lift] of aims) {
      arm.pointAt([x, y, z]);
      arm.setLift(lift);
      run(sim, arm, 1.5);
      expect(dist(bodyPos(sim, "hand"), arm.point), `aim ${x}, ${y}, lift ${lift}`).toBeLessThan(0.01);
      expect(dist(bodyPos(sim, "target"), arm.point)).toBeLessThan(1e-9);
    }
    expect(sim.instabilityCount()).toBe(0);
    expect(sim.hasInvalidState()).toBe(false);
  });

  it("follows a moving target closely and stays stable when it jumps about", () => {
    const sim = make(false);
    const arm = ReachArm.find(sim)!;
    let worst = 0;
    // A slow rising spiral (0.5 rad/s): the hand should stay within a few cm of it.
    for (let i = 0; i < 4000; i++) {
      const t = i * sim.timestep;
      arm.pointAt([0.45 * Math.cos(0.5 * t), 0.45 * Math.sin(0.5 * t), 0]);
      arm.setLift(0.05 * t);
      arm.apply(sim);
      sim.step();
      if (i > 500) worst = Math.max(worst, dist(bodyPos(sim, "hand"), arm.point));
    }
    expect(worst).toBeLessThan(0.04);
    // Then wild jumps every 0.1 s (a fast flick of the mouse and the lift).
    for (let k = 0; k < 40; k++) {
      arm.pointAt([Math.cos(k * 2.3) * 0.6, Math.sin(k * 1.7) * 0.6, 0]);
      arm.setLift((k % 3) * 0.25);
      run(sim, arm, 0.1);
    }
    expect(sim.instabilityCount()).toBe(0);
    expect(sim.hasInvalidState()).toBe(false);
  });

  it("pointing at a surface keeps the hand just off it, along its normal", () => {
    const sim = make();
    const arm = ReachArm.find(sim)!;
    arm.pointAt([0.4, 0.25, 0.07]); // top of block1
    expect(arm.point[2]).toBeCloseTo(0.07 + A.hover, 12);
    arm.pointAt([0.435, 0.25, 0.03], [1, 0, 0]); // its +x side
    expect(arm.point[0]).toBeCloseTo(0.435 + A.hover, 12);
    expect(arm.point[2]).toBeCloseTo(minHeight(), 12); // not into the floor
    expect(arm.outOfReach).toBe(false);
  });

  it("lift stays within its range and adds to the spot's height", () => {
    const sim = make();
    const arm = ReachArm.find(sim)!;
    arm.setLift(0.2);
    expect(arm.point[2]).toBeCloseTo(A.hover + 0.2, 12);
    arm.setLift(9);
    expect(arm.lift).toBe(A.maxLift);
    arm.setLift(-1);
    expect(arm.lift).toBe(0);
    arm.setLift(NaN);
    expect(arm.lift).toBe(0);
    arm.setLift(0.3);
    arm.reset();
    expect(arm.lift).toBe(0);
    expect(dist(arm.point, REACH_HOME)).toBeLessThan(1e-12);
  });

  it("says when the aim is out of reach", () => {
    const sim = make();
    const arm = ReachArm.find(sim)!;
    expect(arm.outOfReach).toBe(false);
    arm.pointAt([3, 0, 0]);
    expect(arm.outOfReach).toBe(true);
    arm.pointAt([0.4, 0, 0]);
    expect(arm.outOfReach).toBe(false);
    arm.setLift(A.maxLift); // high, but in reach
    expect(arm.outOfReach).toBe(false);
    arm.pointAt([0.65, 0, 0]); // high and far: past full stretch
    expect(arm.outOfReach).toBe(true);
  });

  it("the hand pushes a block when moving low, and lifts over it when raised", () => {
    const sim = make();
    const arm = ReachArm.find(sim)!;
    const start = bodyPos(sim, "block2"); // at (0.35, -0.3)
    const sweep = () => {
      arm.pointAt([0.35, -0.6, 0]);
      run(sim, arm, 1);
      for (let y = -0.6; y <= 0.0; y += 0.002) {
        arm.pointAt([0.35, y, 0]);
        run(sim, arm, 0.01);
      }
      run(sim, arm, 0.5);
    };
    arm.setLift(0.1);
    sweep();
    expect(dist(bodyPos(sim, "block2"), start)).toBeLessThan(0.005);
    arm.setLift(0);
    sweep();
    expect(dist(bodyPos(sim, "block2"), start)).toBeGreaterThan(0.05);
    // Still on the floor, not flung into the air or through it.
    expect(bodyPos(sim, "block2")[2]).toBeGreaterThan(0.02);
    expect(bodyPos(sim, "block2")[2]).toBeLessThan(0.06);
    expect(sim.instabilityCount()).toBe(0);
  });
});

describe("Lift words", () => {
  it("say the lift in whole centimetres", () => {
    expect(liftWords(0)).toBe("0 cm");
    expect(liftWords(0.184)).toBe("18 cm");
    expect(liftWords(0.5)).toBe("50 cm");
    expect(liftWords(-0.1)).toBe("0 cm");
  });
  it("the tag beside the target: height when lifted, a warning when out of reach, nothing otherwise", () => {
    expect(tagWords(0, false)).toBeNull();
    expect(tagWords(0.004, false)).toBeNull();
    expect(tagWords(0.18, false)).toBe("18 cm up");
    expect(tagWords(0, true)).toBe("Out of reach");
    expect(tagWords(0.3, true)).toBe("Out of reach");
  });
});
