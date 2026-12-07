/**
 * A policy's I/O contract (`PolicyIO`, from the recipe) bound to a running
 * robot: the observation builder turns sim state into the network's input
 * vector, and the action mapper turns its output into actuator commands.
 *
 * Observation sources (each `{ source, size }`, in order):
 * - `sensor:<name>`: a named MuJoCo sensor, all of its values (`size` must
 *   be the sensor's dimension), e.g. `sensor:line_left`;
 * - `qpos:<a>-<b>` / `qvel:<a>-<b>`: the robot's own joint positions /
 *   velocities `a`..`b` inclusive (`qpos:<a>` for one), e.g. `qvel:0-5`.
 *   Numbered from the robot's root (its free joint), so props in the
 *   environment (sumo's box) never shift them;
 * - `qpos_rel:<a>-<b>`: the same joint positions minus the robot's
 *   starting pose (the model's `paya_start` keyframe, e.g. the humanoid's
 *   standing pose; the model's rest pose if it has none). Walking brains
 *   read their joints this way (mjlab's `joint_pos_rel`);
 * - `prev_action`: the network's previous raw output (zeros at the start);
 * - `time`: simulated seconds since the run started;
 * - `command` (1 to 3 numbers): the steering command, in the fixed order
 *   forward speed, sideways speed, turning speed (left positive), the first
 *   `size` of them. It comes from the caller's `steer()` (the drive pad
 *   when a person steers; in claims and checks, the world's fixed command,
 *   `claimCommand()` in score.ts: zeros on the line track), scaled by
 *   the contract's `command.max` (1 per axis by default). The pad has no
 *   sideways axis, so that one is always 0;
 * - `phase:<period>` (2 numbers): a gait clock, `[sin 2πφ, cos 2πφ]` with
 *   φ = simulated time / period (seconds, 0.05 to 60), from the fixed
 *   `fsincos2pi` (fmath.ts) so every browser reads the same bits.
 *
 * Then `(x - mean) / std` if the contract has normalisation. Actions:
 * `ctrl[actuators[i]] = out[i] * scale[i] + offset[i]` (MuJoCo clamps to
 * the actuator's control range). Pure: reads and writes the Sim's arrays,
 * no DOM, no Three.js.
 */
import type { Sim } from "../physics/engine";
import { ROBOT_BODY } from "../robot/compile";
import type { PolicyIO } from "../share/link";
import { fsincos2pi } from "./fmath";
import { inputSize, outputSize, type Mlp } from "./mlp";

export const OBSERVATION_SOURCES = ["sensor:<name>", "qpos:<a>-<b>", "qpos_rel:<a>-<b>", "qvel:<a>-<b>", "prev_action", "time", "command", "phase:<seconds>"] as const;

/** Steering from a person: forward and turn (left positive), each -1 to 1 (the drive pad's `DriveCommand`). */
export interface Steering {
  forward: number;
  turn: number;
}

/** Where a running brain's steering command comes from; null or leaving it out means no steering (zeros). */
export type SteerSource = (() => Steering) | null | undefined;

/** Shortest and longest gait clock period, in seconds. */
export const PHASE_PERIOD = { min: 0.05, max: 60 } as const;

/** Whether a contract reads a steering command (so the drive pad steers it). */
export function readsCommand(io: PolicyIO): boolean {
  return io.observation.some((o) => o.source === "command");
}

/** `x` limited to -1..1; anything that isn't a number reads 0. */
function unit(x: number): number {
  if (!(x === x)) return 0;
  return x > 1 ? 1 : x < -1 ? -1 : x;
}

type Reader = (sim: Sim, prev: Float64Array, out: Float64Array, at: number) => void;

export interface PolicyBinding {
  inputSize: number;
  outputSize: number;
  /** The network's input vector for the sim's current state. */
  observe(sim: Sim, prevAction: Float64Array): Float64Array;
  /** Write one network output to the sim's controls. False (and nothing written) if any output isn't a finite number. */
  act(sim: Sim, out: Float64Array): boolean;
  /**
   * Let go of the motors the policy drives (only those): each gets the
   * command for an output of 0, its `offset` (0 when the contract has none,
   * so a wheel stops; a humanoid's servos hold the standing pose rather than
   * snapping to straight legs).
   */
  release(sim: Sim): void;
}

export type BindResult = { ok: true; binding: PolicyBinding } | { ok: false; errors: string[] };

