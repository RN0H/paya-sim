/**
 * A9 (agent route): the headless ingredient checker a person's own agent
 * runs (scripts/ingredient-cli.ts), the file it's built into
 * (dist/tools/paya-ingredient.mjs, run here with plain Node from outside the
 * repo), and the agent guide (docs/agents/ingredient-skill.md): its rules
 * match the validator's and its examples pass it.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import {
  COLLISION_SHAPES,
  fromBase64,
  JOINT_TYPES,
  MATERIALS,
  MAX_ATTACHMENTS,
  MAX_EXTENT_M,
  MAX_LICENSE_CHARS,
  MAX_MASS_KG,
  MAX_MJCF_CHARS,
  MAX_MJCF_DEPTH,
  MAX_MJCF_ELEMENTS,
  MAX_NAME_CHARS,
  MAX_PACKAGE_BYTES,
  MAX_STL_BYTES,
  MAX_TRIANGLES,
  MIN_EXTENT_M,
  validateIngredient,
  type IngredientPackage,
} from "../../src/robot/ingredient";
import { ANGLES_NOTE, EXIT_OK, EXIT_REFUSED, EXIT_USAGE, runIngredientCli, starterCard, type CliIo } from "../../scripts/ingredient-cli";
import { TOOL_FILES } from "../../vite.tools.config";

let mj: Mujoco;
let dir: string;
// Nothing is sent anywhere: any network call during these tests fails them.
const realFetch = globalThis.fetch;
let fetchCalls = 0;
beforeAll(async () => {
  mj = await loadEngine();
  dir = mkdtempSync(join(tmpdir(), "paya-cli-"));
  globalThis.fetch = (() => {
    fetchCalls++;
    return Promise.reject(new Error("no network in the ingredient checker"));
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
  rmSync(dir, { recursive: true, force: true });
  expect(fetchCalls).toBe(0);
});

const FIXTURES = new URL("../fixtures/ingredients/", import.meta.url);
const fixturePath = (name: string) => new URL(name, FIXTURES).pathname;
const fixtureJson = (name: string) => JSON.parse(readFileSync(fixturePath(name), "utf8")) as IngredientPackage;

/** Runs the CLI against the real file system, capturing what it prints. */
async function run(...argv: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    readFile: (p) => readFileSync(p),
    writeFile: (p, t, replace) => writeFileSync(p, t, { flag: replace ? "w" : "wx" }),
    exists: (p) => existsSync(p),
    out: (t) => out.push(t),
    err: (t) => err.push(t),
    engine: async () => mj,
  };
  const code = await runIngredientCli(argv, io);
  return { code, out: out.join("\n"), err: err.join("\n") };
}

/** The wheel fixture's STL, as a plain .stl file, and its card. */
function wheelFiles(): { stl: string; card: string } {
  const pkg = fixtureJson("wheel-stl.json");
  const stl = join(dir, "wheel.stl");
  writeFileSync(stl, fromBase64((pkg.shape as { data: string }).data)!);
  const card = join(dir, "wheel-card.json");
  writeFileSync(card, JSON.stringify(pkg.card));
  return { stl, card };
}

