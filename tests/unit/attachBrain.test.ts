/**
 * A6 box 1: giving the robot you built a brain by its address or from files.
 * Addresses (Hugging Face at a fixed version, or any https), io.json,
 * the body check, the pinned SHA-256 and when links may include it.
 * Pure, Node only, no network.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ADDRESS_HAS_QUERY,
  attachBrain,
  brainAddress,
  brainForLink,
  HF_NOT_A_FILE,
  HF_UNPINNED,
  IO_DOESNT_MATCH,
  IO_TOO_BIG,
  ioDownloadError,
  NO_IO_FILE,
  NEEDS_TWO_FILES,
  NOT_A_BRAIN_FILE,
  NOT_AN_ADDRESS,
  OTHER_BODY_ATTACH,
  pickBrainFiles,
  readBrainCard,
  readIoFile,
  BAD_IO_FILE,
  SHARE_NEEDS_LICENSE,
  SHARE_NEEDS_URL,
  type IoFile,
} from "../../src/policy/attach";
import { DOWNLOAD_CANCELLED } from "../../src/policy/fetch";
import { TOO_BIG } from "../../src/policy/limits";
import { NOT_HTTPS, PRIVATE_ADDRESS, fetchPolicyWeights, HASH_MISMATCH, type FetchLike } from "../../src/policy/fetch";
import { loadPolicyWeights, PICKLE_REFUSED } from "../../src/policy/load";
import type { Mlp } from "../../src/policy/mlp";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { decodeShare, encodeShare, SHARE_VERSION } from "../../src/share/link";

const DIR = "tests/fixtures/policies/line-follower";
const weights = new Uint8Array(readFileSync(`${DIR}/model.safetensors`));
const ioBytes = new Uint8Array(readFileSync(`${DIR}/io.json`));
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const sensorBot = templateSpec("sensor-bot");

function mlpOf(bytes: Uint8Array): Mlp {
  const r = loadPolicyWeights(bytes, "safetensors", "model.safetensors");
  if (!r.ok) throw new Error(r.error);
  return r.mlp;
}
function ioOf(bytes: Uint8Array): IoFile {
  const r = readIoFile(bytes);
  if (!r.ok) throw new Error(r.error);
  return r.value;
}
const enc = (x: unknown) => new TextEncoder().encode(JSON.stringify(x));

describe("brainAddress", () => {
  it("turns a Hugging Face file page at a fixed version into its file address (no query), with io.json beside it", () => {
    const r = brainAddress(`  https://huggingface.co/paya/line-follower/blob/${COMMIT}/model.safetensors?download=true#x  `);
    expect(r).toEqual({
      ok: true,
      value: {
        weightsUrl: `https://huggingface.co/paya/line-follower/resolve/${COMMIT}/model.safetensors`,
        ioUrl: `https://huggingface.co/paya/line-follower/resolve/${COMMIT}/io.json`,
        format: "safetensors",
        huggingFace: true,
      },
    });
  });

  it("accepts hf.co and files in folders, and ONNX", () => {
    const r = brainAddress(`https://hf.co/paya/brains/resolve/${COMMIT.toUpperCase()}/rover/brain.onnx`);
    expect(r.ok && r.value).toMatchObject({
      weightsUrl: `https://huggingface.co/paya/brains/resolve/${COMMIT}/rover/brain.onnx`,
      ioUrl: `https://huggingface.co/paya/brains/resolve/${COMMIT}/rover/io.json`,
      format: "onnx",
    });
  });

  it("refuses a Hugging Face address that follows the newest version (it can change after sharing)", () => {
    expect(brainAddress("https://huggingface.co/paya/line-follower/resolve/main/model.safetensors")).toEqual({ ok: false, error: HF_UNPINNED });
    expect(brainAddress("https://huggingface.co/paya/line-follower/blob/v1.0/model.safetensors")).toEqual({ ok: false, error: HF_UNPINNED });
  });

  it("refuses a Hugging Face address that isn't a file", () => {
    expect(brainAddress("https://huggingface.co/paya/line-follower")).toEqual({ ok: false, error: HF_NOT_A_FILE });
    expect(brainAddress(`https://huggingface.co/paya/line-follower/tree/${COMMIT}/x.safetensors`)).toEqual({ ok: false, error: HF_NOT_A_FILE });
  });

  it("accepts any public https address of a brain file", () => {
    const r = brainAddress("https://example.org/brains/rover.safetensors");
    expect(r.ok && r.value).toEqual({ weightsUrl: "https://example.org/brains/rover.safetensors", ioUrl: "https://example.org/brains/io.json", format: "safetensors", huggingFace: false });
  });

  it("refuses an address with a query outside Hugging Face (it could carry an access code into a public link)", () => {
    expect(brainAddress("https://bucket.example.org/rover.safetensors?X-Amz-Signature=abc&Expires=1")).toEqual({ ok: false, error: ADDRESS_HAS_QUERY });
  });

  it("refuses http, private networks, pickles, non-addresses and other files, in plain words", () => {
    expect(brainAddress("http://example.org/rover.safetensors")).toEqual({ ok: false, error: NOT_HTTPS });
    expect(brainAddress("https://192.168.1.4/rover.safetensors")).toEqual({ ok: false, error: PRIVATE_ADDRESS });
    expect(brainAddress("https://localhost/rover.onnx")).toEqual({ ok: false, error: PRIVATE_ADDRESS });
    expect(brainAddress(`https://huggingface.co/a/b/resolve/${COMMIT}/model.pt`)).toEqual({ ok: false, error: PICKLE_REFUSED });
    expect(brainAddress("https://example.org/model.pkl")).toEqual({ ok: false, error: PICKLE_REFUSED });
    expect(brainAddress("model.safetensors")).toEqual({ ok: false, error: NOT_AN_ADDRESS });
    expect(brainAddress("javascript:alert(1)")).toEqual({ ok: false, error: NOT_AN_ADDRESS });
    expect(brainAddress("https://example.org/model.json")).toEqual({ ok: false, error: NOT_A_BRAIN_FILE });
    expect(brainAddress(`https://huggingface.co/a/b/resolve/${COMMIT}/README.md`)).toEqual({ ok: false, error: NOT_A_BRAIN_FILE });
  });
});

describe("readIoFile and readBrainCard", () => {
  it("reads the A5 brain's io.json, and its file's own card", () => {
    const io = ioOf(ioBytes);
    expect(io.io.action.actuators).toEqual(["left", "right"]);
    expect(io.license).toBeUndefined();
    expect(readBrainCard(weights, "safetensors")).toEqual({ license: "MIT", robot: hashRobotSpec(sensorBot), name: "Sensor bot line follower" });
  });

  it("takes a license from io.json", () => {
    const json = JSON.parse(new TextDecoder().decode(ioBytes));
    expect(ioOf(enc({ ...json, license: "Apache-2.0" })).license).toBe("Apache-2.0");
  });

  it("refuses an io.json that isn't a valid contract, by the same rules as a link's", () => {
    const json = JSON.parse(new TextDecoder().decode(ioBytes));
    expect(readIoFile(new TextEncoder().encode("not json"))).toEqual({ ok: false, error: BAD_IO_FILE });
    expect(readIoFile(enc({ ...json, controlHz: 0 }))).toEqual({ ok: false, error: BAD_IO_FILE });
    expect(readIoFile(enc({ ...json, observation: [] }))).toEqual({ ok: false, error: BAD_IO_FILE });
    expect(readIoFile(new Uint8Array(70 * 1024).fill(0x20))).toEqual({ ok: false, error: BAD_IO_FILE });
  });

  it("reads nothing from ONNX or unreadable files", () => {
    expect(readBrainCard(weights, "onnx")).toEqual({});
    expect(readBrainCard(new Uint8Array([1, 2, 3]), "safetensors")).toEqual({});
  });
});

describe("attachBrain", () => {
  const url = `https://huggingface.co/paya/line-follower/resolve/${COMMIT}/model.safetensors`;
  const base = { bytes: weights, format: "safetensors" as const, mlp: mlpOf(weights), ioFile: ioOf(ioBytes), fileName: "model.safetensors", spec: sensorBot };

  it("pins the weights' SHA-256 and the body, and a link carries it exactly", async () => {
    const r = attachBrain({ ...base, url });
    if (!r.ok) throw new Error(r.error);
    const { policy } = r.value;
    expect(policy.weights).toEqual({ sha256: sha256Hex(weights), url, format: "safetensors" });
    expect(policy.robot).toBe(hashRobotSpec(sensorBot));
    expect(policy.license).toBe("MIT");
    expect(policy.deterministic).toBe(true);
    expect(r.value).toMatchObject({ name: "Sensor bot line follower", fromFile: false, shareNote: null });
    expect(brainForLink(r.value)).toBe(policy);
    // Round trip through a link: the receiver gets the same reference.
    const read = await decodeShare(await encodeShare({ v: SHARE_VERSION, robot: sensorBot, env: "line", policy }));
    expect(read.ok && read.state.policy).toEqual(policy);
  });

  it("the receiver gets exactly these bytes or nothing (the same fingerprint check as any shared brain)", async () => {
    const r = attachBrain({ ...base, url });
    if (!r.ok) throw new Error(r.error);
    const serve = (bytes: Uint8Array): FetchLike => async () => ({ ok: true, status: 200, headers: { get: () => null }, body: null, arrayBuffer: async () => bytes.slice().buffer });
    expect(await fetchPolicyWeights(r.value.policy, serve(weights))).toEqual({ ok: true, bytes: weights });
    const tampered = weights.slice();
    tampered[tampered.length - 1]! ^= 1;
    expect(await fetchPolicyWeights(r.value.policy, serve(tampered))).toEqual({ ok: false, error: HASH_MISMATCH });
  });

  it("a brain from this device can be tried, but links don't include it, and say why", () => {
    const r = attachBrain({ ...base, url: null });
    if (!r.ok) throw new Error(r.error);
    expect(r.value).toMatchObject({ fromFile: true, shareNote: SHARE_NEEDS_URL });
    expect(r.value.policy.weights.url).toBe("");
    expect(brainForLink(r.value)).toBeNull();
    expect(SHARE_NEEDS_URL).toMatch(/links you share won't include it/);
  });

  it("a brain that doesn't say its license can be tried, but links don't include it", () => {
    const onnxLike = attachBrain({ ...base, format: "onnx", url: url.replace(".safetensors", ".onnx") });
    if (!onnxLike.ok) throw new Error(onnxLike.error);
    expect(onnxLike.value.shareNote).toBe(SHARE_NEEDS_LICENSE);
    expect(brainForLink(onnxLike.value)).toBeNull();
    expect(brainForLink(null)).toBeNull();
  });

  it("goes only on the body its file names", () => {
    expect(attachBrain({ ...base, url, spec: templateSpec("hauler") })).toEqual({ ok: false, error: OTHER_BODY_ATTACH });
  });

  it("a file that names no body goes on the robot it's given to (ONNX has no card)", () => {
    const r = attachBrain({ ...base, format: "onnx", url: null, spec: templateSpec("hauler") });
    expect(r.ok && r.value.policy.robot).toBe(hashRobotSpec(templateSpec("hauler")));
  });

  it("goes on robots with home-made parts, bound to the body with those parts (#69: the fingerprint covers them)", () => {
    const withPart = { ...sensorBot, ingredients: [{ id: "a".repeat(64), spot: "front", point: 0 }] } as typeof sensorBot;
    // This file names the bare Sensor bot as its body, so it doesn't fit the robot with a part on.
    expect(attachBrain({ ...base, url, spec: withPart })).toEqual({ ok: false, error: OTHER_BODY_ATTACH });
    const r = attachBrain({ ...base, format: "onnx", url: null, spec: withPart });
    expect(r.ok && r.value.policy.robot).toBe(hashRobotSpec(withPart));
    expect(hashRobotSpec(withPart)).not.toBe(hashRobotSpec(sensorBot));
  });

  it("refuses an io.json that disagrees with the file on how many numbers go in or out", () => {
    const json = JSON.parse(new TextDecoder().decode(ioBytes));
    const extra = ioOf(enc({ ...json, observation: [...json.observation, { source: "time", size: 1 }], normalization: undefined }));
    expect(attachBrain({ ...base, url, ioFile: extra })).toEqual({ ok: false, error: IO_DOESNT_MATCH });
    const oneMotor = ioOf(enc({ ...json, action: { actuators: ["left"], scale: [1] } }));
    expect(attachBrain({ ...base, url, ioFile: oneMotor })).toEqual({ ok: false, error: IO_DOESNT_MATCH });
  });
});

describe("pickBrainFiles", () => {
  it("finds the brain file and its io.json among two picked files", () => {
    const files = [{ name: "io.json" }, { name: "Model.SAFETENSORS" }];
    expect(pickBrainFiles(files)).toEqual({ ok: true, value: { weights: files[1], io: files[0], format: "safetensors" } });
  });

  it("asks for both files, and refuses pickles", () => {
    expect(pickBrainFiles([{ name: "model.safetensors" }])).toEqual({ ok: false, error: NEEDS_TWO_FILES });
    expect(pickBrainFiles([{ name: "a.onnx" }, { name: "b.onnx" }])).toEqual({ ok: false, error: NEEDS_TWO_FILES });
    expect(pickBrainFiles([{ name: "a.onnx" }, { name: "io.json" }, { name: "c.json" }])).toEqual({ ok: false, error: NEEDS_TWO_FILES });
    expect(pickBrainFiles([{ name: "model.pt" }, { name: "io.json" }])).toEqual({ ok: false, error: PICKLE_REFUSED });
  });
});

describe("A6 QA follow-ups (PR #77)", () => {
  const COMMIT40 = "0123456789abcdef0123456789abcdef01234567";

  it("a trailing-dot Hugging Face host still needs a fixed version", () => {
    expect(brainAddress("https://huggingface.co./paya/x/resolve/main/model.safetensors")).toEqual({ ok: false, error: HF_UNPINNED });
    expect(brainAddress("https://HF.CO../paya/x/blob/main/model.safetensors")).toEqual({ ok: false, error: HF_UNPINNED });
    const r = brainAddress(`https://huggingface.co./paya/x/blob/${COMMIT40}/model.safetensors?download=true`);
    expect(r).toEqual({
      ok: true,
      value: {
        weightsUrl: `https://huggingface.co/paya/x/resolve/${COMMIT40}/model.safetensors`,
        ioUrl: `https://huggingface.co/paya/x/resolve/${COMMIT40}/io.json`,
        format: "safetensors",
        huggingFace: true,
      },
    });
  });

  it("an io.json that's too big gets its own reason, not 'not found'", () => {
    expect(ioDownloadError(TOO_BIG, false)).toBe(IO_TOO_BIG);
    expect(ioDownloadError("The server answered 404.", false)).toBe(NO_IO_FILE);
    expect(ioDownloadError(DOWNLOAD_CANCELLED, true)).toBe(DOWNLOAD_CANCELLED);
    expect(IO_TOO_BIG).not.toBe(NO_IO_FILE);
  });
});
