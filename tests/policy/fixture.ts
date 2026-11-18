/**
 * The A4 fixture policy: a small MLP with every supported activation, for
 * the Sensor bot (line sensors, distance sensor, its previous action → two
 * wheel speeds). Its weights are made from a fixed integer PRNG and rounded
 * to float32, so the safetensors and ONNX files hold exactly the same
 * numbers. It isn't trained (A5 trains the real one): it only has to drive
 * the robot somewhere, the same way on every device.
 *
 * Files (written by `node scripts/policy-fixtures.mjs`, PROTECTED once
 * checked in): tests/fixtures/policies/fixture.{safetensors,onnx,io.json},
 * plus the golden data in tests/policy/golden.json.
 */
import type { Activation, Mlp } from "../../src/policy/mlp";
import type { PolicyIO } from "../../src/share/link";

const SIZES: [number, number, Activation][] = [
  [5, 16, "tanh"],
  [16, 12, "elu"],
  [12, 8, "relu"],
  [8, 6, "sigmoid"],
  [6, 2, "linear"],
];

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

/** The fixture network, with float32-exact weights in [-1, 1) (multiples of 2^-12, so no rounding anywhere). */
export function fixtureMlp(): Mlp {
  const next = prng(2026);
  const num = () => ((next() % 8192) - 4096) / 4096;
  return {
    layers: SIZES.map(([inSize, outSize, activation]) => ({
      inSize,
      outSize,
      weight: Float64Array.from({ length: inSize * outSize }, num),
      bias: Float64Array.from({ length: outSize }, () => num() / 4),
      activation,
    })),
  };
}

/** How the fixture reads the Sensor bot and drives its wheels. */
export const FIXTURE_IO: PolicyIO = {
  observation: [
    { source: "sensor:line_left", size: 1 },
    { source: "sensor:line_right", size: 1 },
    { source: "sensor:distance", size: 1 },
    { source: "prev_action", size: 2 },
  ],
  normalization: { mean: [0.01, 0.01, 0.5, 0, 0], std: [0.01, 0.01, 0.5, 1, 1] },
  action: { actuators: ["left", "right"], scale: [12, 12], offset: [6, 6] },
  controlHz: 50,
};

/** Inputs for the golden output vectors: ordinary values, zeros, and large ones that saturate. */
export const GOLDEN_INPUTS: number[][] = [
  [0, 0, 0, 0, 0],
  [0.25, -0.5, 1, 0.125, -1],
  [3, -3, 2.5, -2.5, 0.5],
  [-40, 40, 100, -100, 7],
  [1e-9, -1e-9, 1e-12, 0, 2e-300],
];

/** Points for the golden activation values (bit patterns), incl. both ends of every branch. */
export const ACTIVATION_POINTS: number[] = [
  -800, -745.2, -745, -100, -40.5, -40, -25, -20.5, -20, -19, -5, -1, -0.5, -0.36, -0.35, -0.1, -1e-5, -1e-300, 0,
  1e-300, 1e-5, 0.1, 0.35, 0.36, 0.5, 1, 2, 5, 10, 19, 20, 20.5, 25, 100, 700, 709.78, 710,
];
