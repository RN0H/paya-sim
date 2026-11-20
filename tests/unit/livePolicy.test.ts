/**
 * A4 "same control tick" + A3 replay: a policy driving the page's live sim
 * (LivePolicy, called before every physics step like a program) gives
 * exactly the headless rollout's trace hash, even after the scene has been
 * running for a while; a policy for another body is refused. And the brain
 * file download (fetchPolicyWeights): https only, no private addresses or
 * pickles, size-capped while streaming, and the SHA-256 is checked before
 * anything parses it. Node only, no network (a fake fetch).
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { envScene, findEnv } from "../../src/envs";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { DOWNLOAD_CANCELLED, DOWNLOAD_FAILED, fetchPolicyWeights, HASH_MISMATCH, isPrivateHost, NOT_HTTPS, PRIVATE_ADDRESS, weightsUrlProblem, type FetchLike } from "../../src/policy/fetch";
import { POLICY_LIMITS, TOO_BIG } from "../../src/policy/limits";
import { OTHER_BODY, startLivePolicy } from "../../src/policy/live";
import { loadPolicyWeights, PICKLE_REFUSED } from "../../src/policy/load";
import type { Mlp } from "../../src/policy/mlp";
import { rollout } from "../../src/policy/rollout";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { PolicyIO, PolicyRef } from "../../src/share/link";

const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = new Uint8Array(readFileSync(new URL("model.safetensors", DIR)));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567/model.safetensors";
const spec = templateSpec("sensor-bot");
const ref = (over: Partial<PolicyRef["weights"]> = {}): PolicyRef => ({
  weights: { sha256: sha256Hex(weights), url: HF, format: "safetensors", ...over },
  robot: hashRobotSpec(spec),
  io,
  license: "MIT",
  deterministic: true,
});

let mj: Mujoco;
let mlp: Mlp;
beforeAll(async () => {
  mj = await loadEngine();
  const loaded = loadPolicyWeights(weights, "safetensors", "model.safetensors");
  if (!loaded.ok) throw new Error(loaded.error);
  mlp = loaded.mlp;
});

function lineSim(): Sim {
  const built = envScene(findEnv("line"), spec);
  if (!built.ok) throw new Error(built.errors.join(" "));
  return new Sim(mj, built.xml);
}

describe("a policy on the live control tick", () => {
  const STEPS = 1500; // 3 s

  it("drives the page's sim exactly like the headless runner (same trace hash), even after the scene has run", () => {
    const headless = rollout(mj, { spec, env: findEnv("line"), mlp, io, seed: 0, seconds: STEPS * 0.002 });
    if (!headless.ok) throw new Error(headless.errors.join(" "));
    expect(headless.result.steps).toBe(STEPS);

    const sim = lineSim();
    try {
      // The page has been running (someone drove around) before "Watch it".
      sim.data.ctrl[0] = 3;
      sim.advance(0.7);
      const started = startLivePolicy(sim, spec, ref(), mlp, STEPS);
      if (!started.ok) throw new Error(started.errors.join(" "));
      const run = started.run;
      expect(sim.time).toBe(0);
      // The page loop: beforeStep, then step, for every physics step.
      for (let i = 0; i < STEPS; i++) {
        expect(run.beforeStep()).toBe(true); // never holds physics
        sim.step();
      }
      expect(run.traceHash().hash).toBeNull(); // the last step is recorded at the next tick
      run.beforeStep();
      expect(run.traceHash()).toEqual({ steps: STEPS, hash: headless.result.traceHash });
      expect(run.driver.state).toBe("running");
      expect(run.driver.ticks).toBeGreaterThan(70);
      expect(sim.instabilityCount()).toBe(0);
      // It keeps driving past the hashed part.
      for (let i = 0; i < 100; i++) {
        run.beforeStep();
        sim.step();
      }
      expect(run.traceHash()).toEqual({ steps: STEPS, hash: headless.result.traceHash });
    } finally {
      sim.dispose();
    }
  });

  it("follows the line: the robot moves along the track under the policy", () => {
    const sim = lineSim();
    try {
      const started = startLivePolicy(sim, spec, ref(), mlp);
      if (!started.ok) throw new Error(started.errors.join(" "));
      const id = sim.bodyId("rover");
      const x0 = sim.data.xpos[3 * id]!;
      const y0 = sim.data.xpos[3 * id + 1]!;
      for (let i = 0; i < 1000; i++) {
        started.run.beforeStep();
        sim.step();
      }
      expect(Math.hypot(sim.data.xpos[3 * id]! - x0, sim.data.xpos[3 * id + 1]! - y0)).toBeGreaterThan(0.3);
    } finally {
      sim.dispose();
    }
  });

  it("refuses a policy made for a different body, and a contract that doesn't fit", () => {
    const sim = lineSim();
    try {
      const other = { ...ref(), robot: hashRobotSpec(templateSpec("hauler")) };
      expect(startLivePolicy(sim, spec, other, mlp)).toEqual({ ok: false, errors: [OTHER_BODY] });
      const badIo = { ...ref(), io: { ...io, action: { ...io.action, actuators: ["left", "nope"] } } };
      const r = startLivePolicy(sim, spec, badIo, mlp);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.join(" ")).toContain('no motor called "nope"');
    } finally {
      sim.dispose();
    }
  });
});

/** A fake fetch serving `bytes` (streamed in chunks) or a status. */
function fakeFetch(bytes: Uint8Array | number, opts: { length?: string | null; stream?: boolean } = {}): FetchLike & { calls: { url: string; credentials: string; referrerPolicy: string }[] } {
  const calls: { url: string; credentials: string; referrerPolicy: string }[] = [];
  const f = (async (url, init) => {
    calls.push({ url, credentials: init.credentials, referrerPolicy: init.referrerPolicy });
    if (init.signal?.aborted) throw new DOMException("aborted", "AbortError");
    if (typeof bytes === "number") return { ok: false, status: bytes, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) };
    const data = bytes;
    const body = opts.stream === false
      ? null
      : new ReadableStream<Uint8Array>({
          start(c) {
            for (let i = 0; i < data.length; i += 4096) c.enqueue(data.slice(i, i + 4096));
            c.close();
          },
        });
    return {
      ok: true,
      status: 200,
      headers: { get: (n: string) => (n.toLowerCase() === "content-length" ? (opts.length === undefined ? String(data.length) : opts.length) : null) },
      body,
      arrayBuffer: async () => data.slice().buffer,
    };
  }) as FetchLike & { calls: { url: string; credentials: string; referrerPolicy: string }[] };
  f.calls = calls;
  return f;
}

