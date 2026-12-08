/**
 * The page side of playing a shared robot's brain: download it (https only,
 * size-capped, SHA-256 checked before parsing: ./fetch.ts), then read it in
 * the worker (./parse.ts). Loaded on demand, so the page doesn't carry the
 * policy runner until someone taps "Watch it drive itself". Browser only.
 */
import type { PolicyRef, WeightFormat } from "../share/link";
import { ioDownloadError, MAX_IO_BYTES, readIoFile, type BrainAddress, type IoFile } from "./attach";
import { downloadCapped, fetchPolicyWeights, type FetchLike } from "./fetch";
import { POLICY_LIMITS } from "./limits";
import type { Mlp } from "./mlp";
import { parsePolicyInWorker } from "./parse";

export { startLivePolicy, type LivePolicy } from "./live";
export { checkOnDevice } from "./check";
export { checkOutcome, uncheckableClaim, unstandardClaim, watchReason } from "./verify";

export type BrainResult = { ok: true; mlp: Mlp } | { ok: false; error: string };

/** Download, check and read a recipe's brain file. Never rejects. */
export async function loadSharedBrain(policy: PolicyRef, signal?: AbortSignal): Promise<BrainResult> {
  const got = await fetchPolicyWeights(policy, ((url, init) => fetch(url, init)) as FetchLike, signal);
  if (!got.ok) return got;
  const parsed = await parsePolicyInWorker(got.bytes, policy.weights.format, policy.weights.url);
  return parsed.ok ? { ok: true, mlp: parsed.mlp } : { ok: false, error: parsed.error };
}

export type BrainFiles = { ok: true; bytes: Uint8Array; format: WeightFormat; mlp: Mlp; ioFile: IoFile } | { ok: false; error: string };

/**
 * A6 box 1: download a brain someone pasted the address of (the weights and
 * the io.json beside them, each size-capped), then read the weights in the
 * worker. Never rejects.
 */
export async function loadBrainFromAddress(addr: BrainAddress, signal?: AbortSignal): Promise<BrainFiles> {
  const fetcher = ((url, init) => fetch(url, init)) as FetchLike;
  const [weights, io] = await Promise.all([
    downloadCapped(addr.weightsUrl, fetcher, POLICY_LIMITS.maxFileBytes, signal),
    downloadCapped(addr.ioUrl, fetcher, MAX_IO_BYTES, signal),
  ]);
  if (!weights.ok) return weights;
  if (!io.ok) return { ok: false, error: ioDownloadError(io.error, signal?.aborted ?? false) };
  return readBrainFiles(weights.bytes, addr.format, addr.weightsUrl, io.bytes);
}

/** Read a brain from its bytes and its io.json's (picked files or downloads). Never rejects. */
export async function readBrainFiles(bytes: Uint8Array, format: WeightFormat, name: string, ioBytes: Uint8Array): Promise<BrainFiles> {
  const ioFile = readIoFile(ioBytes);
  if (!ioFile.ok) return ioFile;
  const parsed = await parsePolicyInWorker(bytes, format, name);
  return parsed.ok ? { ok: true, bytes, format, mlp: parsed.mlp, ioFile: ioFile.value } : { ok: false, error: parsed.error };
}

export { attachBrain, brainAddress, pickBrainFiles, BAD_IO_FILE, MAX_IO_BYTES } from "./attach";
export { bindPolicy } from "./io";
export { OTHER_BODY } from "./live";
export { POLICY_LIMITS, TOO_BIG } from "./limits";
export { canTimeIn, CLAIM_DROPPED, OWN_CLAIM_SEEDS, ownClaimForLink, ownClaimFrom, timingBody, TIMING_ONLY_LINE, TIMING_STOPPED } from "./ownClaim";