/**
 * Check a contract against a robot and a network; bind them if everything
 * fits. `steer` feeds the `command` source (see above); it's read once per
 * policy step.
 */
export function bindPolicy(sim: Sim, io: PolicyIO, mlp: Mlp, steer?: SteerSource): BindResult {
  const errors: string[] = [];
  const readers: { read: Reader; size: number }[] = [];
  const nIn = inputSize(mlp);
  const nOut = outputSize(mlp);
  const sensors = sim.sensorNames();
  const actions = io.action.actuators.length;
  // The robot's joints start at its root free joint (named like its body);
  // a scene without one (a bundled model) counts from 0.
  const root = robotRoot(sim);

  for (const { source, size } of io.observation) {
    const range = /^(qpos|qpos_rel|qvel):(\d{1,5})(?:-(\d{1,5}))?$/.exec(source);
    if (source.startsWith("sensor:")) {
      const name = source.slice(7);
      const id = sensors.indexOf(name);
      if (name === "" || id < 0) {
        errors.push(`This robot has no sensor called "${name.slice(0, 40)}", which the brain reads.`);
        continue;
      }
      const dim = sim.model.sensor_dim[id]!;
      const adr = sim.model.sensor_adr[id]!;
      if (dim !== size) errors.push(`The sensor "${name.slice(0, 40)}" gives ${dim} number${dim === 1 ? "" : "s"}, but the brain expects ${size}.`);
      readers.push({ size, read: (s, _p, out, at) => { const d = s.data.sensordata; for (let i = 0; i < size; i++) out[at + i] = d[adr + i]!; } });
    } else if (range) {
      const kind = range[1] as "qpos" | "qpos_rel" | "qvel";
      const pos = kind !== "qvel";
      const a = Number(range[2]);
      const b = range[3] === undefined ? a : Number(range[3]);
      const base = pos ? root.qpos : root.qvel;
      const limit = (pos ? sim.model.nq : sim.model.nv) - base;
      const what = pos ? "joint positions" : "joint speeds";
      if (b < a || b >= limit) errors.push(`The brain reads ${what} ${a}–${b} (${kind}), but this robot only has ${limit} (numbered 0–${limit - 1}).`);
      else if (b - a + 1 !== size) errors.push(`"${source}" is ${b - a + 1} numbers, but the brain's contract says ${size}.`);
      if (kind === "qpos_rel") {
        const start = startPose(sim);
        readers.push({ size, read: (s, _p, out, at) => { const d = s.data.qpos; for (let i = 0; i < size; i++) out[at + i] = d[base + a + i]! - (start[base + a + i] ?? 0); } });
      } else {
        readers.push({ size, read: (s, _p, out, at) => { const d = kind === "qpos" ? s.data.qpos : s.data.qvel; for (let i = 0; i < size; i++) out[at + i] = d[base + a + i]!; } });
      }
    } else if (source === "prev_action") {
      if (size !== actions) errors.push(`"prev_action" is ${actions} numbers (one per motor), but the brain's contract says ${size}.`);
      readers.push({ size, read: (_s, prev, out, at) => { for (let i = 0; i < size; i++) out[at + i] = prev[i] ?? 0; } });
    } else if (source === "time") {
      if (size !== 1) errors.push(`"time" is 1 number, but the brain's contract says ${size}.`);
      readers.push({ size, read: (s, _p, out, at) => { out[at] = s.data.time; } });
    } else if (source === "command") {
      const max = io.command?.max ?? [1, 1, 1];
      if (size < 1 || size > 3) errors.push(`"command" is 1 to 3 numbers (forward, sideways, turning speed), but the brain's contract says ${size}.`);
      else if (io.command && max.length !== size) errors.push(`The brain reads ${size} steering number${size === 1 ? "" : "s"}, but its contract gives a top speed for ${max.length}.`);
      readers.push({
        size,
        read: (_s, _p, out, at) => {
          const st = steer ? steer() : null;
          const axes = [st ? unit(st.forward) : 0, 0, st ? unit(st.turn) : 0];
          // `+ 0`: a still pad reads +0, never -0 (bit-identical inputs).
          for (let i = 0; i < size; i++) out[at + i] = axes[i]! * (max[i] ?? 1) + 0;
        },
      });
    } else if (source.startsWith("phase:")) {
      const text = source.slice(6);
      const period = /^\d{1,2}(\.\d{1,6})?$/.test(text) ? Number(text) : NaN;
      if (!(period >= PHASE_PERIOD.min && period <= PHASE_PERIOD.max)) errors.push(`"${source.slice(0, 40)}" needs a period in seconds from ${PHASE_PERIOD.min} to ${PHASE_PERIOD.max}, like "phase:0.8".`);
      else if (size !== 2) errors.push(`"${source}" is 2 numbers (a sine and a cosine), but the brain's contract says ${size}.`);
      readers.push({
        size,
        read: (s, _p, out, at) => {
          const [sin, cos] = fsincos2pi(s.data.time / period);
          out[at] = sin;
          out[at + 1] = cos;
        },
      });
    } else {
      errors.push(`The brain wants to read "${source.slice(0, 40)}", which we don't know how to provide. We provide: ${OBSERVATION_SOURCES.join(", ")}.`);
    }
  }

  const total = io.observation.reduce((n, o) => n + o.size, 0);
  if (total !== nIn) errors.push(`The brain takes ${nIn} inputs, but its contract describes ${total}.`);
  const norm = io.normalization;
  if (norm && (norm.mean.length !== total || norm.std.length !== total || !norm.std.every((s) => s > 0 && Number.isFinite(s)) || !norm.mean.every(Number.isFinite))) {
    errors.push("The brain's input scaling (normalisation) doesn't match its inputs.");
  }
  if (norm && mlp.input?.length) errors.push("This brain's file already scales its inputs, so its contract mustn't scale them again: remove \"normalization\" from the contract.");

  const ids = io.action.actuators.map((name) => sim.actuatorId(name));
  io.action.actuators.forEach((name, i) => {
    if (ids[i]! < 0) errors.push(`This robot has no motor called "${name.slice(0, 40)}", which the brain drives.`);
  });
  if (actions !== nOut) errors.push(`The brain gives ${nOut} outputs, but its contract drives ${actions} motors.`);
  const scale = io.action.scale;
  const offset = io.action.offset ?? new Array<number>(actions).fill(0);
  if (scale.length !== actions || offset.length !== actions || !scale.every(Number.isFinite) || !offset.every(Number.isFinite)) errors.push("The brain's output scaling doesn't match its motors.");
  if (io.command && !readsCommand(io)) errors.push("The brain's contract gives steering top speeds, but the brain doesn't read a steering command.");
  if (errors.length) return { ok: false, errors };

  const binding: PolicyBinding = {
    inputSize: total,
    outputSize: nOut,
    observe(s, prev) {
      const x = new Float64Array(total);
      let at = 0;
      for (const r of readers) {
        r.read(s, prev, x, at);
        at += r.size;
      }
      if (norm) for (let i = 0; i < total; i++) x[i] = (x[i]! - norm.mean[i]!) / norm.std[i]!;
      return x;
    },
    release(s) {
      const ctrl = s.data.ctrl;
      for (let i = 0; i < actions; i++) ctrl[ids[i]!] = offset[i]!;
    },
    act(s, out) {
      if (out.length !== actions || !out.every(Number.isFinite)) return false;
      const ctrl = s.data.ctrl;
      for (let i = 0; i < actions; i++) ctrl[ids[i]!] = out[i]! * scale[i]! + offset[i]!;
      return true;
    },
  };
  return { ok: true, binding };
}

/** The model's starting joint positions (as `Sim` starts it): its `paya_start` keyframe, or its rest pose `qpos0`. Copied once at bind time. */
function startPose(sim: Sim): Float64Array {
  const m = sim.model;
  const key = sim.startKey();
  const src = (key >= 0 ? m.key_qpos : m.qpos0) as ArrayLike<number>;
  const at = key >= 0 ? key * m.nq : 0;
  return Float64Array.from({ length: m.nq }, (_, i) => src[at + i]!);
}

/** Where the robot's own joints start in qpos / qvel: its root free joint, or 0 when there isn't one. */
function robotRoot(sim: Sim): { qpos: number; qvel: number } {
  const m = sim.model;
  for (let j = 0; j < m.njnt; j++) {
    if (m.jnt_type[j] === 0 /* free */ && sim.bodyId(ROBOT_BODY) === m.jnt_bodyid[j]) return { qpos: m.jnt_qposadr[j]!, qvel: m.jnt_dofadr[j]! };
  }
  return { qpos: 0, qvel: 0 };
}