describe("check", () => {
  it("accepts the valid fixtures and says so plainly", async () => {
    const r = await run("check", fixturePath("wheel-stl.json"), fixturePath("bracket-mjcf.json"));
    expect(r.code).toBe(EXIT_OK);
    expect(r.out).toContain('"Chunky wheel" passed every check');
    expect(r.out).toContain('"L bracket" passed every check');
    expect(r.out).toMatch(/128 triangles/);
  });

  it("refuses each bad fixture with the validator's own reason, and exits 1", async () => {
    for (const [name, reason] of [
      ["missing-license.json", /needs a license/],
      ["oversized-mesh.json", /too many triangles/],
      ["blows-up.json", /blew up in the physics test/],
    ] as const) {
      const r = await run("check", fixturePath(name), "--json");
      expect(r.code, name).toBe(EXIT_REFUSED);
      const result = JSON.parse(r.out) as { ok: boolean; results: { ok: boolean; reasons: string[] }[] };
      expect(result.ok).toBe(false);
      expect(result.results[0]!.reasons.join(" ")).toMatch(reason);
      const direct = validateIngredient(mj, readFileSync(fixturePath(name)));
      expect(direct.ok ? [] : direct.reasons).toEqual(result.results[0]!.reasons);
    }
  });

  it("one refused file among several makes the whole run exit 1", async () => {
    const r = await run("check", fixturePath("wheel-stl.json"), fixturePath("missing-license.json"));
    expect(r.code).toBe(EXIT_REFUSED);
    expect(r.out).toMatch(/OK .*wheel-stl\.json/);
    expect(r.out).toMatch(/REFUSED .*missing-license\.json:\n {3}1\. The card needs a license/);
  });

  it("gives JSON an agent can read", async () => {
    const r = await run("check", fixturePath("wheel-stl.json"), "--json");
    expect(JSON.parse(r.out)).toEqual({
      ok: true,
      results: [{ file: fixturePath("wheel-stl.json"), ok: true, reasons: [], name: "Chunky wheel", massKg: expect.any(Number), triangles: 128 }],
    });
  });

  it("a missing file is a file problem (exit 2), and the other files are still checked", async () => {
    const r = await run("check", fixturePath("wheel-stl.json"), join(dir, "nope.json"), "--json");
    expect(r.code).toBe(EXIT_USAGE);
    const result = JSON.parse(r.out) as { ok: boolean; results: { ok: boolean; reasons: string[] }[] };
    expect(result.ok).toBe(false);
    expect(result.results[0]!.ok).toBe(true);
    expect(result.results[1]!.reasons[0]).toContain("There's no file called");
    const folder = await run("check", dir);
    expect(folder.code).toBe(EXIT_USAGE);
    expect(folder.out).toContain("is a folder, not a file");
    expect(folder.err).not.toContain("Usage:");
  });

  it("refuses programs and pickles by content, whatever they're called", async () => {
    const elf = join(dir, "sneaky.json");
    writeFileSync(elf, Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]));
    const pickle = join(dir, "weights.json");
    writeFileSync(pickle, Uint8Array.from([0x80, 0x04, 0x95, 0, 0]));
    const r = await run("check", elf, pickle);
    expect(r.code).toBe(EXIT_REFUSED);
    expect(r.out).toContain("Linux program");
    expect(r.out).toContain("Python pickle");
  });
});

