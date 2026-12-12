/**
 * #30: when the physics engine won't build a part, people get a plain
 * sentence, never the engine's internals ("mjMINVAL", "Element name …, id 1,
 * line 7"). The engine's own words are kept as a detail for makers, and the
 * headless checker prints them under the plain reason.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { MAX_ENGINE_DETAIL_CHARS, partCompileProblem } from "../../src/robot/compileError";
import { validateIngredient, type IngredientPackage } from "../../src/robot/ingredient";
import { readModelFile } from "../../src/robot/modelSource";
import { openPreview, partMass, startDraft } from "../../src/ui/cardEditorModel";
import { EXIT_REFUSED, runIngredientCli, terminalSafe, type CliIo } from "../../scripts/ingredient-cli";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

const bracket = () => JSON.parse(readFileSync(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url), "utf8")) as IngredientPackage;
const withShape = (xml: string) => {
  const b = bracket();
  return JSON.stringify({ ...b, shape: { kind: "mjcf", xml } });
};

/** Engine internals that must never reach a person's default view. */
const JARGON = /mjMINVAL|Element name|Element '|\bid \d|line \d|XML Error|balanceinertia|in geom\b/;

// Parts MuJoCo 3.17.0 refuses at compile time, past the fragment checks, and the plain sentence each gets.
const REFUSED: readonly (readonly [string, string, RegExp, RegExp])[] = [
  ["a part too small to weigh anything (the issue's repro)", '<geom type="box" size="1e-9 1e-9 1e-9"/><site name="mount" pos="0 0 0" size="0.004"/>', /too small or too light/, /mjMINVAL/],
  ["a part with zero mass", '<geom type="box" size="0.01 0.01 0.01" mass="0"/>', /too small or too light/, /mjMINVAL/],
  ["a shape with a zero size", '<geom type="box" size="0 0.01 0.01"/>', /size of zero or less/, /size 0 must be positive/],
  ["a shape with a negative size", '<geom type="box" size="-1 0.01 0.01"/>', /size of zero or less/, /must be positive/],
  ["a box with only two sizes", '<geom type="box" size="0.01 0.01"/>', /size of zero or less/, /size 2 must be positive/],
  ["a capsule whose two ends are the same point", '<geom type="capsule" fromto="0 0 0 0 0 0" size="0.01"/>', /starts and ends at the same point/, /fromto points too close/],
  ["a sphere placed between two points", '<geom type="sphere" size="0.01" fromto="0 0 0 0 0 0.02"/>', /between two points/, /fromto requires/],
  ["two pieces with the same name", '<geom type="box" size="0.01 0.01 0.01" name="a"/><geom type="box" size="0.01 0.01 0.01" name="a"/>', /same name/, /repeated name/],
  ["impossible inertia", '<inertial pos="0 0 0" mass="1" diaginertia="1 0.001 0.001"/><geom type="box" size="0.01 0.01 0.01"/>', /isn't physically possible.*inertia/, /inertia must satisfy/],
  ["a negative density", '<geom type="box" size="0.01 0.01 0.01" density="-5"/>', /negative weight or density/, /negative/],
  ["a colour with two numbers", '<geom type="box" size="0.01 0.01 0.01" rgba="1 1"/>', /wrong number of numbers/, /not have enough data/],
];

describe("the gate's reasons are plain words (#30)", () => {
  for (const [what, xml, plain, engine] of REFUSED) {
    it(`${what}: a plain reason, and the engine's words only as a detail`, () => {
      const r = validateIngredient(mj, withShape(xml));
      if (r.ok) throw new Error("expected a refusal");
      expect(r.reasons).toHaveLength(1);
      expect(r.reasons[0]).toMatch(plain);
      expect(r.reasons[0]).not.toMatch(JARGON);
      expect(r.details).toHaveLength(1);
      expect(r.details![0]).toMatch(engine);
    });
  }

  it("a refusal the list doesn't know still gets a plain sentence, with the engine's words kept", () => {
    const p = partCompileProblem(new Error("MuJoCo Error: Loading error: something new went wrong Element name 'ingredient', id 1, line 7"));
    expect(p.plain).toBe("The simulator couldn't build this part from its shape. Check its sizes and values.");
    expect(p.plain).not.toMatch(JARGON);
    // The location points into the gate's test scene, not the maker's file, so it's dropped.
    expect(p.engine).toBe("something new went wrong");
    expect(partCompileProblem(new Error("XML Error: attribute 'rgba' does not have enough data Element 'geom', line 9")).engine).toBe("XML Error: attribute 'rgba' does not have enough data");
    expect(partCompileProblem("plain string").engine).toBe("plain string");
    expect(partCompileProblem(undefined).plain).toMatch(/couldn't build this part/);
  });

  it("the engine detail drops control and direction-override characters, and is capped", () => {
    const p = partCompileProblem(new Error(`repeated name 'a‮b\u0007c' ${"x".repeat(5000)}`));
    expect(p.plain).toMatch(/same name/);
    expect(p.engine).not.toMatch(/[\u0000-\u001f‪-‮⁦-⁩]/);
    expect(p.engine.length).toBeLessThanOrEqual(MAX_ENGINE_DETAIL_CHARS);
  });

  it("a hostile message is mapped quickly", () => {
    const t = performance.now();
    for (let i = 0; i < 20; i++) partCompileProblem(new Error(`attribute ${"a ".repeat(100_000)}`));
    expect(performance.now() - t).toBeLessThan(500);
  });

  it("the plain sentences say nothing the engine sends (a part's own names never reach them)", () => {
    const p = partCompileProblem(new Error("XML Error: Error: repeated name 'ing_<b>call me</b>' in geom Element 'geom', line 11"));
    expect(p.plain).toBe("Two pieces of the part have the same name. Give each one its own name.");
  });
});

describe("the card editor uses the same plain words (#30)", () => {
  it("an uploaded MJCF part with a zero-sized shape says so plainly", async () => {
    const xml = '<mujoco><worldbody><body name="tiny"><geom type="box" size="0.02 0.02 0.02"/></body></worldbody></mujoco>';
    const model = await readModelFile("tiny.xml", new TextEncoder().encode(xml));
    if (!model.ok) throw new Error(model.reasons.join(" "));
    const part = startDraft(mj, "tiny.xml", model.value);
    if (!part.ok) throw new Error(part.reasons.join(" "));
    // Swap in a shape the engine refuses, as a person editing the file and re-uploading would.
    const tiny = { ...part.value, model: { ...part.value.model, shape: { kind: "mjcf" as const, xml: '<geom type="box" size="0 0.02 0.02"/>' } } };
    for (const r of [openPreview(mj, tiny), partMass(mj, tiny)]) {
      if (r.ok) throw new Error("expected a refusal");
      expect(r.reasons[0]).toMatch(/size of zero or less/);
      expect(r.reasons.join(" ")).not.toMatch(JARGON);
      expect(r.details?.[0]).toMatch(/size 0 must be positive/);
    }
  });
});

describe("the headless checker (#30)", () => {
  function io(files: Record<string, string>): CliIo & { text: () => string } {
    const out: string[] = [];
    return {
      readFile: (p: string) => {
        if (!(p in files)) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
        return new TextEncoder().encode(files[p]!);
      },
      writeFile: () => {
        throw new Error("no writes in this test");
      },
      exists: (p: string) => p in files,
      out: (s: string) => out.push(s),
      err: (s: string) => out.push(s),
      engine: async () => mj,
      text: () => out.join("\n"),
    };
  }

  it("prints the plain reason first, then the engine's own words, and --json carries both", async () => {
    const files = { "tiny-geom.json": withShape('<geom type="box" size="1e-9 1e-9 1e-9"/><site name="mount" pos="0 0 0" size="0.004"/>') };
    const plain = io(files);
    expect(await runIngredientCli(["check", "tiny-geom.json"], plain)).toBe(EXIT_REFUSED);
    expect(plain.text()).toMatch(/REFUSED tiny-geom\.json:\n {3}1\. The part is too small or too light to simulate\. Make it bigger or give it a mass\.\n {3}The physics engine said: mass and inertia of moving bodies must be larger than mjMINVAL/);
    const json = io(files);
    expect(await runIngredientCli(["check", "tiny-geom.json", "--json"], json)).toBe(EXIT_REFUSED);
    const result = JSON.parse(json.text()) as { results: { reasons: string[]; details?: string[] }[] };
    expect(result.results[0]!.reasons).toEqual(["The part is too small or too light to simulate. Make it bigger or give it a mass."]);
    expect(result.results[0]!.details?.[0]).toMatch(/mjMINVAL/);
    expect(result.results[0]!.details?.[0]).not.toMatch(/line \d/);
  });

  it("a hostile file can't send escape sequences to the terminal through a quoted value", async () => {
    const files = { "evil.json": withShape('<geom type="box" size="0.01 0.01 0.01" pos="\u001b[2J\u001b]0;x\u0007\u009b31m"/>') };
    const cli = io(files);
    expect(await runIngredientCli(["check", "evil.json"], cli)).toBe(EXIT_REFUSED);
    expect(cli.text()).toMatch(/REFUSED evil\.json:\n {3}1\. /);
    expect(cli.text()).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
    expect(terminalSafe("ok\nOK forged.json: passed")).toBe("okOK forged.json: passed");
  });
});
