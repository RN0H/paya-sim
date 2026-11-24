/**
 * A8 Offerings: the curated gallery's static list (src/ui/offerings.json).
 * Every entry's link decodes with decodeShare(); every policy entry's brain
 * fingerprint, I/O and claimed result match its checked-in fixture and its
 * robot; each entry has a preview picture, plain words and known badges; and
 * the list the gallery shows leaves drafts out.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { Controller, InlineBrain } from "../../src/control/controller";
import { envScene, GoalTracker, simView, type TrackedStatus } from "../../src/envs";
import { decodeShare, payloadFromHash } from "../../src/share/link";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { findEnv } from "../../src/envs";
import { findScene } from "../../src/scenes";
import { BADGES, listed, offeringsProblems, previewPath, type OfferingsFile } from "../../src/ui/offeringsModel";
import { PLACEHOLDER_POLICY_URL, offeringRecipes } from "../../scripts/offerings-lib";

const FILE = JSON.parse(readFileSync(new URL("../../src/ui/offerings.json", import.meta.url), "utf8")) as OfferingsFile & { policyUrl: string };
const fixture = (dir: string, name: string) => readFileSync(new URL(`../fixtures/policies/${dir}/${name}`, import.meta.url));

describe("offerings.json", () => {
  it("has the right shape", () => {
    expect(offeringsProblems(FILE)).toEqual([]);
    expect(FILE.entries.length).toBeGreaterThanOrEqual(4);
  });

  it("every entry's link decodes with decodeShare()", async () => {
    for (const e of FILE.entries) {
      const payload = payloadFromHash(e.link);
      expect(payload, e.id).not.toBeNull();
      const read = await decodeShare(payload!);
      expect(read.ok, `${e.id}: ${read.ok ? "" : read.error}`).toBe(true);
      if (!read.ok) continue;
      // It opens something that ships with the site.
      const s = read.state;
      if (s.robot) expect(findEnv(s.env).id, e.id).toBe(s.env);
      else expect(findScene(s.scene).id, e.id).toBe(s.scene);
    }
  });

  it("every policy entry's brain matches its fixture", async () => {
    const policies = FILE.entries.filter((e) => e.policy);
    expect(policies.length).toBeGreaterThanOrEqual(1);
    for (const e of policies) {
      const read = await decodeShare(payloadFromHash(e.link)!);
      if (!read.ok) throw new Error(read.error);
      const { policy, result, robot } = read.state;
      expect(policy, e.id).toBeDefined();
      expect(policy!.weights.sha256, `${e.id}: weights hash`).toBe(sha256Hex(new Uint8Array(fixture(e.policy!, "model.safetensors"))));
      expect(policy!.io, `${e.id}: io`).toEqual(JSON.parse(fixture(e.policy!, "io.json").toString("utf8")));
      expect(result, `${e.id}: claimed result`).toEqual(JSON.parse(fixture(e.policy!, "claim.json").toString("utf8")));
      expect(policy!.robot, `${e.id}: made for this robot`).toBe(hashRobotSpec(robot!));
      expect(policy!.weights.url).toBe(FILE.policyUrl);
      // Listed only once the brain has a real, pinned address (the owner's upload).
      const placeholder = policy!.weights.url === PLACEHOLDER_POLICY_URL;
      expect(!!e.draft, `${e.id}: draft until uploaded`).toBe(placeholder);
      if (!placeholder) expect(policy!.weights.url).toMatch(/^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\//);
    }
  });

  it("badges are honest: only a recipe with a claim says its score can be checked, only a brain 'drives itself'", async () => {
    for (const e of FILE.entries) {
      const read = await decodeShare(payloadFromHash(e.link)!);
      if (!read.ok) throw new Error(read.error);
      expect(e.badges.includes("check"), e.id).toBe(!!read.state.result);
      expect(e.badges.includes("drives-itself"), e.id).toBe(!!read.state.policy);
      expect(e.badges.includes("program"), e.id).toBe(!!read.state.program);
      expect(new Set(e.badges).size, e.id).toBe(e.badges.length);
      for (const label of e.badges.map((b) => BADGES[b])) expect(label).not.toMatch(/verified/i);
    }
  });

  it("every entry has a small preview picture and plain words", () => {
    for (const e of FILE.entries) {
      const img = new URL(`../../public/${previewPath(e.id)}`, import.meta.url);
      expect(existsSync(img), `${e.id}: preview picture`).toBe(true);
      expect(statSync(img).size, `${e.id}: preview size`).toBeLessThan(60_000);
      // One sentence-ish line, no jargon on the card.
      expect(e.text.length, e.id).toBeLessThanOrEqual(140);
      expect(`${e.title} ${e.text}`, e.id).not.toMatch(/\b(policy|MJCF|MuJoCo|actuator|hash|seed|ONNX|safetensors|inference)\b/i);
    }
  });

  it("is what the script writes (re-run `npm run offerings` after changing scripts/offerings-lib.ts)", () => {
    const recipes = offeringRecipes(FILE.policyUrl);
    expect(FILE.entries.map((e) => e.id)).toEqual(recipes.map((r) => r.id));
    for (const [i, r] of recipes.entries()) {
      const e = FILE.entries[i]!;
      expect({ title: e.title, text: e.text, alt: e.alt, badges: e.badges }).toEqual({ title: r.title, text: r.text, alt: r.alt, badges: r.badges });
    }
  });
});

/**
 * #78: a curated recipe that comes with a program must actually work. Each
 * one is run, headless, in its own environment (the decoded link, exactly
 * as a visitor gets it) and must meet the goal before time runs out.
 */
