/**
 * A5: trains the Sensor bot to follow the line track, in Node on CPU, with
 * the site's own engine and policy runner (no Python, no GPU). Used by
 * scripts/train-line-policy.mjs.
 *
 * Method: evolution strategies (OpenAI-ES: antithetic Gaussian
 * perturbations of every weight, rank-shaped fitness, Adam steps) over a
 * small MLP. Everything random comes from one integer PRNG (mulberry32)
 * seeded by `--seed`, Gaussians are Irwin–Hall sums of uniforms (no
 * `Math.log` / `Math.cos`), and candidates are evaluated with float32
 * weights, exactly as they'll be written. So the same seed trains the same
 * network, number for number.
 *
 * The claimed result is measured with src/policy/claim.ts on the weights
 * re-read from the written file, never the in-memory network.
 */
import { envScene, simView, type Environment } from "../src/envs";
import { LINE_TRACK } from "../src/envs/line";
import { loadEngine, Sim, type Mujoco } from "../src/physics/engine";
import { measureClaim, type ClaimRun } from "../src/policy/claim";
import { PolicyDriver } from "../src/policy/driver";
import { bindPolicy } from "../src/policy/io";
import { loadPolicyWeights } from "../src/policy/load";
import { parameterCount, type Activation, type Mlp } from "../src/policy/mlp";
import { seedPose } from "../src/policy/rollout";
import { writeSafetensors } from "../src/policy/safetensors";
import { lineLapWatcher } from "../src/policy/score";
import { ROBOT_BODY } from "../src/robot/compile";
import { templateSpec } from "../src/robot/templates";
import { CLAIM_SCORES } from "../src/policy/score";
import { hashRobotSpec, sha256Hex } from "../src/share/hash";
import type { ClaimedResult, PolicyIO, PolicyRef } from "../src/share/link";

export const TEMPLATE = "sensor-bot";
export const ENV: Environment = LINE_TRACK;
/** The seeds the claim is measured over (and A6 re-runs). */
export const CLAIM_SEEDS: number[] = [...CLAIM_SCORES.line!.seeds];
export const LICENSE = "MIT";
/** Where the checked-in files live (also the layout of the Hugging Face repo). */
export const FILES = {
  weights: "model.safetensors",
  io: "io.json",
  claim: "claim.json",
  policy: "policy.json",
} as const;

/** What the brain reads and drives: both line probes and its last command → both wheels. */
export const IO: PolicyIO = {
  observation: [
    { source: "sensor:line_left", size: 1 },
    { source: "sensor:line_right", size: 1 },
    { source: "prev_action", size: 2 },
  ],
  // Probes read ~0.011 m over bare floor and less over the (raised) line.
  normalization: { mean: [0.009, 0.009, 0, 0], std: [0.002, 0.002, 1, 1] },
  // tanh output in [-1, 1] → wheel speed in [-10, 20] rad/s (motors clamp at ±20).
  action: { actuators: ["left", "right"], scale: [15, 15], offset: [5, 5] },
  controlHz: 50,
};

const LAYERS: [number, number, Activation][] = [
  [4, 12, "tanh"],
  [12, 2, "tanh"],
];

export interface TrainConfig {
  seed: number;
  generations: number;
  /** Antithetic pairs per generation (2× this many candidates). */
  pairs: number;
  /** Training rollouts per candidate (each from a fresh random start seed). */
  rolloutsPerCandidate: number;
  sigma: number;
  learningRate: number;
  /** Simulated seconds per training rollout. */
  seconds: number;
  /** The last this-many networks compete on held-out start seeds for the final pick. */
  finalists: number;
  validationSeeds: number;
}

export const DEFAULT_CONFIG: TrainConfig = {
  seed: 5,
  generations: 60,
  pairs: 12,
  rolloutsPerCandidate: 2,
  sigma: 0.08,
  learningRate: 0.04,
  seconds: 20,
  finalists: 8,
  validationSeeds: 12,
};

