/**
 * The page side of playing a shared robot's brain: download it (https only,
 * size-capped, SHA-256 checked before parsing: ./fetch.ts), then read it in
 * the worker (./parse.ts). Loaded on demand, so the page doesn't carry the
 * policy runner until someone taps "Watch it drive itself". Browser only.
 */
import type { PolicyRef } from "../share/link";
import { fetchPolicyWeights, type FetchLike } from "./fetch";
import type { Mlp } from "./mlp";
import { parsePolicyInWorker } from "./parse";

export { startLivePolicy, type LivePolicy } from "./live";
export { checkOnDevice } from "./check";
export { checkOutcome } from "./verify";

export type BrainResult = { ok: true; mlp: Mlp } | { ok: false; error: string };

/** Download, check and read a recipe's brain file. Never rejects. */
export async function loadSharedBrain(policy: PolicyRef, signal?: AbortSignal): Promise<BrainResult> {
  const got = await fetchPolicyWeights(policy, ((url, init) => fetch(url, init)) as FetchLike, signal);
  if (!got.ok) return got;
  const parsed = await parsePolicyInWorker(got.bytes, policy.weights.format, policy.weights.url);
  return parsed.ok ? { ok: true, mlp: parsed.mlp } : { ok: false, error: parsed.error };
}