describe("every Offering that comes with a program does what it says", () => {
  let mj: Mujoco;
  const sims: Sim[] = [];
  beforeAll(async () => {
    mj = await loadEngine();
  });
  afterAll(() => {
    while (sims.length) sims.pop()!.dispose();
  });

  const withPrograms = FILE.entries.filter((e) => e.badges.includes("program"));
  it("there are some", () => {
    expect(withPrograms.map((e) => e.id)).toEqual(expect.arrayContaining(["line-program", "maze"]));
  });

  for (const e of withPrograms) {
    it(`${e.id}: its program meets the goal within the time limit`, async () => {
      const read = await decodeShare(payloadFromHash(e.link)!);
      if (!read.ok) throw new Error(read.error);
      const { robot, env: envId, program } = read.state;
      expect(robot, e.id).toBeDefined();
      expect(program?.language, e.id).toBe("javascript");
      const env = findEnv(envId);
      const built = envScene(env, robot!);
      if (!built.ok) throw new Error(built.errors.join(" "));
      const sim = new Sim(mj, built.xml);
      sims.push(sim);
      const brain = new InlineBrain();
      const ctl = new Controller(sim, program!.code, brain);
      brain.controller = ctl;
      const tracker = new GoalTracker(env);
      let status: TrackedStatus = tracker.status;
      const steps = Math.round((env.timeLimit + 1) / sim.timestep);
      for (let i = 0; i < steps && status.state === "running"; i++) {
        expect(ctl.beforeStep()).toBe(true);
        sim.step();
        status = tracker.update(simView(sim));
      }
      expect(sim.instabilityCount(), e.id).toBe(0);
      expect(status.state, `${e.id}: ${status.message}`).toBe("success");
    }, 60_000);
  }
});

describe("offeringsModel", () => {
  it("leaves drafts out of the gallery", () => {
    const file: OfferingsFile = {
      entries: [
        { id: "a", title: "A", text: "a", alt: "a", badges: [], link: "#s=abc" },
        { id: "b", title: "B", text: "b", alt: "b", badges: [], link: "#s=abc", draft: true },
      ],
    };
    expect(listed(file).map((e) => e.id)).toEqual(["a"]);
  });

  it("finds problems in a broken file", () => {
    expect(offeringsProblems(null)).toEqual(["no entries list"]);
    const bad = { entries: [{ id: "A B", title: "", text: "x", alt: "x", badges: ["verified"], link: "https://evil.example/" }, { id: "ok", title: "t", text: "t", alt: "t", badges: [], link: "#s=x" }, { id: "ok", title: "t", text: "t", alt: "t", badges: [], link: "#s=x" }] };
    const problems = offeringsProblems(bad).join("\n");
    expect(problems).toMatch(/bad id/);
    expect(problems).toMatch(/missing title/);
    expect(problems).toMatch(/unknown badge/);
    expect(problems).toMatch(/link must be/);
    expect(problems).toMatch(/duplicate id/);
  });
});
