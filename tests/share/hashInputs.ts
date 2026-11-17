/**
 * Fixed inputs for the golden hashes (tests/share/golden-hashes.json).
 * Protected: changing an input or a hash changes what every shared policy
 * and claimed result refers to.
 */
import { hashPolicyRef, hashRobotSpec, hashSimState, sha256Hex } from "../../src/share/hash";
import type { RobotSpec } from "../../src/robot/spec";
import type { PolicyRef } from "../../src/share/link";

// Literal specs (not templateSpec()), so a template change can never move a golden hash.
const SCOUT: RobotSpec = { version: 1, name: "Scout", chassis: "chassis_small", wheels: "wheel_large", motor: "motor_fast", caster: "caster_ball", sensors: [], color: "#e8590c" };
const HAULER: RobotSpec = { version: 1, name: "Hauler", chassis: "chassis_large", wheels: "wheel_small", motor: "motor_strong", caster: "caster_ball", sensors: [], color: "#2f9e44" };
const SENSOR_BOT: RobotSpec = { version: 1, name: "Sensor bot", chassis: "chassis_medium", wheels: "wheel_small", motor: "motor_fast", caster: "caster_ball", sensors: ["distance", "line"], color: "#1c7ed6" };

const policy = (): PolicyRef => ({
  weights: {
    sha256: sha256Hex("paya golden weights"),
    url: "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567/policy.safetensors",
    format: "safetensors",
  },
  robot: hashRobotSpec(SENSOR_BOT),
  io: {
    observation: [
      { source: "sensor:line_left", size: 1 },
      { source: "sensor:line_right", size: 1 },
      { source: "qvel:0-5", size: 6 },
    ],
    normalization: { mean: [0.01, 0.01, 0, 0, 0, 0, 0, 0], std: [0.005, 0.005, 1, 1, 1, 0.5, 0.5, 0.5] },
    action: { actuators: ["left", "right"], scale: [1, 1], offset: [0, 0] },
    controlHz: 50,
  },
  license: "MIT",
  deterministic: true,
});

export const GOLDEN_INPUTS: Record<string, () => string> = {
  "bytes:empty": () => sha256Hex(new Uint8Array(0)),
  "bytes:paya": () => sha256Hex("payasam 🍮"),
  "robot:scout": () => hashRobotSpec(SCOUT),
  "robot:hauler": () => hashRobotSpec(HAULER),
  "robot:sensor-bot": () => hashRobotSpec(SENSOR_BOT),
  "robot:sensor-bot-line-only": () => hashRobotSpec({ ...SENSOR_BOT, sensors: ["line"] }),
  "policy:line-rover": () => hashPolicyRef(policy()),
  "policy:no-normalization": () => {
    const p = policy();
    delete p.io.normalization;
    p.deterministic = false;
    return hashPolicyRef(p);
  },
  "state:rest": () => hashSimState({ time: 0, qpos: [0, 0, 0.05, 1, 0, 0, 0], qvel: [0, 0, 0, 0, 0, 0] }),
  "state:moving": () =>
    hashSimState({
      time: 1.2340000000000009,
      qpos: [0.1 + 0.2, -0, 0.04999999999999999, 0.9999999999999998, 1e-17, -2.5e-300, 5e-324],
      qvel: [1 / 3, -2 / 3, 123456789.123, 0, 0, 1e21],
      act: [],
      ctrl: [12.5, -12.5],
    }),
};
