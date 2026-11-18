/**
 * Drives a robot with a policy through the same control tick as programs
 * (src/control/controller.ts): call `beforeStep()` before every physics
 * step; every `1 / controlHz` seconds of simulated time it reads the
 * observation, runs the network and sets the motors. It never waits (the
 * network runs in this thread, in microseconds), so it always returns true,
 * and the sim loop and goals work exactly as they do for programs.
 *
 * Also the trace hash: a SHA-256 over every physics step's full state, the
 * fingerprint a claimed result records and "Check it on this device"
 * compares. Pure: no DOM, no Three.js.
 */
import type { Sim } from "../physics/engine";
import { Sha256 } from "../share/hash";
import type { PolicyBinding } from "./io";
import { forward, type Mlp } from "./mlp";

export type PolicyState = "running" | "failed";

export const BAD_OUTPUT = "The robot's brain gave an unusable number (not a number, or infinitely big), so it was stopped.";

/** Physics steps per policy step: the whole number closest to `1 / controlHz / timestep`, at least 1. */
export function stepsPerPolicyTick(controlHz: number, timestep: number): number {
  return Math.max(1, Math.round(1 / controlHz / timestep));
}

export class PolicyDriver {
  private readonly stepsPerTick: number;
  private stepsToTick = 0;
  private prev: Float64Array;
  private last: Float64Array | null = null;
  private _ticks = 0;
  private _state: PolicyState = "running";
  private _error: string | null = null;

  constructor(
    private readonly sim: Sim,
    private readonly mlp: Mlp,
    private readonly binding: PolicyBinding,
    controlHz: number,
  ) {
    this.stepsPerTick = stepsPerPolicyTick(controlHz, sim.timestep);
    this.prev = new Float64Array(binding.outputSize);
  }

  get state(): PolicyState {
    return this._state;
  }

  get error(): string | null {
    return this._error;
  }

  /** Policy steps taken so far. */
  get ticks(): number {
    return this._ticks;
  }

  /** The network's last raw output (zeros before the first tick). */
  get lastOutput(): Float64Array {
    return Float64Array.from(this.prev);
  }

  /** Call before every physics step. Always true: a policy never holds physics. */
  beforeStep(): boolean {
    if (this._state !== "running") return true;
    if (this.stepsToTick === 0) {
      const out = forward(this.mlp, this.binding.observe(this.sim, this.prev));
      if (!this.binding.act(this.sim, out)) {
        this.fail(BAD_OUTPUT);
        return true;
      }
      this.prev = out;
      this.last = out;
      this._ticks++;
      this.stepsToTick = this.stepsPerTick;
    } else if (this.last) {
      // Hold the command between ticks, even if something else touched the controls.
      this.binding.act(this.sim, this.last);
    }
    this.stepsToTick--;
    return true;
  }

  private fail(message: string): void {
    this._state = "failed";
    this._error = message;
    this.binding.release(this.sim);
  }
}

/** Fixed bit pattern for NaN, so a NaN hashes the same whatever its payload. */
const NAN_BITS = [0x7ff80000, 0];

/**
 * SHA-256 over a run: a header (the format and the model's sizes), then for
 * every recorded step `time, qpos[nq], qvel[nv], ctrl[nu]` as little-endian
 * float64. Two runs hash the same only if every number is bit-identical.
 */
export class TraceHasher {
  private readonly sha = new Sha256();
  private buf: Uint8Array;
  private view: DataView;
  private _steps = 0;

  constructor(sim: Sim) {
    const { nq, nv, nu } = sim.model;
    this.sha.update(new TextEncoder().encode(`paya/trace v1 nq=${nq} nv=${nv} nu=${nu}\n`));
    this.buf = new Uint8Array(8 * (1 + nq + nv + nu));
    this.view = new DataView(this.buf.buffer);
  }

  get steps(): number {
    return this._steps;
  }

  /** Record the sim's current state (call after each physics step). */
  record(sim: Sim): void {
    if (this.digest !== null) throw new Error("TraceHasher: record after hex()");
    let at = 0;
    const put = (x: number) => {
      if (x !== x) {
        this.view.setUint32(at, NAN_BITS[1]!, true);
        this.view.setUint32(at + 4, NAN_BITS[0]!, true);
      } else this.view.setFloat64(at, x, true);
      at += 8;
    };
    put(sim.data.time);
    for (const arr of [sim.data.qpos, sim.data.qvel, sim.data.ctrl]) for (let i = 0; i < arr.length; i++) put(arr[i]!);
    this.sha.update(this.buf);
    this._steps++;
  }

  private digest: string | null = null;

  /** The hash of everything recorded. Call it once recording is over (it can be read again; nothing more can be recorded). */
  hex(): string {
    return (this.digest ??= this.sha.hex());
  }
}
