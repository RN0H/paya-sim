/**
 * #45: words for the 3D view (src/ui/sceneWords.ts). Screen-reader users hear
 * where the robot is and what a drive did, in plain words relative to where
 * the robot started. The stop announcement is also checked on a real rover
 * driven in MuJoCo, so "forward" really is forward.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { HELLO_XML } from "../../src/scenes/hello";
import { ROBOT_BODY } from "../../src/robot/compile";
import { wheelSpeeds } from "../../src/app/drive";
import {
  describeMove,
  describeScene,
  distanceWords,
  MoveWatcher,
  relativeMove,
  viewLabel,
  whereWords,
  yawOf,
  type FloorPose,
} from "../../src/ui/sceneWords";

const deg = (d: number) => (d * Math.PI) / 180;
const at = (x: number, y: number, yawDeg = 0): FloorPose => ({ x, y, yaw: deg(yawDeg) });

describe("distances and directions", () => {
  it("says centimetres below a metre and one decimal above", () => {
    expect(distanceWords(0.37)).toBe("37 cm");
    expect(distanceWords(0.999)).toBe("1.0 m");
    expect(distanceWords(1.44)).toBe("1.4 m");
    expect(distanceWords(12.06)).toBe("12.1 m");
  });

  it("reads heading from a MuJoCo quaternion", () => {
    const half = deg(90) / 2;
    expect(yawOf(Math.cos(half), 0, 0, Math.sin(half))).toBeCloseTo(deg(90), 9);
    expect(yawOf(1, 0, 0, 0)).toBe(0);
  });

  it("measures a move in the robot's own frame, not the world's", () => {
    // Facing +y (90° left of +x): going to +y is "ahead", going to -x is "left".
    const m = relativeMove(at(0, 0, 90), at(-1, 2, 120));
    expect(m.ahead).toBeCloseTo(2, 9);
    expect(m.left).toBeCloseTo(1, 9);
    expect(m.turn).toBeCloseTo(deg(30), 9);
  });

  it("describes a drive", () => {
    expect(describeMove(at(0, 0), at(1.4, 0.05))).toBe("Stopped. Moved 1.4 m forward.");
    expect(describeMove(at(0, 0), at(-0.4, 0))).toBe("Stopped. Moved 40 cm back.");
    expect(describeMove(at(0, 0), at(0.5, 0.5, 35))).toBe("Stopped. Moved 71 cm forward and to the left and turned 35 degrees left.");
    expect(describeMove(at(0, 0), at(0.1, -1))).toBe("Stopped. Moved 1.0 m to the right.");
    expect(describeMove(at(1, 1, 10), at(1, 1, -80))).toBe("Stopped. It turned 90 degrees right on the spot.");
    expect(describeMove(at(0, 0, 170), at(0, 0, -10))).toBe("Stopped. It turned around on the spot.");
    expect(describeMove(at(0, 0), at(0.03, 0, 3))).toBe("Stopped. It didn't move.");
    expect(describeMove(at(0, 0), at(0.6, 0), true)).toBe("Still moving. So far it moved 60 cm forward.");
  });

  it("wraps turns the short way round", () => {
    // From 170° to -170° is 20° left, not 340° right.
    expect(describeMove(at(0, 0, 170), at(0, 0, -170))).toBe("Stopped. It turned 20 degrees left on the spot.");
  });

  it("says where the robot is compared with its start", () => {
    expect(whereWords(at(0, 0), at(0, 0))).toBe("at its starting spot, facing the way it started");
    expect(whereWords(at(0, 0), at(2, 0))).toBe("2.0 m ahead of where it started, facing the way it started");
    expect(whereWords(at(0, 0), at(-0.3, 0, 180))).toBe("30 cm behind where it started, turned around");
    expect(whereWords(at(0, 0), at(0, 0.5, 90))).toBe("50 cm to the left of where it started, turned 90 degrees left");
    expect(whereWords(at(0, 0), at(1, -1))).toBe("1.4 m from where it started, ahead and to the right, facing the way it started");
  });
});

describe("the view's label and the scene description", () => {
  it("names the robot and where it is", () => {
    expect(viewLabel({ name: "Scout", start: at(0, 0), now: at(1.2, 0) })).toBe("3D view: Scout, 1.2 m ahead of where it started, facing the way it started");
    expect(viewLabel({ name: "Robot arm", start: null, now: null })).toBe("3D view: Robot arm");
  });

  it("says how to drive, or what the challenge is", () => {
    const keys = "Drive it with the arrow keys or the drive buttons.";
    expect(describeScene({ name: "Scout", start: at(0, 0), now: at(0, 0), howTo: keys })).toBe(
      "Scout is at its starting spot, facing the way it started. Drive it with the arrow keys or the drive buttons.",
    );
    expect(describeScene({ name: "Scout", start: at(0, 0), now: at(0, 0), howTo: "A program is driving it." })).toBe(
      "Scout is at its starting spot, facing the way it started. A program is driving it.",
    );
    expect(describeScene({ name: "Reaching arm", start: null, now: null, howTo: "Drag a finger to move the arm's hand." })).toBe(
      "Reaching arm. Drag a finger to move the arm's hand.",
    );
    expect(describeScene({ name: "Scout", start: at(0, 0), now: at(1, 0), challenge: { name: "Follow the line", goal: "Follow the line to the end." } })).toBe(
      "Scout is 1.0 m ahead of where it started, facing the way it started. Challenge: Follow the line. Follow the line to the end.",
    );
    expect(describeScene({ name: "Pole on a cart", start: null, now: null })).toBe("Pole on a cart. There's no robot to drive in this scene.");
  });

  it("uses no robotics jargon or coordinates", () => {
    const all = [
      describeScene({ name: "Scout", start: at(0, 0), now: at(1, -2, 45) }),
      viewLabel({ name: "Scout", start: at(0, 0), now: at(-1, 2, -45) }),
      describeMove(at(0, 0), at(0.3, 0.3, 60)),
    ].join(" ");
    expect(all).not.toMatch(/\b(yaw|heading|pose|quaternion|radians?|x|y|z|axis|odometry)\b/i);
  });
});

describe("MoveWatcher: one sentence after each drive", () => {
  it("speaks once when the robot settles after the driver lets go", () => {
    const w = new MoveWatcher();
    const said: string[] = [];
    const feed = (t: number, p: FloorPose, driving: boolean) => {
      const s = w.update(t, p, driving);
      if (s) said.push(s);
    };
    feed(0, at(0, 0), false);
    expect(w.start).toEqual(at(0, 0));
    for (let i = 1; i <= 10; i++) feed(i * 0.1, at(i * 0.1, 0), true); // 1 m forward
    feed(1.1, at(1.05, 0), false); // coasting
    expect(said).toEqual([]);
    for (let i = 2; i <= 8; i++) feed(1 + i * 0.1, at(1.05, 0), false); // still
    expect(said).toEqual(["Stopped. Moved 1.1 m forward."]);
    for (let i = 0; i < 20; i++) feed(2 + i * 0.1, at(1.05, 0), false);
    expect(said, "says it once").toHaveLength(1);
  });

  it("is silent when nobody drives (a program or a brain driving alone)", () => {
    const w = new MoveWatcher();
    for (let i = 0; i < 100; i++) expect(w.update(i * 0.05, at(i * 0.05, 0), false)).toBeNull();
  });

  it("speaks anyway if the robot keeps rolling, after 3 s", () => {
    const w = new MoveWatcher();
    w.update(0, at(0, 0), true);
    w.update(0.1, at(0.1, 0), true);
    let said: string | null = null;
    let t = 0.1;
    while (!said && t < 10) {
      t += 0.1;
      said = w.update(t, at(t, 0), false); // a ramp: never stops
    }
    expect(t).toBeGreaterThanOrEqual(3.1 - 1e-9);
    expect(t).toBeLessThan(3.3);
    expect(said, "honest: it hasn't stopped").toMatch(/^Still moving\. So far it moved .* forward\.$/);
  });

  it("waits while paused, and starts over after a reset", () => {
    const w = new MoveWatcher();
    w.update(0, at(0, 0), true);
    w.update(0.5, at(0.5, 0), true);
    for (let i = 0; i < 50; i++) expect(w.update(0.5, at(0.5, 0), false), "paused: sim time doesn't move").toBeNull();
    // Reset: time goes back to 0 and the robot is back at its start. No stale sentence.
    expect(w.update(0, at(0, 0), false)).toBeNull();
    for (let i = 1; i < 20; i++) expect(w.update(i * 0.1, at(0, 0), false)).toBeNull();
    expect(w.start).toEqual(at(0, 0));
  });

  it("forgets the robot when the scene has none", () => {
    const w = new MoveWatcher();
    w.update(0, at(3, 4), false);
    expect(w.update(0.1, null, false)).toBeNull();
    expect(w.start).toBeNull();
  });
});

describe("on a real rover in MuJoCo", () => {
  let mj: Mujoco;
  let sim: Sim | null = null;
  beforeAll(async () => {
    mj = await loadEngine();
  });
  afterEach(() => {
    sim?.dispose();
    sim = null;
  });

  const poseOf = (s: Sim): FloorPose => {
    const id = s.bodyId(ROBOT_BODY);
    const p = s.data.xpos;
    const q = s.data.xquat;
    return { x: p[3 * id]!, y: p[3 * id + 1]!, yaw: yawOf(q[4 * id]!, q[4 * id + 1]!, q[4 * id + 2]!, q[4 * id + 3]!) };
  };

  /** Drive with the pad's command for `seconds`, let go, and return what the watcher says. */
  const drive = (cmd: { forward: number; turn: number }, seconds: number): string => {
    const s = (sim = new Sim(mj, HELLO_XML));
    const left = s.actuatorId("left");
    const right = s.actuatorId("right");
    expect(left).toBeGreaterThanOrEqual(0);
    const w = new MoveWatcher();
    w.update(s.time, poseOf(s), false);
    let said: string | null = null;
    while (s.time < 10 && !said) {
      const driving = s.time < seconds;
      const ws = driving ? wheelSpeeds(cmd, s.model.actuator_ctrlrange[2 * left + 1]!) : { left: 0, right: 0 };
      s.data.ctrl[left] = ws.left;
      s.data.ctrl[right] = ws.right;
      s.step();
      said = w.update(s.time, poseOf(s), driving);
    }
    expect(s.instabilityCount()).toBe(0);
    return said ?? "(nothing)";
  };

  it("forward on the pad is said as forward", () => {
    expect(drive({ forward: 1, turn: 0 }, 1)).toMatch(/^Stopped\. Moved \d+(\.\d)? (cm|m) forward\.$/);
  });

  it("reverse is said as back", () => {
    expect(drive({ forward: -1, turn: 0 }, 1)).toMatch(/^Stopped\. Moved \d+(\.\d)? (cm|m) back\.$/);
  });

  it("turning left on the spot is said as a left turn", () => {
    expect(drive({ forward: 0, turn: 1 }, 0.5)).toMatch(/^Stopped\. It (turned \d+ degrees left|turned around) on the spot\.$/);
  });
});
