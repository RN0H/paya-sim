/**
 * A3: share format v2. v1 links checked in under tests/share/ still decode
 * to the same state; v2 round-trips every optional slot; bad slots are
 * refused with a message; decodeShare never throws (fuzz); typical v2
 * links without a policy stay under 2,000 characters.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  decodeShare,
  encodeShare,
  looksLikePickle,
  MAX_INGREDIENTS,
  MAX_SEEDS,
  migrateShare,
  remixOf,
  SHARE_VERSION,
  shareUrl,
  toBase64Url,
  type ClaimedResult,
  type IngredientRef,
  type PolicyRef,
  type ShareState,
} from "../../src/share/link";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { templateSpec } from "../../src/robot/templates";
import { EXAMPLES } from "../../src/control/examples";
import { BLOCK_EXAMPLES, blocksToCode } from "../../src/control/blocks";
import { stripBlockIds } from "../../src/share/link";

interface V1Link {
  name: string;
  compressed: string;
  plain: string;
  state: ShareState;
}
const V1 = (JSON.parse(readFileSync(new URL("../share/v1-links.json", import.meta.url), "utf8")) as { links: V1Link[] }).links;

const SITE = "http://192.168.1.20:4173/pai-sim/";
const HF = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
const example = (id: string) => EXAMPLES.find((e) => e.id === id)!;
const plain = (x: unknown) => "0" + toBase64Url(new TextEncoder().encode(JSON.stringify(x)));

function policy(): PolicyRef {
  return {
    weights: { sha256: sha256Hex("weights"), url: `${HF}/policy.safetensors`, format: "safetensors" },
    robot: hashRobotSpec(templateSpec("sensor-bot")),
    io: {
      observation: [
        { source: "sensor:line_left", size: 1 },
        { source: "sensor:line_right", size: 1 },
      ],
      normalization: { mean: [0.01, 0.01], std: [0.005, 0.005] },
      action: { actuators: ["left", "right"], scale: [1, 1], offset: [0, 0] },
      controlHz: 50,
    },
    license: "MIT",
    deterministic: true,
  };
}
function result(): ClaimedResult {
  return { score: 0.9375, traceHash: sha256Hex("trace"), seeds: [1, 2, 3, 4, 5, 6, 7, 8], engine: { mujoco: "3.3.7", runner: "paya-mlp/1" } };
}
function ingredient(n = 0): IngredientRef {
  return { sha256: sha256Hex(`part ${n}`), url: `https://huggingface.co/someone/parts/resolve/main/bracket-${n}.json`, format: "paya-ingredient", license: "CC-BY-4.0" };
}
function v2(): ShareState {
  return { v: 2, robot: templateSpec("sensor-bot"), env: "line", program: { language: "javascript", code: example("follow").code } };
}

async function roundTrip(state: ShareState, compress?: boolean): Promise<ShareState> {
  const back = await decodeShare(await encodeShare(state, compress === undefined ? {} : { compress }));
  if (!back.ok) throw new Error(back.error);
  return back.state;
}
async function fails(payload: string): Promise<string> {
  const r = await decodeShare(payload);
  expect(r.ok).toBe(false);
  return r.ok ? "" : r.error;
}

describe("v1 links keep opening", () => {
  it("the fixture set covers scenes, robots, blocks, Python, unicode and remixes", () => {
    expect(V1.length).toBeGreaterThanOrEqual(7);
    expect(V1.every((l) => l.state.v === 1)).toBe(true);
    expect(V1.some((l) => l.state.parent)).toBe(true);
    expect(V1.some((l) => l.state.program?.blocks)).toBe(true);
    expect(V1.some((l) => l.state.program?.language === "python")).toBe(true);
  });

  for (const link of V1) {
    it(`${link.name}: compressed and plain decode to the same state`, async () => {
      for (const payload of [link.compressed, link.plain]) {
        const r = await decodeShare(payload);
        expect(r).toEqual({ ok: true, state: link.state });
      }
    });
  }

  it("migration lifts v1 to the current version and changes nothing else", async () => {
    expect(SHARE_VERSION).toBe(2);
    for (const link of V1) {
      const r = await decodeShare(link.compressed);
      if (!r.ok) throw new Error(r.error);
      const m = migrateShare(r.state);
      expect(m.v).toBe(2);
      if (m.parent) expect(m.parent.v).toBe(2);
      const strip = (s: ShareState) => JSON.parse(JSON.stringify(s, (k, x: unknown) => (k === "v" ? undefined : x))) as unknown;
      expect(strip(m)).toEqual(strip(link.state));
      // The migrated state is a valid v2 link that round-trips.
      expect(await roundTrip(m)).toEqual(m);
    }
  });

  it("v2 slots in a v1 link are ignored, like any unknown field", async () => {
    const r = await decodeShare(plain({ v: 1, scene: "arm", policy: policy(), result: result(), ingredients: [ingredient()] }));
    expect(r).toEqual({ ok: true, state: { v: 1, scene: "arm" } });
  });

  it("a link from a version after 2 asks to reload", async () => {
    expect(await fails(plain({ v: 3, scene: "arm" }))).toMatch(/newer version/);
  });
});

describe("v2 round trip", () => {
  it("without the optional slots", async () => {
    const s = v2();
    expect(await roundTrip(s)).toEqual(s);
    expect(await roundTrip(s, false)).toEqual(s);
  });

  it("with every optional slot (policy, claimed result, ingredients) and a parent", async () => {
    const s: ShareState = { ...v2(), policy: policy(), result: result(), ingredients: [ingredient(0), ingredient(1)], parent: { ...v2(), robot: templateSpec("scout"), result: result() } };
    expect(await roundTrip(s)).toEqual(s);
    expect(await roundTrip(s, false)).toEqual(s);
  });

  it("each optional slot on its own, and optional fields inside them", async () => {
    const noNorm = policy();
    delete noNorm.io.normalization;
    delete noNorm.io.action.offset;
    const onnx: PolicyRef = { ...policy(), weights: { ...policy().weights, url: `${HF}/policy.onnx`, format: "onnx" }, deterministic: false };
    for (const extra of [{ policy: policy() }, { policy: noNorm }, { policy: onnx }, { result: result() }, { ingredients: [ingredient()] }, { ingredients: [] }]) {
      const s: ShareState = { ...v2(), ...extra };
      expect(await roundTrip(s)).toEqual(s);
    }
    const scene: ShareState = { v: 2, scene: "hello", result: result() };
    expect(await roundTrip(scene)).toEqual(scene);
  });

  it("extreme but legal numbers survive exactly", async () => {
    const r = { ...result(), score: -1.2345678901234567e-300, seeds: [0, 0xffffffff] };
    const p = policy();
    p.io.action.scale = [5e-324, 1.7976931348623157e308];
    const s: ShareState = { ...v2(), result: r, policy: p };
    expect(await roundTrip(s)).toEqual(s);
  });
});

describe("bad v2 slots are refused with a message, never thrown", () => {
  const bad = (patch: (s: Record<string, unknown>) => void) => {
    const s = JSON.parse(JSON.stringify({ ...v2(), policy: policy(), result: result(), ingredients: [ingredient()] })) as Record<string, unknown>;
    patch(s);
    return plain(s);
  };
  type P = Record<string, Record<string, unknown> & { io: Record<string, Record<string, unknown>> }>;
  const pol = (s: Record<string, unknown>) => (s as P).policy!;

  it("broken policy fields", async () => {
    const patches: ((s: Record<string, unknown>) => void)[] = [
      (s) => (s.policy = "x"),
      (s) => ((pol(s).weights as Record<string, unknown>).sha256 = "ABC"),
      (s) => ((pol(s).weights as Record<string, unknown>).sha256 = sha256Hex("x").toUpperCase()),
      (s) => ((pol(s).weights as Record<string, unknown>).url = "not a url"),
      (s) => ((pol(s).weights as Record<string, unknown>).url = 5),
      (s) => ((pol(s).weights as Record<string, unknown>).format = "tflite"),
      (s) => (pol(s).robot = "nope"),
      (s) => (pol(s).license = ""),
      (s) => (pol(s).license = "x".repeat(65)),
      (s) => (pol(s).license = "MIT\n<script>"),
      (s) => (pol(s).deterministic = "yes"),
      (s) => (pol(s).io = null as never),
      (s) => (pol(s).io.observation = [] as never),
      (s) => (pol(s).io.observation = [{ source: "sensor:x", size: 0 }] as never),
      (s) => (pol(s).io.observation = [{ source: "has space", size: 1 }] as never),
      (s) => (pol(s).io.observation = [{ source: "sensor:x", size: 1.5 }] as never),
      (s) => (pol(s).io.observation = Array.from({ length: 65 }, () => ({ source: "s", size: 1 })) as never),
      (s) => (pol(s).io.observation = [{ source: "s", size: 1000 }, { source: "t", size: 100 }] as never),
      (s) => (pol(s).io.controlHz = 0 as never),
      (s) => (pol(s).io.controlHz = 5000 as never),
      (s) => (pol(s).io.action = { actuators: [], scale: [] }),
      (s) => (pol(s).io.action = { actuators: ["left", "right"], scale: [1] }),
      (s) => (pol(s).io.action = { actuators: ["left", "right"], scale: [1, 1], offset: [0] }),
      (s) => (pol(s).io.action = { actuators: ["left", "right"], scale: [1, "1"] }),
      (s) => (pol(s).io.normalization = { mean: [0], std: [1] }),
      (s) => (pol(s).io.normalization = { mean: [0, 0], std: [1, 0] }),
      (s) => (pol(s).io.normalization = { mean: [0, 0], std: [1, -1] }),
    ];
    for (const p of patches) expect(await fails(bad(p)), p.toString()).toMatch(/broken|incomplete/);
  });

  it("broken claimed results", async () => {
    const patches: ((s: Record<string, unknown>) => void)[] = [
      (s) => (s.result = []),
      (s) => ((s.result as Record<string, unknown>).score = "1"),
      (s) => ((s.result as Record<string, unknown>).traceHash = "0".repeat(63)),
      (s) => ((s.result as Record<string, unknown>).seeds = []),
      (s) => ((s.result as Record<string, unknown>).seeds = [-1]),
      (s) => ((s.result as Record<string, unknown>).seeds = [1.5]),
      (s) => ((s.result as Record<string, unknown>).seeds = [2 ** 32]),
      (s) => ((s.result as Record<string, unknown>).seeds = Array.from({ length: MAX_SEEDS + 1 }, (_, i) => i)),
      (s) => ((s.result as Record<string, unknown>).engine = { mujoco: "3.3.7" }),
      (s) => ((s.result as Record<string, unknown>).engine = { mujoco: "", runner: "x" }),
    ];
    for (const p of patches) expect(await fails(bad(p)), p.toString()).toMatch(/broken|incomplete/);
    // JSON can't hold NaN: a hand-written "score": 1e999 parses to Infinity.
    const text = JSON.stringify({ ...v2(), result: result() }).replace('"score":0.9375', '"score":1e999');
    expect(await fails("0" + toBase64Url(new TextEncoder().encode(text)))).toMatch(/broken/);
  });

  it("broken ingredient lists", async () => {
    const patches: ((s: Record<string, unknown>) => void)[] = [
      (s) => (s.ingredients = {}),
      (s) => (s.ingredients = [5]),
      (s) => (s.ingredients = [{ ...ingredient(), format: "stl" }]),
      (s) => (s.ingredients = [{ ...ingredient(), license: undefined }]),
      (s) => (s.ingredients = Array.from({ length: MAX_INGREDIENTS + 1 }, (_, i) => ingredient(i))),
    ];
    for (const p of patches) expect(await fails(bad(p)), p.toString()).toMatch(/broken|incomplete/);
  });

  it("files must come from https addresses without passwords", async () => {
    for (const url of ["http://huggingface.co/x/policy.safetensors", "javascript:alert(1)", "data:application/octet-stream;base64,AAAA", "file:///etc/passwd", "https://user:pw@huggingface.co/x.safetensors"]) {
      expect(await fails(bad((s) => ((pol(s).weights as Record<string, unknown>).url = url))), url).toMatch(/secure \(https\)|broken/);
      expect(await fails(bad((s) => (s.ingredients = [{ ...ingredient(), url }]))), url).toMatch(/secure \(https\)|broken/);
    }
    expect(await fails(bad((s) => (s.ingredients = [{ ...ingredient(), url: "http://example.com/a.json" }])))).toMatch(/secure \(https\)/);
  });

  it("pickle files are refused in plain words", async () => {
    for (const name of ["policy.pt", "policy.PTH", "model.pkl", "x.pickle", "last.ckpt"]) {
      expect(looksLikePickle(`${HF}/${name}`)).toBe(true);
      const err = await fails(bad((s) => ((pol(s).weights as Record<string, unknown>).url = `${HF}/${name}`)));
      expect(err).toMatch(/pickle/);
      expect(err).toMatch(/hidden code/);
    }
    expect(await fails(bad((s) => ((pol(s).weights as Record<string, unknown>).format = "pt")))).toMatch(/pickle/);
    expect(looksLikePickle(`${HF}/policy.safetensors`)).toBe(false);
    expect(looksLikePickle(`${HF}/policy.safetensors?download=x.pt`)).toBe(false);
  });
});

describe("decodeShare never throws (fuzz)", () => {
  // A small fixed-seed PRNG so failures reproduce.
  let seed = 0x9e3779b9;
  const rand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 0x100000000;
  };
  const randomBytes = (n: number) => Uint8Array.from({ length: n }, () => Math.floor(rand() * 256));

  it("random bytes, random base64url, and random edits of real links", async () => {
    const real = await encodeShare({ ...v2(), policy: policy(), result: result(), ingredients: [ingredient()] });
    const realPlain = await encodeShare({ ...v2(), policy: policy(), result: result() }, { compress: false });
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const inputs: string[] = [];
    for (let i = 0; i < 300; i++) {
      const n = Math.floor(rand() * 400);
      inputs.push(new TextDecoder().decode(randomBytes(n)));
      inputs.push((rand() < 0.5 ? "0" : "1") + Array.from({ length: n }, () => alphabet[Math.floor(rand() * 64)]).join(""));
      inputs.push((rand() < 0.5 ? "0" : "1") + toBase64Url(randomBytes(n)));
      for (const base of [real, realPlain]) {
        const at = 1 + Math.floor(rand() * (base.length - 1));
        inputs.push(base.slice(0, at) + alphabet[Math.floor(rand() * 64)] + base.slice(at + 1));
        inputs.push(base.slice(0, at));
      }
    }
    // Valid JSON of random shapes in a plain link.
    const vals: unknown[] = [null, 0, -1, 1e308, "", "x", [], {}, true, [null], { v: 2 }];
    const randomJson = (depth: number): unknown => {
      if (depth > 3 || rand() < 0.3) return vals[Math.floor(rand() * vals.length)];
      if (rand() < 0.5) return Array.from({ length: Math.floor(rand() * 4) }, () => randomJson(depth + 1));
      const keys = ["v", "scene", "robot", "env", "program", "policy", "result", "ingredients", "weights", "io", "sha256", "url", "parent"];
      return Object.fromEntries(Array.from({ length: Math.floor(rand() * 5) }, () => [keys[Math.floor(rand() * keys.length)]!, randomJson(depth + 1)]));
    };
    for (let i = 0; i < 300; i++) {
      const j = randomJson(0);
      if (j && typeof j === "object" && !Array.isArray(j)) (j as Record<string, unknown>).v = rand() < 0.5 ? 2 : 1;
      inputs.push(plain(j));
    }
    for (const input of inputs) {
      const r = await decodeShare(input);
      expect(typeof r.ok).toBe("boolean");
      if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
    }
  });
});

describe("link length", () => {
  it("typical v2 links without a policy stay under 2,000 characters", async () => {
    const blocks = stripBlockIds(BLOCK_EXAMPLES.follow ?? Object.values(BLOCK_EXAMPLES)[0]!);
    const cases: ShareState[] = [];
    for (const t of ["scout", "hauler", "sensor-bot"]) {
      for (const ex of EXAMPLES) {
        cases.push({ v: 2, robot: templateSpec(t), env: "line", program: { language: "javascript", code: ex.code }, result: result() });
        cases.push({ v: 2, robot: templateSpec(t), env: "maze", program: { language: "python", code: ex.python }, result: result() });
      }
      cases.push({ v: 2, robot: templateSpec(t), env: "line", program: { language: "javascript", code: blocksToCode(blocks), blocks }, result: result() });
    }
    // A remix of a typical robot, with a claimed result on each.
    cases.push({ ...cases[0]!, robot: templateSpec("scout"), parent: { ...cases[0]!, v: 2 } });
    for (const s of cases) {
      const url = await shareUrl(SITE, s);
      expect(url.length, JSON.stringify(s).slice(0, 80)).toBeLessThan(2000);
    }
  });

  it("a link with a policy and an ingredient stays well within what browsers accept", async () => {
    const url = await shareUrl(SITE, { ...v2(), policy: policy(), result: result(), ingredients: [ingredient()] });
    expect(url.length).toBeLessThan(4000);
  });
});

describe("remix and claimed results", () => {
  it("an unchanged sim keeps the opened link's claim (re-sharing gives the same link)", () => {
    const opened: ShareState = { ...v2(), policy: policy(), result: result() };
    const { result: _r, ...withoutClaim } = opened;
    expect(remixOf(withoutClaim, opened)).toEqual(opened);
  });

  it("a remix never inherits the claim, but keeps the policy and records the parent", () => {
    const opened: ShareState = { ...v2(), policy: policy(), result: result(), ingredients: [ingredient()] };
    const { result: _r, ...rest } = opened;
    const changed = { ...rest, program: { language: "javascript" as const, code: "// mine" } };
    const remix = remixOf(changed, opened);
    expect(remix.result).toBeUndefined();
    expect(remix.policy).toEqual(policy());
    expect(remix.ingredients).toEqual([ingredient()]);
    expect(remix.parent).toEqual(opened);
  });
});
