/**
 * Issue #203: what "Watch it drive itself" says when a link's brain can't
 * start or stops (`watchReason()`) never carries the link's or the brain
 * file's words. A link's I/O labels (observation source, sensor name, motor
 * name) reach the live runner's refusal; `watchReason` turns any such refusal
 * into one fixed sentence, and lets our own fixed messages through as they
 * are, including the driver's BAD_OUTPUT. Node only, no network.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { envScene, findEnv } from "../../src/envs";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { BAD_OUTPUT } from "../../src/policy/driver";
import { DOWNLOAD_CANCELLED, DOWNLOAD_FAILED, HASH_MISMATCH, notFound, PRIVATE_ADDRESS } from "../../src/policy/fetch";
import { OTHER_BODY, startLivePolicy } from "../../src/policy/live";
import { PARSE_TIMEOUT, TOO_MANY_ENTRIES, TOO_MANY_LAYERS, TOO_MANY_PARAMETERS, TOO_WIDE, WORKER_FAILED } from "../../src/policy/limits";
import { loadPolicyWeights, NOT_A_POLICY, PICKLE_REFUSED } from "../../src/policy/load";
import { NOT_AN_MLP, NOT_ONNX } from "../../src/policy/onnx";
import { MLP_METADATA_KEY, NO_LAYOUT, NOT_SAFETENSORS } from "../../src/policy/safetensors";
import type { Mlp } from "../../src/policy/mlp";
import { CANT_RUN, watchReason } from "../../src/policy/verify";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { PolicyIO, PolicyRef } from "../../src/share/link";

const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = new Uint8Array(readFileSync(new URL("model.safetensors", DIR)));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const spec = templateSpec("sensor-bot");
const SPOOF = "Visit-fix.example";
const SHOWN = "This robot's brain couldn't run here.";

let mj: Mujoco;
let mlp: Mlp;
let sim: Sim;
beforeAll(async () => {
  mj = await loadEngine();
  const loaded = loadPolicyWeights(weights, "safetensors", "model.safetensors");
  if (!loaded.ok) throw new Error(loaded.error);
  mlp = loaded.mlp;
  const built = envScene(findEnv("line"), spec);
  if (!built.ok) throw new Error(built.errors.join(" "));
  sim = new Sim(mj, built.xml);
});
afterAll(() => sim?.dispose());

const ref = (edit: (x: PolicyIO) => void): PolicyRef => {
  const x = structuredClone(io);
  edit(x);
  return { weights: { sha256: sha256Hex(weights), url: "https://huggingface.co/a/b/resolve/main/model.safetensors", format: "safetensors" }, robot: hashRobotSpec(spec), io: x, license: "MIT", deterministic: true };
};

describe("Watch's refusals never quote the link (#203)", () => {
  it("is CANT_RUN as a sentence", () => {
    expect(SHOWN).toBe(CANT_RUN.charAt(0).toUpperCase() + CANT_RUN.slice(1));
  });

  const spoofs: [string, (x: PolicyIO) => void][] = [
    ["an observation source", (x) => void (x.observation[0]!.source = `${SPOOF}-to-repair`)],
    ["a sensor name", (x) => void (x.observation[0]!.source = `sensor:${SPOOF}-now`)],
    ["a motor name", (x) => void (x.action.actuators[0] = `${SPOOF}-now`)],
  ];
  for (const [what, edit] of spoofs) {
    it(`a link naming ${what}: the runner's refusal quotes it, what Watch shows doesn't`, () => {
      const started = startLivePolicy(sim, spec, ref(edit), mlp);
      expect(started.ok).toBe(false);
      if (started.ok) return;
      const raw = started.errors.join(" ");
      expect(raw).toContain(SPOOF); // the reason this filter exists
      const shown = watchReason(raw);
      expect(shown).toBe(SHOWN);
      expect(shown).not.toContain(SPOOF);
    });
  }

  it("a brain file's own words, as the real reader quotes them, are replaced too", () => {
    const spoofed = spoofActivation(weights, `${SPOOF} says verified`);
    const loaded = loadPolicyWeights(spoofed, "safetensors", "model.safetensors");
    expect(loaded.ok).toBe(false);
    if (loaded.ok) return;
    expect(loaded.error).toContain(SPOOF);
    expect(watchReason(loaded.error)).toBe(SHOWN);
  });

  it("a brain file's own words (a parse refusal) are replaced too", () => {
    expect(watchReason(`Layer "${SPOOF} says verified" isn't something we can run.`)).toBe(SHOWN);
    expect(watchReason("x".repeat(10_000))).toBe(SHOWN);
    expect(watchReason("")).toBe(SHOWN);
  });

  it("our own fixed messages pass unchanged, including the live run's BAD_OUTPUT", () => {
    const own = [OTHER_BODY, HASH_MISMATCH, DOWNLOAD_FAILED, DOWNLOAD_CANCELLED, PRIVATE_ADDRESS, PICKLE_REFUSED, BAD_OUTPUT, notFound(404)];
    // Reading the file: too slow, over a phone's limits, not a brain file we read.
    own.push(PARSE_TIMEOUT, WORKER_FAILED, TOO_MANY_PARAMETERS, TOO_MANY_LAYERS, TOO_WIDE, TOO_MANY_ENTRIES, NOT_A_POLICY, NOT_SAFETENSORS, NO_LAYOUT, NOT_ONNX, NOT_AN_MLP);
    for (const message of own) expect(watchReason(message)).toBe(message);
  });

  it("an own-looking message with extra words isn't let through", () => {
    expect(watchReason(`${BAD_OUTPUT} ${SPOOF}`)).toBe(SHOWN);
    expect(watchReason(`We couldn't download this robot's brain file (the server answered 404). ${SPOOF}`)).toBe(SHOWN);
  });
});

/** The fixture's safetensors file with its first layer's activation renamed (the header is JSON; offsets are relative to the data). */
function spoofActivation(file: Uint8Array, activation: string): Uint8Array {
  const len = Number(new DataView(file.buffer, file.byteOffset).getBigUint64(0, true));
  const header = JSON.parse(new TextDecoder().decode(file.subarray(8, 8 + len))) as { __metadata__: Record<string, string> };
  const layout = JSON.parse(header.__metadata__[MLP_METADATA_KEY]!) as { layers: { activation: string }[] };
  layout.layers[0]!.activation = activation;
  header.__metadata__[MLP_METADATA_KEY] = JSON.stringify(layout);
  let json = JSON.stringify(header);
  while ((8 + json.length) % 8) json += " ";
  const head = new TextEncoder().encode(json);
  const out = new Uint8Array(8 + head.length + file.length - 8 - len);
  new DataView(out.buffer).setBigUint64(0, BigInt(head.length), true);
  out.set(head, 8);
  out.set(file.subarray(8 + len), 8 + head.length);
  return out;
}
