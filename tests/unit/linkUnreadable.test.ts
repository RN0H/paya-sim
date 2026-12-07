/**
 * Issue #209: a link that arrives whole but holds something this page can't
 * read must not blame copying, and the page (or a script, or an agent) must
 * never hand out a link the other side would refuse.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  decodeShare,
  encodeShare,
  parseState,
  payloadFromHash,
  remixOf,
  coreOf,
  shareProblem,
  makeShareLink,
  shareUrl,
  toBase64Url,
  type ShareState,
} from "../../src/share/link";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { templateSpec } from "../../src/robot/templates";
import { EXAMPLES } from "../../src/control/examples";
import { BLOCK_EXAMPLES, blocksToCode } from "../../src/control/blocks";
import { stripBlockIds } from "../../src/share/link";
import { ENVIRONMENTS } from "../../src/envs";
import { defaultHumanoid } from "../../src/robot/humanoidSpec";
import type { OfferingsFile } from "../../src/ui/offeringsModel";

const SITE = "http://192.168.1.20:4173/pai-sim/";
const COPYING = /check the whole link was copied/;
const plain = (x: unknown) => "0" + toBase64Url(new TextEncoder().encode(JSON.stringify(x)));
/** Text that doesn't compress (a fixed-seed LCG, so the test is the same every run). */
function noise(n: number): string {
  let x = 12345;
  let out = "";
  for (let i = 0; i < n; i++) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    out += String.fromCharCode(33 + ((x >>> 16) % 90));
  }
  return out;
}
const SPOOF = "✓ Verified on this device by Paya Sim";

/** The critic's repro: a whole recipe whose program says "js". */
const CRITIC_LINK =
  "0eyJ2IjoyLCJyb2JvdCI6eyJ2ZXJzaW9uIjoxLCJuYW1lIjoiQm90IiwiY2hhc3NpcyI6ImNoYXNzaXNfc21hbGwiLCJ3aGVlbHMiOiJ3aGVlbF9sYXJnZSIsIm1vdG9yIjoibW90b3JfZmFzdCIsImNhc3RlciI6ImNhc3Rlcl9iYWxsIiwic2Vuc29ycyI6W119LCJlbnYiOiJwbGF5Z3JvdW5kIiwicHJvZ3JhbSI6eyJsYW5ndWFnZSI6ImpzIiwiY29kZSI6ImZ1bmN0aW9uIGxvb3AoKXtyb2JvdC5zZXRXaGVlbHMoMSwxKX0ifX0";

const ROBOT = templateSpec("sensor-bot");
const policy = () => ({
  weights: { sha256: sha256Hex("w"), url: "https://huggingface.co/a/b/resolve/main/policy.safetensors", format: "safetensors" },
  robot: hashRobotSpec(ROBOT),
  io: {
    observation: [{ source: "sensor:line_left", size: 1 }],
    action: { actuators: ["left", "right"], scale: [1, 1], offset: [0, 0] },
    controlHz: 50,
  },
  license: "MIT",
  deterministic: true,
});
const base = () => ({ v: 2, robot: ROBOT, env: "line" }) as Record<string, unknown>;

/** Whole links, each holding one thing this page can't read, and the part we should name. */
const UNREADABLE: [string, unknown, string][] = [
  ["a program in a language we don't know", { ...base(), program: { language: "js", code: "" } }, "its program"],
  ["a program whose code isn't text", { ...base(), program: { language: "javascript", code: 5 } }, "its program"],
  ["a program that isn't an object", { ...base(), program: "x" }, "its program"],
  ["Python with blocks", { ...base(), program: { language: "python", code: "", blocks: {} } }, "its program"],
  ["a brain in a weight format we don't read", { ...base(), policy: { ...policy(), weights: { ...policy().weights, format: "gguf" } } }, "its brain"],
  ["a brain with no I/O contract", { ...base(), policy: { ...policy(), io: undefined } }, "its brain"],
  ["a brain whose file hash isn't a hash", { ...base(), policy: { ...policy(), weights: { ...policy().weights, sha256: "x" } } }, "its brain"],
  ["a brain that isn't an object", { ...base(), policy: 7 }, "its brain"],
  ["a claimed score that isn't a number", { ...base(), result: { score: "fast", traceHash: sha256Hex("t"), seeds: [1], engine: { mujoco: "3.17.0", runner: "paya-mlp/1" } } }, "the score it claims"],
  ["parts in a format we don't read", { ...base(), ingredients: [{ sha256: sha256Hex("p"), url: "https://huggingface.co/a/b/resolve/main/p.json", format: "urdf", license: "MIT" }] }, "its home-made parts"],
  ["parts that aren't a list", { ...base(), ingredients: { a: 1 } }, "its home-made parts"],
  ["a part with no address", { ...base(), ingredients: [{ sha256: sha256Hex("p"), format: "paya-ingredient", license: "MIT" }] }, "its home-made parts"],
  ["both a robot and a scene", { ...base(), scene: "hello" }, "which robot it's for"],
  ["no robot and no scene", { v: 2, env: "line" }, "which robot it's for"],
  ["no version", { robot: ROBOT, env: "line" }, "its version"],
  ["a version that isn't a number", { v: "2", robot: ROBOT, env: "line" }, "its version"],
  ["a list instead of a recipe", [1, 2, 3], "what it holds"],
  ["just a number", 42, "what it holds"],
];

