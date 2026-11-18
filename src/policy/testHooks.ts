/**
 * Test hooks for the policy runner (`window.__paiSim.policyParse` /
 * `policyRollout` / `policyClaim`), loaded on demand so the page doesn't carry the runner
 * until something uses it. They let the browser tests check that a rollout
 * in Chromium or WebKit gives the same trace hash as Node (A4), through the
 * same worker the app parses brain files with. Browser only.
 */
import { findEnv } from "../envs";
import type { Mujoco } from "../physics/engine";
import { templateSpec } from "../robot/templates";
import type { PolicyIO, WeightFormat } from "../share/link";
import { measureClaim } from "./claim";
import { parsePolicyInWorker } from "./parse";
import { rollout } from "./rollout";

export interface PolicyRolloutRequest {
  bytes: number[];
  format: WeightFormat;
  io: PolicyIO;
  template: string;
  env: string;
  seeds: number[];
  seconds: number;
}

export interface PolicyRolloutReply {
  error: string | null;
  runs: { seed: number; traceHash: string; steps: number; instabilities: number; final: [number, number, number] }[];
}

/** Parse a brain file in the worker: its layer sizes, or the refusal. `padTo` pads it with zeros (to test the size limit without sending megabytes). */
export async function policyParse(bytes: number[], format: WeightFormat, name: string, padTo = 0): Promise<{ error: string | null; layers: [number, number, string][] }> {
  const buf = new Uint8Array(Math.max(bytes.length, padTo));
  buf.set(bytes);
  const r = await parsePolicyInWorker(buf, format, name);
  return r.ok ? { error: null, layers: r.mlp.layers.map((l) => [l.inSize, l.outSize, l.activation]) } : { error: r.error, layers: [] };
}

/** Parse in the worker, then roll out each seed in this page with the page's MuJoCo. */
export async function policyRollout(mj: Mujoco, req: PolicyRolloutRequest): Promise<PolicyRolloutReply> {
  const parsed = await parsePolicyInWorker(Uint8Array.from(req.bytes), req.format);
  if (!parsed.ok) return { error: parsed.error, runs: [] };
  const runs: PolicyRolloutReply["runs"] = [];
  for (const seed of req.seeds) {
    const r = rollout(mj, { spec: templateSpec(req.template), env: findEnv(req.env), mlp: parsed.mlp, io: req.io, seed, seconds: req.seconds, stopWhenDone: false });
    if (!r.ok) return { error: r.errors.join(" "), runs };
    const { traceHash, steps, instabilities, final } = r.result;
    runs.push({ seed, traceHash, steps, instabilities, final });
  }
  return { error: null, runs };
}

export type PolicyClaimRequest = Omit<PolicyRolloutRequest, "seconds">;

export interface PolicyClaimReply {
  error: string | null;
  score: number | null;
  traceHash: string;
  laps: { seed: number; lap: string; instabilities: number }[];
}

/** Parse in the worker, then measure the claim over the seeds (A5) with the page's MuJoCo. */
export async function policyClaim(mj: Mujoco, req: PolicyClaimRequest): Promise<PolicyClaimReply> {
  const parsed = await parsePolicyInWorker(Uint8Array.from(req.bytes), req.format);
  if (!parsed.ok) return { error: parsed.error, score: null, traceHash: "", laps: [] };
  const out = measureClaim(mj, { spec: templateSpec(req.template), env: findEnv(req.env), mlp: parsed.mlp, io: req.io, seeds: req.seeds });
  if (!out.ok) return { error: out.errors.join(" "), score: null, traceHash: "", laps: [] };
  const { score, traceHash, runs } = out.result;
  return { error: null, score, traceHash, laps: runs.map(({ seed, lap, instabilities }) => ({ seed, lap, instabilities })) };
}