/** mulberry32: integers only, so it's the same everywhere. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

/** Uniform in [0, 1) with 32 bits. */
const uniform = (next: () => number) => next() / 4294967296;
/** Approximately standard normal: Irwin–Hall sum of 12 uniforms, minus 6 (only + and -). */
function gauss(next: () => number): number {
  let s = 0;
  for (let i = 0; i < 12; i++) s += uniform(next);
  return s - 6;
}

const PARAMS = LAYERS.reduce((n, [i, o]) => n + i * o + o, 0);

/** Flat parameters → MLP, each rounded to float32 (what the file will hold). */
export function toMlp(theta: Float64Array): Mlp {
  let at = 0;
  const take = (n: number) => {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = Math.fround(theta[at++]!);
    return out;
  };
  return { layers: LAYERS.map(([inSize, outSize, activation]) => ({ inSize, outSize, activation, weight: take(inSize * outSize), bias: take(outSize) })) };
}

/** How far round the oval (radians, anticlockwise) the robot got, plus a bonus for a fast lap. Training only. */
function fitness(mj: Mujoco, mlp: Mlp, seed: number, seconds: number): number {
  const env: Environment = { ...ENV, start: seedPose(ENV.start, seed) };
  const built = envScene(env, templateSpec(TEMPLATE));
  if (!built.ok) throw new Error(built.errors.join(" "));
  const sim = new Sim(mj, built.xml);
  try {
    const bound = bindPolicy(sim, IO, mlp);
    if (!bound.ok) throw new Error(bound.errors.join(" "));
    const driver = new PolicyDriver(sim, mlp, bound.binding, IO.controlHz);
    const view = simView(sim);
    const watcher = lineLapWatcher();
    const steps = Math.round(seconds / sim.timestep);
    let [x, y] = view.body(ROBOT_BODY);
    let last = Math.atan2(y, x);
    let swept = 0;
    let best = 0;
    let bestAt = 0;
    for (let n = 1; n <= steps; n++) {
      driver.beforeStep();
      sim.step();
      [x, y] = view.body(ROBOT_BODY);
      const state = watcher.update(x, y);
      if (state === "lap") return 2 * Math.PI + (seconds - sim.time);
      if (state === "off" || driver.state === "failed" || sim.instabilityCount() > 0) break;
      const a = Math.atan2(y, x);
      let d = a - last;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      swept += d;
      last = a;
      if (swept > best + 0.05) {
        best = swept;
        bestAt = n;
      }
      // Stuck (no progress for 3 s): stop early, it won't get better.
      if (n - bestAt > 1500) break;
    }
    return best;
  } finally {
    sim.dispose();
  }
}

export interface TrainResult {
  mlp: Mlp;
  log: string[];
  seconds: number;
}