describe("downloading a brain file", () => {
  it("returns the bytes when the fingerprint matches, without cookies or a referrer", async () => {
    const f = fakeFetch(weights);
    const r = await fetchPolicyWeights(ref(), f);
    expect(r).toEqual({ ok: true, bytes: weights });
    expect(f.calls).toEqual([{ url: HF, credentials: "omit", referrerPolicy: "no-referrer" }]);
    // Same without a streamed body.
    expect(await fetchPolicyWeights(ref(), fakeFetch(weights, { stream: false }))).toEqual({ ok: true, bytes: weights });
  });

  it("refuses a file that changed since it was shared, before parsing", async () => {
    const tampered = weights.slice();
    tampered[tampered.length - 1]! ^= 1;
    expect(await fetchPolicyWeights(ref(), fakeFetch(tampered))).toEqual({ ok: false, error: HASH_MISMATCH });
    expect(HASH_MISMATCH).toBe("This robot's brain file has changed since it was shared, so we won't run it.");
  });

  it("stops at the size limit, whatever the server says the size is", async () => {
    const big = new Uint8Array(POLICY_LIMITS.maxFileBytes + 1);
    expect(await fetchPolicyWeights(ref(), fakeFetch(big))).toEqual({ ok: false, error: TOO_BIG });
    expect(await fetchPolicyWeights(ref(), fakeFetch(big, { length: null }))).toEqual({ ok: false, error: TOO_BIG });
    expect(await fetchPolicyWeights(ref(), fakeFetch(big, { length: "10" }))).toEqual({ ok: false, error: TOO_BIG });
    expect(await fetchPolicyWeights(ref(), fakeFetch(big, { length: null, stream: false }))).toEqual({ ok: false, error: TOO_BIG });
  });

  it("never fetches from insecure, private or pickle addresses", async () => {
    const cases: [string, string][] = [
      ["http://huggingface.co/x/model.safetensors", NOT_HTTPS],
      ["https://user:pw@huggingface.co/x/model.safetensors", NOT_HTTPS],
      ["file:///etc/passwd", NOT_HTTPS],
      ["not a url", NOT_HTTPS],
      ["https://localhost/model.safetensors", PRIVATE_ADDRESS],
      ["https://192.168.1.20/model.safetensors", PRIVATE_ADDRESS],
      ["https://10.0.0.1/model.safetensors", PRIVATE_ADDRESS],
      ["https://[::1]/model.safetensors", PRIVATE_ADDRESS],
      ["https://huggingface.co/x/model.pt", PICKLE_REFUSED],
      ["https://huggingface.co/x/model.pth?download=1", PICKLE_REFUSED],
    ];
    for (const [url, error] of cases) {
      const f = fakeFetch(weights);
      expect(await fetchPolicyWeights(ref({ url }), f), url).toEqual({ ok: false, error });
      expect(f.calls, url).toEqual([]);
    }
    expect(weightsUrlProblem(HF)).toBeNull();
  });

  it("says plainly when the download fails or is cancelled", async () => {
    expect(await fetchPolicyWeights(ref(), fakeFetch(404))).toEqual({ ok: false, error: "We couldn't download this robot's brain file (the server answered 404)." });
    const throwing: FetchLike = async () => {
      throw new TypeError("network");
    };
    expect(await fetchPolicyWeights(ref(), throwing)).toEqual({ ok: false, error: DOWNLOAD_FAILED });
    const ctl = new AbortController();
    ctl.abort();
    expect(await fetchPolicyWeights(ref(), fakeFetch(weights), ctl.signal)).toEqual({ ok: false, error: DOWNLOAD_CANCELLED });
  });

  it("spots private hosts", () => {
    for (const h of ["localhost", "a.localhost", "printer.local", "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "[::1]", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::7f00:1", "64:ff9b::7f00:1", "ff02::1", "224.0.0.1", "255.255.255.255", "198.18.0.1", "nas.lan", "router.home.arpa"]) expect(isPrivateHost(h), h).toBe(true);
    for (const h of ["huggingface.co", "172.32.0.1", "8.8.8.8", "cdn-lfs.hf.co", "2606:4700::1111"]) expect(isPrivateHost(h), h).toBe(false);
  });
});