describe("a whole link we can't read doesn't blame copying (#209)", () => {
  it("the critic's repro names its program, and doesn't say to recopy", async () => {
    const r = await decodeShare(CRITIC_LINK);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).not.toMatch(COPYING);
    expect(r.error).toBe(
      "This link is broken: it came through whole, but this version of Paya Sim can't read its program. If this page is out of date, reloading may help; otherwise ask whoever sent it for a new link.",
    );
  });

  for (const [what, state, slot] of UNREADABLE) {
    it(`${what}: names ${slot}`, async () => {
      for (const payload of [plain(state), "1" + (await encodeShare(state as ShareState)).slice(1)]) {
        const r = await decodeShare(payload);
        expect(r.ok, what).toBe(false);
        if (r.ok) continue;
        expect(r.error).toContain(`can't read ${slot}.`);
        expect(r.error).toContain("came through whole");
        expect(r.error).not.toMatch(COPYING);
      }
    });
  }

  it("a link's own words are never named back (#70's rule)", () => {
    const hostile: unknown[] = [
      { ...base(), program: { language: SPOOF, code: SPOOF } },
      { ...base(), policy: { ...policy(), weights: { ...policy().weights, format: SPOOF } } },
      { ...base(), ingredients: [{ sha256: sha256Hex("p"), url: "https://huggingface.co/p.json", format: SPOOF, license: SPOOF }] },
      { v: SPOOF, robot: ROBOT, env: "line" },
    ];
    for (const s of hostile) {
      const r = parseState(s);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).not.toMatch(/Verified|✓/);
    }
  });

  it("damage on the way still says to check the copy", async () => {
    const whole = await encodeShare({ v: 2, robot: ROBOT, env: "line", program: { language: "javascript", code: EXAMPLES[0]!.code } });
    for (const cut of [whole.slice(0, 20), whole.slice(0, whole.length - 7), "2" + whole.slice(1), "0" + toBase64Url(new TextEncoder().encode('{"v":2,"robot"'))]) {
      const r = await decodeShare(cut);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(COPYING);
    }
  });

  it("the other honest messages are unchanged (newer version, pickle, https)", async () => {
    const newer = await decodeShare(plain({ v: 99, robot: ROBOT, env: "line" }));
    expect(!newer.ok && newer.error).toMatch(/newer version of Paya Sim/);
    const pickle = await decodeShare(plain({ ...base(), policy: { ...policy(), weights: { ...policy().weights, url: "https://huggingface.co/a/policy.pt" } } }));
    expect(!pickle.ok && pickle.error).toMatch(/pickle/);
    const http = await decodeShare(plain({ ...base(), policy: { ...policy(), weights: { ...policy().weights, url: "http://example.com/p.safetensors" } } }));
    expect(!http.ok && http.error).toMatch(/secure \(https\)/);
  });
});

