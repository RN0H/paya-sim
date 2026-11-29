/**
 * A7 part 4: the showcase humanoid's body (`src/robot/humanoid.ts`), a
 * Unitree G1 as mjlab trains its walking policies. Checks the model loads
 * and starts standing, that its motors are mjlab's (numbers from mjlab's own
 * formulas, worked out in Python), that a walking brain's usual inputs and
 * outputs bind to it, that the walkway's rules see it, and that its physics
 * is locked by a golden hash. Node only.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { GoalTracker } from "../../src/envs";
import { WALKWAY, WALK_START } from "../../src/envs/walk";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { bindPolicy } from "../../src/policy/io";
import type { Mlp } from "../../src/policy/mlp";
import { ROBOT_BODY } from "../../src/robot/compile";
import {
  compileHumanoid,
  G1_JOINTS,
  G1_MJLAB_IO,
  G1_STAND,
  G1_TIMESTEP,
  g1ActionScale,
  g1Motor,
  g1StandAngles,
  humanoidFragments,
} from "../../src/robot/humanoid";
import { hashSimState } from "../../src/share/hash";
import { humanoidCheck, trialOnHumanoid } from "../../src/policy/humanoidTrial";
import type { PolicyIO } from "../../src/share/link";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

function withSim<T>(xml: string, f: (sim: Sim) => T): T {
  const sim = new Sim(mj, xml);
  try {
    return f(sim);
  } finally {
    sim.dispose();
  }
}

const read = (sim: Sim, name: string): number[] => {
  const id = sim.sensorId(name);
  const adr = sim.model.sensor_adr[id]!;
  return Array.from({ length: sim.model.sensor_dim[id]! }, (_, i) => sim.data.sensordata[adr + i]!);
};

const rootZ = (sim: Sim) => sim.data.xpos[3 * sim.bodyId(ROBOT_BODY) + 2]!;

/** A brain that always outputs 0 (hold the standing pose), with 99 inputs and 29 outputs. */
const ZERO: Mlp = { layers: [{ inSize: 99, outSize: 29, weight: new Float64Array(99 * 29), bias: new Float64Array(29), activation: "linear" }] };