describe("pack", () => {
  it("turns an STL and a card into the same ingredient the fixture is, and checks it", async () => {
    const { stl, card } = wheelFiles();
    const r = await run("pack", stl, "--card", card);
    expect(r.code, r.out + r.err).toBe(EXIT_OK);
    const out = join(dir, "wheel.ingredient.json");
    expect(r.out).toContain(`Wrote ${out}`);
    expect(r.out).toContain("Open file");
    const packed = JSON.parse(readFileSync(out, "utf8")) as IngredientPackage;
    expect(packed).toEqual(fixtureJson("wheel-stl.json"));
    const again = await run("check", out);
    expect(again.code).toBe(EXIT_OK);
  });

  it("never replaces a file unless asked to", async () => {
    const { stl, card } = wheelFiles();
    const out = join(dir, "keep-me.json");
    writeFileSync(out, "precious");
    const r = await run("pack", stl, "--card", card, "--out", out);
    expect(r.code).toBe(EXIT_USAGE);
    expect(r.err).toContain("already exists");
    expect(readFileSync(out, "utf8")).toBe("precious");
    const forced = await run("pack", stl, "--card", card, "--out", out, "--force");
    expect(forced.code).toBe(EXIT_OK);
    expect(JSON.parse(readFileSync(out, "utf8")).format).toBe("paya-ingredient");
  });

  it("writes nothing when the part is refused", async () => {
    const { stl } = wheelFiles();
    const card = join(dir, "no-license.json");
    const { license: _drop, ...rest } = fixtureJson("wheel-stl.json").card;
    writeFileSync(card, JSON.stringify(rest));
    const out = join(dir, "refused.ingredient.json");
    const r = await run("pack", stl, "--card", card, "--out", out);
    expect(r.code).toBe(EXIT_REFUSED);
    expect(r.out).toContain("needs a license");
    expect(existsSync(out)).toBe(false);
  });

  it("packs an MJCF model with the starter MJCF card", async () => {
    const xml = join(dir, "bumper.xml");
    writeFileSync(
      xml,
      `<mujoco model="bumper"><worldbody><body name="bumper"><geom type="box" size="0.05 0.01 0.01"/></body></worldbody></mujoco>`,
    );
    const card = join(dir, "mjcf-card.json");
    writeFileSync(card, JSON.stringify(starterCard("mjcf")));
    const r = await run("pack", xml, "--card", card, "--json");
    expect(r.code, r.out + r.err).toBe(EXIT_OK);
    const pkg = JSON.parse(readFileSync(join(dir, "bumper.ingredient.json"), "utf8")) as IngredientPackage;
    expect(pkg.shape.kind).toBe("mjcf");
    expect(pkg.card.name).toBe("My part");
  });

  it("the starter STL card works with a millimetre STL as it is", async () => {
    const { stl } = wheelFiles();
    const card = join(dir, "starter.json");
    const printed = await run("card");
    expect(printed.code).toBe(EXIT_OK);
    expect(JSON.parse(printed.out)).toEqual(starterCard("stl"));
    writeFileSync(card, printed.out);
    const r = await run("pack", stl, "--card", card, "--out", join(dir, "starter.ingredient.json"));
    expect(r.code, r.out + r.err).toBe(EXIT_OK);
  });

  it("reads a whole model's angles as MuJoCo does (degrees by default), and says so", async () => {
    const arm = (compiler: string) =>
      `<mujoco>${compiler}<worldbody><body name="arm"><geom type="box" size="0.05 0.01 0.01" euler="0 0 90"/></body></worldbody></mujoco>`;
    const card = join(dir, "arm-card.json");
    writeFileSync(card, JSON.stringify(starterCard("mjcf")));
    const deg = join(dir, "arm-deg.xml");
    writeFileSync(deg, arm(""));
    const r = await run("pack", deg, "--card", card);
    expect(r.code, r.out + r.err).toBe(EXIT_OK);
    expect(r.out).toContain(`Note: ${ANGLES_NOTE}`);
    const xml = (JSON.parse(readFileSync(join(dir, "arm-deg.ingredient.json"), "utf8")) as { shape: { xml: string } }).shape.xml;
    expect(xml).toMatch(/euler="0 0 1\.5707963/);
    const rad = join(dir, "arm-rad.xml");
    writeFileSync(rad, arm(`<compiler angle="radian"/>`).replace('euler="0 0 90"', 'euler="0 0 1.5"'));
    expect((await run("pack", rad, "--card", card)).code).toBe(EXIT_OK);
    expect(readFileSync(join(dir, "arm-rad.ingredient.json"), "utf8")).toContain('euler=\\"0 0 1.5\\"');
  });

  it("a refusal names the model file, and an ingredient file is pointed to check", async () => {
    const { card } = wheelFiles();
    const bad = join(dir, "broken.stl");
    writeFileSync(bad, "solid nothing\nendsolid nothing\n");
    const r = await run("pack", bad, "--card", card);
    expect(r.code).toBe(EXIT_REFUSED);
    expect(r.out).toMatch(new RegExp(`^REFUSED ${bad}:`));
    expect(existsSync(join(dir, "broken.ingredient.json"))).toBe(false);
    const json = await run("pack", fixturePath("wheel-stl.json"), "--card", card);
    expect(json.code).toBe(EXIT_USAGE);
    expect(json.err).toContain('use "check"');
  });

  it("takes --out=<file> as well as --out <file>", async () => {
    const { stl, card } = wheelFiles();
    const out = join(dir, "equals.json");
    expect((await run("pack", stl, `--card=${card}`, `--out=${out}`)).code).toBe(EXIT_OK);
    expect(existsSync(out)).toBe(true);
  });

  it("refuses a compiled .mjb model and a card that isn't an object", async () => {
    const { stl } = wheelFiles();
    const mjb = join(dir, "model.mjb");
    writeFileSync(mjb, Uint8Array.from([0x31, 0xd4, 0, 0, 1, 2, 3, 4]));
    const card = join(dir, "card.json");
    writeFileSync(card, JSON.stringify(starterCard("stl")));
    const r = await run("pack", mjb, "--card", card, "--out", join(dir, "mjb.json"));
    expect(r.code).toBe(EXIT_REFUSED);
    expect(existsSync(join(dir, "mjb.json"))).toBe(false);
    const list = join(dir, "list.json");
    writeFileSync(list, "[1, 2]");
    const bad = await run("pack", stl, "--card", list, "--out", join(dir, "x.json"));
    expect(bad.code).toBe(EXIT_USAGE);
    expect(bad.err).toContain("one JSON object");
  });
});

describe("usage", () => {
  it("explains itself, and exits 2 on anything it doesn't understand", async () => {
    expect((await run("help")).code).toBe(EXIT_OK);
    expect((await run("help")).out).toContain("nothing is sent anywhere");
    for (const argv of [[], ["bake"], ["check"], ["check", "x.json", "--frobnicate"], ["check", "x.json", "--card", "c.json"], ["card", "--force"], ["card", "--out", "z"], ["pack", "a.stl"], ["pack", "a.stl", "--card"], ["card", "extra"]]) {
      const r = await run(...argv);
      expect(r.code, argv.join(" ")).toBe(EXIT_USAGE);
      expect(r.err).toContain("Usage:");
    }
    // With --json, stdout is always one JSON object, even for a usage mistake.
    const r = await run("pack", "--json");
    expect(r.code).toBe(EXIT_USAGE);
    expect(JSON.parse(r.out)).toEqual({ ok: false, error: expect.stringContaining("exactly one model file") });
  });
});

describe("the built checker", () => {
  it("runs with plain Node from a folder outside the repo, with only its own two files", async () => {
    const out = mkdtempSync(join(tmpdir(), "paya-tool-"));
    try {
      await build({ configFile: new URL("../../vite.tools.config.ts", import.meta.url).pathname, logLevel: "silent", build: { outDir: out, emptyOutDir: true } });
      for (const f of TOOL_FILES) expect(existsSync(join(out, f)), f).toBe(true);
      // Only the checker and the wasm are needed: run it from its own folder.
      const node = (args: string[]) => {
        try {
          return { code: 0, out: execFileSync(process.execPath, [join(out, "paya-ingredient.mjs"), ...args], { cwd: out, encoding: "utf8" }) };
        } catch (e) {
          const x = e as { status: number; stdout: string };
          return { code: x.status, out: x.stdout };
        }
      };
      const ok = node(["check", fixturePath("wheel-stl.json"), fixturePath("bracket-mjcf.json"), "--json"]);
      expect(ok.code).toBe(EXIT_OK);
      expect(JSON.parse(ok.out).results.map((r: { name: string }) => r.name)).toEqual(["Chunky wheel", "L bracket"]);
      const { stl, card } = wheelFiles();
      const packedPath = join(dir, "built.ingredient.json");
      expect(node(["pack", stl, "--card", card, "--out", packedPath]).code).toBe(EXIT_OK);
      expect(JSON.parse(readFileSync(packedPath, "utf8"))).toEqual(fixtureJson("wheel-stl.json"));
      expect(node(["pack", stl, "--card", card, "--out", packedPath]).code).toBe(EXIT_USAGE); // never replaced silently
      const refused = node(["check", fixturePath("blows-up.json")]);
      expect(refused.code).toBe(EXIT_REFUSED);
      expect(refused.out).toContain("blew up");
      // The same mass as in the page's validator: same code, same engine.
      const direct = validateIngredient(mj, readFileSync(fixturePath("wheel-stl.json")));
      expect(direct.ok && Number(direct.value.drop.mass.toPrecision(4))).toBe(JSON.parse(ok.out).results[0].massKg);
      // Without its wasm, it says so plainly (not MuJoCo's own wall of text).
      const alone = mkdtempSync(join(tmpdir(), "paya-alone-"));
      try {
        copyFileSync(join(out, "paya-ingredient.mjs"), join(alone, "paya-ingredient.mjs"));
        let err = "";
        let code = 0;
        try {
          execFileSync(process.execPath, [join(alone, "paya-ingredient.mjs"), "check", fixturePath("wheel-stl.json")], { encoding: "utf8", stdio: "pipe" });
        } catch (e) {
          ({ status: code, stderr: err } = e as { status: number; stderr: string });
        }
        expect(code).toBe(EXIT_USAGE);
        expect(err).toContain("needs mujoco.wasm in the same folder");
        expect(err).not.toMatch(/emscripten|Aborted/i);
      } finally {
        rmSync(alone, { recursive: true, force: true });
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("the agent guide", () => {
  const guide = readFileSync(new URL("../../docs/agents/ingredient-skill.md", import.meta.url), "utf8");
  const example = (tag: string): unknown => {
    const m = new RegExp(`<!-- example:${tag} -->\\s*\`\`\`json\\n([\\s\\S]*?)\`\`\``).exec(guide);
    expect(m, tag).not.toBeNull();
    return JSON.parse(m![1]!);
  };

  it("its complete example package passes the checker", () => {
    const v = validateIngredient(mj, JSON.stringify(example("package")));
    expect(v.ok ? "ok" : v.reasons.join(" | ")).toBe("ok");
  });

  it("its example card makes a valid ingredient with the wheel STL", async () => {
    const { stl } = wheelFiles();
    const card = join(dir, "guide-card.json");
    writeFileSync(card, JSON.stringify(example("card-stl")));
    const r = await run("pack", stl, "--card", card, "--out", join(dir, "guide.ingredient.json"));
    expect(r.code, r.out).toBe(EXIT_OK);
  });

  it("its card table names every material, joint type and collision shape the validator knows", () => {
    const row = (field: string) => guide.split("\n").find((l) => l.startsWith(`| \`${field}\` |`)) ?? "";
    for (const word of Object.keys(MATERIALS)) expect(row("material"), word).toContain(`\`${word}\``);
    for (const word of JOINT_TYPES) expect(row("joint"), word).toContain(`\`${word}\``);
    for (const word of COLLISION_SHAPES) expect(row("collision"), word).toContain(`\`${word}\``);
  });

  it("its limits table matches the validator's limits", () => {
    const mb = (n: number) => `${Number((n / 1e6).toFixed(1))} MB`;
    const en = (n: number) => n.toLocaleString("en-US");
    expect(guide).toContain(`| Ingredient file | ${mb(MAX_PACKAGE_BYTES)} |`);
    expect(guide).toContain(`| STL mesh | ${mb(MAX_STL_BYTES)}, ${en(MAX_TRIANGLES)} triangles |`);
    expect(guide).toContain(`| STL mesh size | at most ${MAX_EXTENT_M} m across, at least ${MIN_EXTENT_M * 1000} mm |`);
    expect(guide).toContain(`| Mass | 0.001 kg to ${MAX_MASS_KG} kg |`);
    expect(guide).toContain(`| Attachment points | ${MAX_ATTACHMENTS} |`);
    expect(guide).toContain(`| MJCF fragment | ${en(MAX_MJCF_CHARS)} characters, ${MAX_MJCF_ELEMENTS} elements, nested at most ${MAX_MJCF_DEPTH} deep |`);
    expect(guide).toContain(`| Name, license | ${MAX_NAME_CHARS} characters, ${MAX_LICENSE_CHARS} characters |`);
    expect(guide).toContain(`One JSON file (UTF-8, at most ${mb(MAX_PACKAGE_BYTES)})`);
  });

  it("says angles are radians in a package and explains how a whole model's angles are read", () => {
    expect(guide).toMatch(/angles in \*\*radians\*\*/);
    expect(guide).toContain('<compiler angle="radian"/>');
  });

  it("every MJCF element and attribute it lists is accepted, and the ones it rules out are refused", () => {
    const mjcfSection = guide.slice(guide.indexOf("## MJCF parts"));
    const rows = [...mjcfSection.matchAll(/^\| `(geom|site|body|joint|inertial)` \| (.+) \|$/gm)];
    expect(rows.map((r) => r[1])).toEqual(["geom", "site", "body", "joint", "inertial"]);
    const values: Record<string, string> = { name: "x", type: "", limited: "true", size: "0.01 0.01 0.01", fromto: "0 0 0 0 0 0.02", quat: "1 0 0 0", euler: "0 0 0", axisangle: "0 0 1 0", pos: "0 0 0", axis: "0 0 1", rgba: "1 1 1 1", range: "-1 1", diaginertia: "0.001 0.001 0.001", fullinertia: "0.001 0.001 0.001 0 0 0", friction: "1 0.005 0.0001" };
    const defaultType: Record<string, string> = { geom: "box", site: "sphere", joint: "hinge" };
    for (const [, tag, attrText] of rows) {
      for (const attr of [...attrText!.matchAll(/`([a-z]+)`/g)].map((m) => m[1]!).filter((a) => !/^(sphere|capsule|ellipsoid|cylinder|box|hinge|slide|ball)$/.test(a))) {
        const value = attr === "type" ? defaultType[tag!]! : values[attr] ?? "0.1";
        const el = `<${tag} ${attr}="${value}"/>`;
        const xml =
          tag === "geom" ? el : tag === "joint" ? `<geom type="box" size="0.02 0.02 0.02"/><body pos="0 0 0.05">${el}<geom type="box" size="0.01 0.01 0.01"/></body>` : tag === "body" ? `<geom type="box" size="0.02 0.02 0.02"/><body ${attr}="${value}"><geom type="box" size="0.01 0.01 0.01"/></body>` : `<geom type="box" size="0.02 0.02 0.02"/>${el}`;
        const pkg = { ...example("package") as IngredientPackage, shape: { kind: "mjcf", xml } };
        const v = validateIngredient(mj, JSON.stringify(pkg));
        const why = v.ok ? "" : v.reasons.join(" ");
        expect(why, `${tag} ${attr}`).not.toMatch(/can't have the attribute|isn't one of the elements|isn't a value we accept/);
      }
    }
    for (const banned of ["<mesh name=\"m\"/>", "<freejoint/>", "<include file=\"x.xml\"/>", "<plugin plugin=\"x\"/>"]) {
      const pkg = { ...example("package") as IngredientPackage, shape: { kind: "mjcf", xml: `<geom type="box" size="0.02 0.02 0.02"/>${banned}` } };
      expect(validateIngredient(mj, JSON.stringify(pkg)).ok, banned).toBe(false);
    }
  });
});
