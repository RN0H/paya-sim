/**
 * A3: canonical hashing. SHA-256 matches the standard (test vectors and
 * Node's crypto), canonical JSON follows RFC 8785, hashes are stable
 * (golden hashes in tests/share/golden-hashes.json) and change when any
 * hashed field changes.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalJson, hashJson, hashPolicyRef, hashRobotSpec, hashSimState, isSha256, Sha256, sha256Hex } from "../../src/share/hash";
import { templateSpec } from "../../src/robot/templates";
import { GOLDEN_INPUTS } from "../share/hashInputs";

const golden = JSON.parse(readFileSync(new URL("../share/golden-hashes.json", import.meta.url), "utf8")) as Record<string, string>;

describe("sha256", () => {
  it("matches the FIPS 180-4 test vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
    expect(sha256Hex("a".repeat(1_000_000))).toBe("cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
  });

  it("matches Node's crypto for every length around block boundaries, and in chunks", () => {
    const bytes = new Uint8Array(300);
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 131 + 7) & 0xff;
    for (let n = 0; n <= bytes.length; n++) {
      const data = bytes.subarray(0, n);
      const want = createHash("sha256").update(data).digest("hex");
      expect(sha256Hex(data), `length ${n}`).toBe(want);
      // Fed in uneven pieces.
      const h = new Sha256();
      for (let at = 0; at < n; at += 37) h.update(data.subarray(at, Math.min(n, at + 37)));
      expect(h.hex(), `chunked length ${n}`).toBe(want);
    }
  });

  it("refuses to be reused after the digest", () => {
    const h = new Sha256().update(new Uint8Array([1]));
    h.hex();
    expect(() => h.hex()).toThrow();
    expect(() => h.update(new Uint8Array([2]))).toThrow();
  });

  it("isSha256 accepts only 64 lowercase hex characters", () => {
    expect(isSha256(sha256Hex("x"))).toBe(true);
    for (const x of ["", "ABC", sha256Hex("x").toUpperCase(), sha256Hex("x") + "0", 5, null]) expect(isSha256(x)).toBe(false);
  });
});

describe("canonical JSON (RFC 8785)", () => {
  it("sorts keys, drops whitespace, writes numbers in shortest form", () => {
    expect(canonicalJson({ b: 1, a: [true, null, "x"], c: { z: 0.1, y: -0 } })).toBe('{"a":[true,null,"x"],"b":1,"c":{"y":0,"z":0.1}}');
    expect(canonicalJson(1e21)).toBe("1e+21");
    expect(canonicalJson(1e-7)).toBe("1e-7");
    expect(canonicalJson(0.1 + 0.2)).toBe("0.30000000000000004");
    expect(canonicalJson(333333333.33333329)).toBe("333333333.3333333");
  });

  it("RFC 8785 appendix: key order by UTF-16 code units and string escaping", () => {
    const input = { "€": "Euro Sign", "\r": "Carriage Return", "דּ": "Hebrew Letter Dalet With Dagesh", "1": "One", "😀": "Emoji: Grinning Face", "\u0080": "Control", "ö": "Latin Small Letter O With Diaeresis" };
    // Read the order from the text: JSON.parse would move "1" first again.
    const text = canonicalJson(input);
    const order = ["\\r", "1", "\u0080", "\u00f6", "\u20ac", "\ud83d\ude00", "\ufb33"].map((k) => text.indexOf(`"${k}":`));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(canonicalJson(" \n\"\\\u0001")).toBe('" \\n\\"\\\\\\u0001"');
  });

  it("the same value always gives the same text, whatever the key order", () => {
    expect(canonicalJson({ a: 1, b: { c: 2, d: 3 } })).toBe(canonicalJson({ b: { d: 3, c: 2 }, a: 1 }));
    expect(canonicalJson({ a: 1, u: undefined })).toBe(canonicalJson({ a: 1 }));
  });

  it("refuses text with lone surrogates and objects that aren't plain JSON", () => {
    expect(() => canonicalJson("\ud800")).toThrow();
    expect(() => canonicalJson({ ["\udc00"]: 1 })).toThrow();
    expect(canonicalJson("\ud83d\ude00")).toBe('"\ud83d\ude00"');
    for (const x of [new Float64Array([1]), new Map(), new Date(0), new (class A {})()]) expect(() => canonicalJson(x)).toThrow();
    expect(canonicalJson(Object.create(null) as object)).toBe("{}");
  });

  it("refuses values JSON can't hold exactly", () => {
    for (const x of [NaN, Infinity, -Infinity, () => 1, undefined, [undefined], 1n, Symbol("s")]) expect(() => canonicalJson(x)).toThrow();
    const cyc: Record<string, unknown> = {};
    cyc.self = cyc;
    expect(() => canonicalJson(cyc)).toThrow();
  });
});

describe("golden hashes", () => {
  it("every golden input hashes to its checked-in hash", () => {
    const now: Record<string, string> = {};
    for (const [name, make] of Object.entries(GOLDEN_INPUTS)) now[name] = make();
    expect(now).toEqual(golden);
  });

  it("the golden set covers a robot, a policy and a sim state", () => {
    expect(Object.keys(golden).some((k) => k.startsWith("robot:"))).toBe(true);
    expect(Object.keys(golden).some((k) => k.startsWith("policy:"))).toBe(true);
    expect(Object.keys(golden).some((k) => k.startsWith("state:"))).toBe(true);
  });
});

describe("hashes change when any hashed field changes", () => {
  it("robot body: every physical field changes it; name, colour and sensor order don't", () => {
    const base = templateSpec("sensor-bot");
    const h = hashRobotSpec(base);
    expect(isSha256(h)).toBe(true);
    expect(hashRobotSpec(templateSpec("sensor-bot"))).toBe(h);
    const changes = [
      { ...base, chassis: "chassis_large" },
      { ...base, wheels: "wheel_large" },
      { ...base, motor: "motor_strong" },
      { ...base, caster: "caster_other" },
      { ...base, sensors: ["distance"] },
      { ...base, sensors: [] },
      { ...base, version: 2 },
    ];
    const seen = new Set([h]);
    for (const c of changes) {
      const hc = hashRobotSpec(c as typeof base);
      expect(seen.has(hc), JSON.stringify(c)).toBe(false);
      seen.add(hc);
    }
    // Cosmetic changes keep the fingerprint, so a renamed or recoloured robot keeps its policy.
    for (const same of [{ ...base, name: "Renamed" }, { ...base, color: "#000001" }, { ...base, color: undefined }, { ...base, sensors: ["line", "distance"] }]) {
      expect(hashRobotSpec(same as typeof base), JSON.stringify(same)).toBe(h);
    }
  });

  it("policy reference: every field, including nested numbers", () => {
    const base = POLICY();
    const h = hashPolicyRef(base);
    const edits: ((p: ReturnType<typeof POLICY>) => void)[] = [
      (p) => (p.weights.sha256 = "1" + p.weights.sha256.slice(1)),
      (p) => (p.weights.url += "?x"),
      (p) => (p.weights.format = "onnx"),
      (p) => (p.robot = "2" + p.robot.slice(1)),
      (p) => (p.license = "Apache-2.0"),
      (p) => (p.deterministic = false),
      (p) => (p.io.controlHz = 25),
      (p) => (p.io.observation[0]!.size = 3),
      (p) => (p.io.observation[1]!.source = "sensor:line_right"),
      (p) => (p.io.action.scale[0] = 0.5000000000000001),
      (p) => (p.io.action.actuators.reverse()),
      (p) => (p.io.normalization!.std[1] = 2),
      (p) => (p.io.action.offset = [0, 0]),
    ];
    const seen = new Set([h]);
    for (const edit of edits) {
      const p = POLICY();
      edit(p);
      const hp = hashPolicyRef(p);
      expect(seen.has(hp), edit.toString()).toBe(false);
      seen.add(hp);
    }
  });

  it("sim state: a one-bit change in any number", () => {
    const s = { time: 1.25, qpos: [0, 0.1, 0.2], qvel: [1, 2, 3], act: [], ctrl: [0.5, -0.5] };
    const h = hashSimState(s);
    expect(hashSimState({ ...s, qpos: new Float64Array(s.qpos) })).toBe(h);
    const nudge = (x: number) => {
      const f = new Float64Array([x]);
      const u = new BigUint64Array(f.buffer);
      u[0]! ^= 1n;
      return f[0]!;
    };
    expect(hashSimState({ ...s, time: nudge(s.time) })).not.toBe(h);
    for (const key of ["qpos", "qvel", "ctrl"] as const) {
      for (let i = 0; i < s[key].length; i++) {
        const arr = [...s[key]];
        arr[i] = nudge(arr[i]!);
        expect(hashSimState({ ...s, [key]: arr }), `${key}[${i}]`).not.toBe(h);
      }
    }
    expect(hashSimState({ ...s, act: undefined })).not.toBe(h);
  });

  it("different kinds of thing never share a hash, even with the same JSON", () => {
    const x = { a: 1 };
    expect(new Set([hashJson(x), hashRobotSpec(x as never), hashPolicyRef(x as never)]).size).toBe(3);
  });
});

function POLICY() {
  return {
    weights: { sha256: sha256Hex("weights"), url: "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567/policy.safetensors", format: "safetensors" as "safetensors" | "onnx" },
    robot: hashRobotSpec(templateSpec("sensor-bot")),
    io: {
      observation: [
        { source: "sensor:line_left", size: 1 },
        { source: "sensor:line_left", size: 1 },
      ],
      normalization: { mean: [0, 0], std: [1, 1] },
      action: { actuators: ["left", "right"], scale: [1, 1] } as { actuators: string[]; scale: number[]; offset?: number[] },
      controlHz: 50,
    },
    license: "MIT",
    deterministic: true,
  };
}