describe("the G1 humanoid body", () => {
  it("loads as a 29-joint robot whose root is the robot body, with a motor per joint", () => {
    withSim(compileHumanoid("g1"), (sim) => {
      const m = sim.model;
      expect(m.nq).toBe(7 + 29);
      expect(m.nv).toBe(6 + 29);
      expect(sim.actuatorNames()).toEqual([...G1_JOINTS]);
      expect(sim.bodyId(ROBOT_BODY)).toBe(1);
      expect(m.jnt_type[0]).toBe(0); // free joint on the root
      expect(sim.timestep).toBe(G1_TIMESTEP);
      expect(sim.sensorNames()).toEqual(["imu_ang_vel", "imu_lin_vel", "projected_gravity"]);
      expect(m.nmesh).toBe(0); // nothing to download
    });
  });

  it("keeps Unitree's joint limits (written in degrees, read back in radians)", () => {
    withSim(compileHumanoid("g1"), (sim) => {
      const knee = G1_JOINTS.indexOf("left_knee_joint") + 1; // after the free joint
      expect(sim.model.jnt_range[2 * knee]).toBeCloseTo(-0.087267, 12);
      expect(sim.model.jnt_range[2 * knee + 1]).toBeCloseTo(2.8798, 12);
    });
  });

  it("starts in mjlab's knees-bent standing pose, and Reset goes back to it", () => {
    withSim(compileHumanoid("g1"), (sim) => {
      const check = () => {
        expect(rootZ(sim)).toBeCloseTo(G1_STAND.height, 12);
        expect(Array.from(sim.data.qpos.subarray(7, 36))).toEqual(g1StandAngles());
        expect(Array.from(sim.data.ctrl)).toEqual(g1StandAngles());
        expect(read(sim, "projected_gravity").map((v) => Math.round(v * 1e9) / 1e9 + 0)).toEqual([0, 0, -1]);
        expect(read(sim, "imu_ang_vel")).toEqual([0, 0, 0]);
        expect(sim.time).toBe(0);
      };
      check();
      expect(g1StandAngles()[G1_JOINTS.indexOf("left_knee_joint")]).toBe(0.669);
      sim.advance(0.5);
      sim.reset();
      check();
    });
  });

  it("stands where it's put, facing the way it's put", () => {
    const pose = { x: 1, y: -0.5, yaw: Math.PI / 2 };
    withSim(compileHumanoid("g1", { pose }), (sim) => {
      const b = sim.bodyId(ROBOT_BODY);
      expect(sim.data.xpos[3 * b]).toBeCloseTo(1, 12);
      expect(sim.data.xpos[3 * b + 1]).toBeCloseTo(-0.5, 12);
      // Facing +y: the body's x axis is the world's y axis.
      expect(sim.data.xmat[9 * b + 3]).toBeCloseTo(1, 12);
      expect(read(sim, "projected_gravity")[2]).toBeCloseTo(-1, 12);
    });
    expect(humanoidFragments("g1", pose).stand.qpos.slice(0, 3)).toEqual([1, -0.5, G1_STAND.height]);
  });

  it("has mjlab's motors: armature, servo gains, torque limits and action scales", () => {
    // From mjlab's g1_constants.py, evaluated in Python.
    const expected = {
      left_elbow_joint: { armature: 0.003609725, stiffness: 14.25062309787429, damping: 0.907222843292423, effort: 25, scale: 0.43857731392336724 },
      left_hip_pitch_joint: { armature: 0.01017752004132231, stiffness: 40.17923863450712, damping: 2.557889775413375, effort: 88, scale: 0.5475464629911068 },
      right_knee_joint: { armature: 0.025101924999999997, stiffness: 99.09842777666111, damping: 6.308801853496639, effort: 139, scale: 0.35066146637882434 },
      left_wrist_yaw_joint: { armature: 0.00425, stiffness: 16.77832748089279, damping: 1.06814150219, effort: 5, scale: 0.07450087032950714 },
      waist_pitch_joint: { armature: 0.00721945, stiffness: 28.50124619574858, damping: 1.814445686584846, effort: 50, scale: 0.43857731392336724 },
      right_ankle_roll_joint: { armature: 0.00721945, stiffness: 28.50124619574858, damping: 1.814445686584846, effort: 50, scale: 0.43857731392336724 },
      waist_yaw_joint: { armature: 0.01017752004132231, stiffness: 40.17923863450712, damping: 2.557889775413375, effort: 88, scale: 0.5475464629911068 },
    } as const;
    withSim(compileHumanoid("g1"), (sim) => {
      const m = sim.model;
      for (const [joint, e] of Object.entries(expected)) {
        const j = joint as (typeof G1_JOINTS)[number];
        const motor = g1Motor(j);
        expect(motor.armature).toBeCloseTo(e.armature, 15);
        expect(motor.stiffness).toBeCloseTo(e.stiffness, 11);
        expect(motor.damping).toBeCloseTo(e.damping, 12);
        expect(motor.effort).toBe(e.effort);
        expect(g1ActionScale(j)).toBeCloseTo(e.scale, 14);
        // …and the model carries them exactly.
        const a = sim.actuatorId(joint);
        const dof = 6 + G1_JOINTS.indexOf(j);
        expect(m.dof_armature[dof]).toBe(motor.armature);
        expect(m.actuator_gainprm[10 * a]).toBe(motor.stiffness);
        expect(m.actuator_biasprm[10 * a + 1]).toBe(-motor.stiffness);
        expect(m.actuator_biasprm[10 * a + 2]).toBe(-motor.damping);
        expect([m.actuator_forcerange[2 * a], m.actuator_forcerange[2 * a + 1]]).toEqual([-e.effort, e.effort]);
        expect(m.actuator_ctrllimited[a]).toBe(0); // targets past a joint's limit still push (mjlab)
      }
    });
  });

  it("takes a walking brain with mjlab's inputs and outputs; a brain that outputs 0 holds the standing pose", () => {
    withSim(compileHumanoid("g1"), (sim) => {
      const bound = bindPolicy(sim, G1_MJLAB_IO, ZERO);
      if (!bound.ok) throw new Error(bound.errors.join(" "));
      const x = bound.binding.observe(sim, new Float64Array(29));
      expect(x.length).toBe(99);
      // Joint angles are read from the standing pose (mjlab's joint_pos_rel): all 0 at the start.
      expect(Array.from(x.subarray(9, 38))).toEqual(new Array(29).fill(0));
      expect(Array.from(x.subarray(0, 9)).map((v) => Math.round(v * 1e9) / 1e9 + 0)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, -1]);
      expect(Array.from(x.subarray(96, 99))).toEqual([0, 0, 0]); // no steering given
      sim.advance(0.3);
      const later = bound.binding.observe(sim, new Float64Array(29));
      const stand = g1StandAngles();
      for (let i = 0; i < 29; i++) expect(later[9 + i]).toBe(sim.data.qpos[7 + i]! - stand[i]!);
      for (let i = 0; i < 29; i++) expect(later[38 + i]).toBe(sim.data.qvel[6 + i]!);
      sim.data.ctrl.fill(0);
      expect(bound.binding.act(sim, new Float64Array(29))).toBe(true);
      expect(Array.from(sim.data.ctrl)).toEqual(g1StandAngles());
      // Letting go (a brain that failed) holds the standing pose, not straight legs.
      bound.binding.act(sim, new Float64Array(29).fill(1));
      bound.binding.release(sim);
      expect(Array.from(sim.data.ctrl)).toEqual(g1StandAngles());
    });
  });

  it("puts the steering command and the previous output where mjlab's brains read them", () => {
    withSim(compileHumanoid("g1"), (sim) => {
      const bound = bindPolicy(sim, G1_MJLAB_IO, ZERO, () => ({ forward: 1, turn: 1 }));
      if (!bound.ok) throw new Error(bound.errors.join(" "));
      const prev = Float64Array.from({ length: 29 }, (_, i) => i + 1);
      const x = bound.binding.observe(sim, prev);
      expect(Array.from(x.subarray(67, 96))).toEqual(Array.from(prev));
      // Forward 1 m/s, no sideways (the pad has none), turning left at mjlab's top 0.5 rad/s.
      expect(Array.from(x.subarray(96, 99))).toEqual([1, 0, 0.5]);
    });
  });

  it("the browser check's inputs and brain are exercised for real (non-zero brain, steering, previous output)", () => {
    const r = humanoidCheck(mj, 2);
    expect(r.observation.length).toBe(99);
    expect(r.observation.slice(96)).toEqual([0.5, 0, -0.5]);
    expect(r.observation.slice(67, 70)).toEqual([-1.4, -1.3, -1.2]);
    expect(r.observation.slice(9, 38).some((v) => v !== 0)).toBe(true); // it has moved off the standing pose
    expect(r.trial).not.toBeNull();
    expect(r.trial!.instabilities).toBe(0);
    expect(r.trial!.error).toBeNull();
  });

  it("runs 5 s with no brain without blowing up, falls over, and the walkway says so", () => {
    const xml = compileHumanoid("g1", { pose: WALK_START, world: WALKWAY.world });
    withSim(xml, (sim) => {
      const goal = new GoalTracker(WALKWAY);
      const view = { time: 0, body: (name: string) => { const b = sim.bodyId(name); return [0, 1, 2].map((i) => sim.data.xpos[3 * b + i]!) as [number, number, number]; } };
      let state = "running";
      for (let i = 0; i < 5 / sim.timestep && state === "running"; i++) {
        sim.step();
        view.time = sim.time;
        state = goal.update(view).state;
      }
      expect(sim.instabilityCount()).toBe(0);
      expect(sim.hasInvalidState()).toBe(false);
      expect(state).toBe("fail");
      expect(goal.status.message).toMatch(/fell over/);
      expect(rootZ(sim)).toBeLessThan(G1_STAND.height * 0.5);
    });
  });

  it("gives the same physics every run (golden hash after 2 s holding the pose)", () => {
    const run = () =>
      withSim(compileHumanoid("g1"), (sim) => {
        sim.advance(2);
        expect(sim.instabilityCount()).toBe(0);
        return hashSimState({ time: sim.time, qpos: sim.data.qpos, qvel: sim.data.qvel, ctrl: sim.data.ctrl });
      });
    const first = run();
    expect(run()).toBe(first);
    expect(first).toBe(GOLDEN_STAND_HASH);
    // The browser test compares the page with Node through this hook.
    expect(humanoidCheck(mj, 2).standHash).toBe(GOLDEN_STAND_HASH);
  });

  it("a headless trial on the walkway reports when a brain lets it fall (here, one that only holds the pose)", () => {
    const r = trialOnHumanoid(mj, ZERO, { forward: 1, turn: 0 }, 20);
    if (!r.ok) throw new Error(r.errors.join(" "));
    expect(r.trial.instabilities).toBe(0);
    expect(r.trial.error).toBeNull();
    expect(r.trial.fellAt).not.toBeNull();
    expect(r.trial.fellAt!).toBeLessThan(5);
    expect(r.trial.seconds).toBe(r.trial.fellAt);
    expect(r.trial.finishedAt).toBeNull();
  });

  it("a trial refuses a brain of the wrong shape, in plain words", () => {
    const small: Mlp = { layers: [{ inSize: 4, outSize: 2, weight: new Float64Array(8), bias: new Float64Array(2), activation: "linear" }] };
    const r = trialOnHumanoid(mj, small, { forward: 0, turn: 0 }, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/The brain takes 4 inputs, but its contract describes 99/);
  });

  it("Sim starts from a model's paya_start keyframe only (other keyframes in a loaded model are left alone)", () => {
    const model = (key: string) => `<mujoco><worldbody><body name="b" pos="0 0 1"><freejoint/><geom type="sphere" size="0.1"/></body></worldbody>
      <actuator><motor name="m" joint="j"/></actuator>
      <keyframe><key name="${key}" time="0" qpos="0 0 3 1 0 0 0"/></keyframe></mujoco>`.replace('<freejoint/>', '<freejoint/><body><joint name="j" type="slide"/><geom type="sphere" size="0.01"/></body>');
    withSim(model("paya_start").replace('qpos="0 0 3 1 0 0 0"', 'qpos="0 0 3 1 0 0 0 0.25" ctrl="0.5"'), (sim) => {
      expect(sim.data.qpos[2]).toBe(3);
      expect(sim.data.ctrl[0]).toBe(0.5);
      sim.advance(0.1);
      sim.reset();
      expect(sim.data.qpos[2]).toBe(3);
      expect(sim.data.qpos[7]).toBe(0.25);
      expect(sim.data.ctrl[0]).toBe(0.5);
    });
    withSim(model("home").replace('qpos="0 0 3 1 0 0 0"', 'qpos="0 0 3 1 0 0 0 0.25"'), (sim) => {
      expect(sim.startKey()).toBe(-1);
      expect(sim.data.qpos[2]).toBe(1); // MuJoCo's own rest pose, as before
    });
  });

  it("qpos_rel on a robot without a starting keyframe reads joints from its rest pose, and refuses a range it doesn't have", () => {
    const xml = `<mujoco><worldbody><body name="${ROBOT_BODY}" pos="0 0 0.5"><freejoint name="${ROBOT_BODY}"/><geom type="sphere" size="0.1"/></body></worldbody><actuator><motor name="m" joint="${ROBOT_BODY}"/></actuator></mujoco>`;
    withSim(xml, (sim) => {
      const io: PolicyIO = { observation: [{ source: "qpos_rel:0-2", size: 3 }], action: { actuators: ["m"], scale: [1] }, controlHz: 50 };
      const mlp: Mlp = { layers: [{ inSize: 3, outSize: 1, weight: new Float64Array(3), bias: new Float64Array(1), activation: "linear" }] };
      const bound = bindPolicy(sim, io, mlp);
      if (!bound.ok) throw new Error(bound.errors.join(" "));
      sim.advance(0.2); // falling
      const x = bound.binding.observe(sim, new Float64Array(1));
      expect(x[2]).toBe(sim.data.qpos[2]! - 0.5);
      expect(x[2]).toBeLessThan(0);
      const bad = bindPolicy(sim, { ...io, observation: [{ source: "qpos_rel:5-7", size: 3 }] }, mlp);
      expect(bad.ok).toBe(false);
      if (!bad.ok) expect(bad.errors[0]).toMatch(/joint positions 5–7 \(qpos_rel\), but this robot only has 7/);
    });
  });

  it("refuses a humanoid it doesn't know", () => {
    expect(() => compileHumanoid("atlas" as "g1")).toThrow(/no humanoid called "atlas"/);
  });
});

/** `hashSimState` after 2 s of the G1 holding its standing pose with no brain, in Node (MuJoCo 3.17.0). */
const GOLDEN_STAND_HASH = "f6ece56d1b369b824833c43aad9baa91ca9b01d0421b9f24151e25bb1769f3e2";