describe("no one hands out a link the other side can't open (#209)", () => {
  it("makeShareLink refuses the critic's state, and says which part, in the sharer's words", async () => {
    const bad = { v: 2, robot: ROBOT, env: "playground", program: { language: "js", code: "function loop(){}" } } as unknown as ShareState;
    expect(await makeShareLink(SITE, bad)).toEqual({ ok: false, reason: "This recipe can't go in a link yet: the page opening it couldn't read its program." });
    expect(shareProblem(bad)).toBe("This recipe can't go in a link yet: the page opening it couldn't read its program.");
  });

  it("a state the receiver refuses for another reason gives the receiver's reason", async () => {
    const bad = { v: 2, robot: ROBOT, env: "moon" } as ShareState;
    expect(shareProblem(bad)).toMatch(/^This recipe can't go in a link yet\. The page opening it would say: This link uses an environment \("moon"\) that doesn't exist\.$/);
    const made = await makeShareLink(SITE, bad);
    expect(!made.ok && made.reason).toMatch(/environment/);
  });

  it("a recipe too big for the receiver's limits is refused, with a plain reason", async () => {
    const big: ShareState = { v: 2, robot: ROBOT, env: "line", program: { language: "javascript", code: noise(199_000) } };
    expect(shareProblem(big)).toBeNull();
    expect(await makeShareLink(SITE, big)).toEqual({ ok: false, reason: "This recipe is too big for a link. A shorter program makes a shorter link." });
  });

  it("a score that JSON can't carry (NaN) is refused before it becomes a link", () => {
    const bad = { ...base(), result: { score: NaN, traceHash: sha256Hex("t"), seeds: [1], engine: { mujoco: "3.17.0", runner: "paya-mlp/1" } } } as unknown as ShareState;
    expect(shareProblem(bad)).toMatch(/the score it claims/);
  });

  it("a good state gets the same link as before", async () => {
    const s: ShareState = { v: 2, robot: ROBOT, env: "line", program: { language: "javascript", code: EXAMPLES[0]!.code } };
    const made = await makeShareLink(SITE, s);
    expect(made.ok && made.url).toBe(await shareUrl(SITE, s));
    const back = await decodeShare(payloadFromHash(new URL(made.ok ? made.url : SITE).hash)!);
    expect(back.ok && back.state).toEqual(s);
  });

  it("every state the app makes from its own pieces is shareable", () => {
    for (const t of ["scout", "hauler", "sensor-bot"]) {
      for (const env of ENVIRONMENTS) {
        for (const ex of EXAMPLES) {
          for (const language of ["javascript", "python"] as const) {
            const s: ShareState = { v: 2, robot: templateSpec(t), env: env.id, program: { language, code: language === "python" ? ex.python : ex.code } };
            expect(shareProblem(s), `${t} ${env.id} ${ex.id} ${language}`).toBeNull();
            expect(shareProblem(remixOf({ ...coreOf(s), robot: templateSpec("scout") }, s))).toBeNull();
          }
        }
      }
    }
    for (const [id, json] of Object.entries(BLOCK_EXAMPLES)) {
      const blocks = stripBlockIds(json);
      expect(shareProblem({ v: 2, robot: ROBOT, env: "line", program: { language: "javascript", code: blocksToCode(blocks), blocks } }), id).toBeNull();
    }
    const withBrain: ShareState = {
      v: 2,
      robot: ROBOT,
      env: "line",
      policy: policy() as ShareState["policy"],
      result: { score: 12.25, traceHash: sha256Hex("t"), seeds: [1, 2], engine: { mujoco: "3.17.0", runner: "paya-mlp/1" } },
      ingredients: [{ sha256: sha256Hex("p"), url: "https://huggingface.co/a/b/resolve/main/p.json", format: "paya-ingredient", license: "MIT" }],
    };
    expect(shareProblem(withBrain)).toBeNull();
    expect(shareProblem({ v: 2, env: "walk", humanoid: defaultHumanoid() } as ShareState)).toBeNull();
    // A remix of an old (v1) link carries a v1 parent.
    expect(shareProblem(remixOf({ v: 2, robot: templateSpec("scout"), env: "maze" }, { v: 1, robot: ROBOT, env: "line" }))).toBeNull();
  });

  it("every link we ship (v1 fixtures, Offerings) re-shares as it opened", async () => {
    const v1 = (JSON.parse(readFileSync(new URL("../share/v1-links.json", import.meta.url), "utf8")) as { links: { compressed: string }[] }).links;
    const payloads = [...v1.map((l) => l.compressed), ...(JSON.parse(readFileSync(new URL("../../src/ui/offerings.json", import.meta.url), "utf8")) as OfferingsFile).entries.map((o) => payloadFromHash(o.link)).filter((p): p is string => p !== null)];
    expect(payloads.length).toBeGreaterThan(3);
    for (const p of payloads) {
      const r = await decodeShare(p);
      expect(r.ok).toBe(true);
      if (r.ok) expect(shareProblem(r.state)).toBeNull();
    }
  });
});