/** Train from a seed. Same config → same network. */
export async function train(config: TrainConfig = DEFAULT_CONFIG, say: (line: string) => void = () => {}): Promise<TrainResult> {
  const mj = await loadEngine();
  const t0 = performance.now();
  const next = prng(config.seed);
  const log: string[] = [];
  const theta = new Float64Array(PARAMS);
  // Small random start; the output biases start a little forward.
  for (let i = 0; i < PARAMS; i++) theta[i] = gauss(next) * 0.3;
  const m = new Float64Array(PARAMS);
  const v = new Float64Array(PARAMS);
  const b1 = 0.9;
  const b2 = 0.999;
  let b1t = 1;
  let b2t = 1;
  const finalists: Float64Array[] = [];
  for (let gen = 0; gen < config.generations; gen++) {
    const seeds = Array.from({ length: config.rolloutsPerCandidate }, () => 1000 + (next() % 1_000_000));
    const eps: Float64Array[] = [];
    const scores: number[] = [];
    const evalTheta = (t: Float64Array) => {
      const mlp = toMlp(t);
      let s = 0;
      for (const seed of seeds) s += fitness(mj, mlp, seed, config.seconds);
      return s / seeds.length;
    };
    for (let p = 0; p < config.pairs; p++) {
      const e = Float64Array.from({ length: PARAMS }, () => gauss(next));
      eps.push(e);
      const plus = theta.map((x, i) => x + config.sigma * e[i]!);
      const minus = theta.map((x, i) => x - config.sigma * e[i]!);
      scores.push(evalTheta(plus), evalTheta(minus));
    }
    // Centred ranks in [-0.5, 0.5] (ties broken by order, so it's deterministic).
    const order = scores.map((s, i) => [s, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const rank = new Float64Array(scores.length);
    order.forEach(([, i], r) => (rank[i] = r / (scores.length - 1) - 0.5));
    const grad = new Float64Array(PARAMS);
    for (let p = 0; p < config.pairs; p++) {
      const w = rank[2 * p]! - rank[2 * p + 1]!;
      const e = eps[p]!;
      for (let i = 0; i < PARAMS; i++) grad[i]! += (w * e[i]!) / (2 * config.pairs * config.sigma);
    }
    b1t *= b1;
    b2t *= b2;
    for (let i = 0; i < PARAMS; i++) {
      m[i] = b1 * m[i]! + (1 - b1) * grad[i]!;
      v[i] = b2 * v[i]! + (1 - b2) * grad[i]! * grad[i]!;
      const mh = m[i]! / (1 - b1t);
      const vh = v[i]! / (1 - b2t);
      theta[i]! += (config.learningRate * mh) / (Math.sqrt(vh) + 1e-8);
    }
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const centre = evalTheta(theta);
    const line = `gen ${String(gen + 1).padStart(3)}  mean ${mean.toFixed(3)}  best ${Math.max(...scores).toFixed(3)}  current ${centre.toFixed(3)}  (${((performance.now() - t0) / 1000).toFixed(0)} s)`;
    log.push(line);
    say(line);
    if (gen >= config.generations - config.finalists) finalists.push(Float64Array.from(theta));
  }
  // ES wanders a little at the end: keep whichever of the last few networks
  // does best on held-out start seeds (most laps, then fastest).
  const holdout = Array.from({ length: config.validationSeeds }, () => 1000 + (next() % 1_000_000));
  let best = finalists[finalists.length - 1]!;
  let bestScore = -Infinity;
  finalists.forEach((t, i) => {
    const mlp = toMlp(t);
    let s = 0;
    for (const seed of holdout) s += fitness(mj, mlp, seed, config.seconds);
    s /= holdout.length;
    const line = `finalist ${i + 1}/${finalists.length}: held-out ${s.toFixed(3)}`;
    log.push(line);
    say(line);
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  });
  return { mlp: toMlp(best), log, seconds: (performance.now() - t0) / 1000 };
}

export interface Bundle {
  weights: Uint8Array;
  io: PolicyIO;
  claim: ClaimedResult;
  policy: PolicyRef;
  run: ClaimRun;
}

/** Re-read written weights and measure the claim over `CLAIM_SEEDS`. Throws if any seed doesn't finish a clean lap. */
export async function evaluate(weights: Uint8Array, io: PolicyIO = IO, seeds: readonly number[] = CLAIM_SEEDS, mj?: Mujoco): Promise<{ run: ClaimRun; claim: ClaimedResult }> {
  const loaded = loadPolicyWeights(weights, "safetensors", FILES.weights);
  if (!loaded.ok) throw new Error(loaded.error);
  const engine = mj ?? (await loadEngine());
  const out = measureClaim(engine, { spec: templateSpec(TEMPLATE), env: ENV, mlp: loaded.mlp, io, seeds });
  if (!out.ok) throw new Error(out.errors.join(" "));
  const bad = out.result.runs.filter((r) => r.lap !== "lap" || r.instabilities !== 0 || r.error);
  if (bad.length || !out.result.claim) {
    throw new Error(`no claim: seeds ${bad.map((r) => `${r.seed} (${r.lap}${r.instabilities ? ", unstable" : ""}${r.error ? `, ${r.error}` : ""})`).join(", ")} didn't finish a clean lap`);
  }
  return { run: out.result, claim: out.result.claim };
}

/** The recipe's policy reference for these weights at `url` (a pinned Hugging Face revision once uploaded). */
export function policyRef(weights: Uint8Array, url: string): PolicyRef {
  return {
    weights: { sha256: sha256Hex(weights), url, format: "safetensors" },
    robot: hashRobotSpec(templateSpec(TEMPLATE)),
    io: IO,
    license: LICENSE,
    deterministic: true,
  };
}

/** Write the safetensors file for a trained network, with its training provenance. */
export function writeWeights(mlp: Mlp, config: TrainConfig): Uint8Array {
  return writeSafetensors(mlp, {
    "paya.name": "Sensor bot line follower",
    "paya.robot": hashRobotSpec(templateSpec(TEMPLATE)),
    "paya.env": ENV.id,
    "paya.license": LICENSE,
    "paya.train": JSON.stringify({ script: "scripts/train-line-policy.mjs", method: "openai-es", ...config }),
  });
}

export const parameters = () => parameterCount(toMlp(new Float64Array(PARAMS)));

/** The Hugging Face model card (README.md) for the upload. */
export function modelCard(weights: Uint8Array, claim: ClaimedResult, config: TrainConfig, trainSeconds: number | null): string {
  const sha = sha256Hex(weights);
  return `---
license: mit
library_name: paya-sim
tags:
  - robotics
  - mujoco
  - evolution-strategies
  - paya-sim
---

# Sensor bot line follower (Paya Sim)

A tiny policy (a "robot brain") for Paya Sim's
Sensor bot on the line track: it reads the two line probes under the robot's
nose and drives both wheels so the robot follows the line round the oval.

- **Network:** MLP ${LAYERS.map(([i]) => i).join(" → ")} → ${LAYERS[LAYERS.length - 1]![1]} (${LAYERS.map(([, , a]) => a).join(", ")}), ${PARAMS} float32 weights.
- **File:** \`${FILES.weights}\` (safetensors; layer layout in the \`paya.mlp\` metadata key). SHA-256 \`${sha}\`.
- **Inputs and outputs:** \`${FILES.io}\` (Paya Sim's policy I/O contract).
- **Robot:** Paya Sim's "Sensor bot" template (robot spec hash \`${hashRobotSpec(templateSpec(TEMPLATE))}\`).
- **License:** MIT.

## Claimed result

\`${FILES.claim}\`: average lap time **${claim.score.toFixed(3)} s** over seeds ${claim.seeds.join(", ")}
(every seed finishes a lap), trace hash \`${claim.traceHash}\`, measured with
MuJoCo ${claim.engine.mujoco} and policy runner \`${claim.engine.runner}\`.
Paya Sim runs this policy with fixed-order float64 arithmetic and its own
activation functions, so the run, and the trace hash, are the same on every
device. "Check it on this device" in Paya Sim re-runs the seeds and compares.

## How it was trained

Evolution strategies in Node.js on CPU, with Paya Sim's own physics and
policy runner (\`scripts/train-line-policy.mjs\`, no Python, no GPU):
${config.generations} generations of ${2 * config.pairs} candidates, ${config.rolloutsPerCandidate} rollouts of up to ${config.seconds} s each,
sigma ${config.sigma}, learning rate ${config.learningRate}, seed ${config.seed}${trainSeconds === null ? "" : ` (${Math.round(trainSeconds)} s on one CPU core)`}.
Of the last ${config.finalists} networks, the one that did best on ${config.validationSeeds} held-out start seeds is kept.
Re-running the script with the same seed gives the same file.

Check the file reproduces its claim: \`node scripts/train-line-policy.mjs --check\`.
`;
}
