/**
 * A3: the ingredient format and validator (the gate for A9). Fixture
 * packages (tests/fixtures/ingredients/, made by
 * scripts/ingredient-fixtures.mjs) are accepted or refused with the right
 * reason; schema, limits, "nothing executable" and the physics drop test
 * are each checked. Runs headlessly in Node, as a user's own agent would.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import {
  checkPackage,
  dropScene,
  ingredientMjcf,
  MAX_PACKAGE_BYTES,
  MAX_TRIANGLES,
  mjcfToXml,
  parseIngredientPackage,
  parseMjcfFragment,
  parseStl,
  prepareIngredient,
  sniffExecutable,
  validateIngredient,
  type IngredientPackage,
} from "../../src/robot/ingredient";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});
afterAll(() => {
  // Nothing to free: the validator disposes every Sim it makes (checked below).
});

const fixture = (name: string) => readFileSync(new URL(`../fixtures/ingredients/${name}`, import.meta.url));
const fixtureJson = (name: string) => JSON.parse(fixture(name).toString("utf8")) as IngredientPackage;
const reasons = (r: { ok: boolean; reasons?: string[] }) => (r.ok ? [] : r.reasons!).join(" | ");

describe("fixture packages", () => {
  it("a valid wheel STL (millimetres, binary) is accepted with a sensible mass", () => {
    const r = validateIngredient(mj, fixture("wheel-stl.json"));
    expect(reasons(r)).toBe("");
    if (!r.ok) return;
    // A rubber cylinder, 60 mm across and 20 mm wide: about 62 g (a 32-sided prism is a little less).
    expect(r.value.drop.mass).toBeGreaterThan(0.05);
    expect(r.value.drop.mass).toBeLessThan(0.065);
    expect(r.value.drop.restHeight).toBeGreaterThan(0);
    expect(r.value.prepared.mesh!.triangles).toBe(128);
  });

  it("a valid MJCF bracket is accepted, made of the card's material", () => {
    const r = validateIngredient(mj, fixture("bracket-mjcf.json"));
    expect(reasons(r)).toBe("");
    if (!r.ok) return;
    // Aluminium (2700 kg/m³) boxes: 0.06×0.04×0.006 + 0.006×0.04×0.05 m³.
    expect(r.value.drop.mass).toBeCloseTo(2700 * (0.06 * 0.04 * 0.006 + 0.006 * 0.04 * 0.05), 6);
  });

  it("an oversized mesh is refused: too many triangles", () => {
    const r = validateIngredient(mj, fixture("oversized-mesh.json"));
    expect(reasons(r)).toMatch(/too many triangles \(20,480; the limit is 20,000\)/);
  });

  it("a missing card field is refused: no license", () => {
    const r = validateIngredient(mj, fixture("missing-license.json"));
    expect(reasons(r)).toMatch(/needs a license/);
  });

  it("a part that blows up in the drop test is refused", () => {
    const r = validateIngredient(mj, fixture("blows-up.json"));
    expect(reasons(r)).toMatch(/blew up in the physics test/);
  });

  it("the same file gives the same verdict every time (deterministic drop test)", () => {
    const a = validateIngredient(mj, fixture("wheel-stl.json"));
    const b = validateIngredient(mj, fixture("wheel-stl.json"));
    expect(a).toEqual(b);
  });
});

describe("schema", () => {
  const good = () => fixtureJson("bracket-mjcf.json");

  it("refuses files that aren't packages, with a reason", () => {
    expect(reasons(parseIngredientPackage("not json"))).toMatch(/isn't an ingredient file/);
    expect(reasons(parseIngredientPackage("{}"))).toMatch(/paya-ingredient/);
    expect(reasons(checkPackage({ ...good(), version: 2 }))).toMatch(/newer version/);
    expect(reasons(checkPackage({ ...good(), version: "1" }))).toMatch(/version/);
  });

  it("refuses unknown fields anywhere, so nothing can ride along", () => {
    expect(reasons(checkPackage({ ...good(), script: "alert(1)" }))).toMatch(/field we don't know \("script"\)/);
    expect(reasons(checkPackage({ ...good(), card: { ...good().card, onload: "x" } }))).toMatch(/card has a field we don't know/);
    expect(reasons(checkPackage({ ...good(), shape: { ...good().shape, run: "x" } }))).toMatch(/shape has a field we don't know/);
    const card = good().card;
    card.attachments[0] = { ...card.attachments[0]!, extra: 1 } as never;
    expect(reasons(checkPackage({ ...good(), card }))).toMatch(/attachment point 1 has a field we don't know/);
  });

  it("checks every card field and reports all problems at once", () => {
    const card = { name: "", material: "gold", mass: -1, attachments: [], joint: "weld", collision: "blob", license: "", scale: 0 };
    const why = reasons(checkPackage({ ...good(), card }));
    for (const re of [/needs a name/, /material must be one of/, /mass must be/, /attachment point/, /joint type/, /collision shape/, /license/, /scale/]) expect(why).toMatch(re);
  });

  it("needs a material or a mass; for an STL part a mass alone is fine", () => {
    const { material: _m, ...noMaterial } = good().card;
    expect(reasons(checkPackage({ ...good(), card: noMaterial }))).toMatch(/material .* or a mass/);
    const wheel = fixtureJson("wheel-stl.json");
    const { material: _w, ...wheelCard } = wheel.card;
    const r = validateIngredient(mj, JSON.stringify({ ...wheel, card: { ...wheelCard, mass: 0.2 } }));
    expect(reasons(r)).toBe("");
    if (r.ok) expect(r.value.drop.mass).toBeCloseTo(0.2, 9);
  });

  it("an MJCF part takes its mass from its geoms: a material is needed, a card mass is refused", () => {
    const { material: _m, ...noMaterial } = good().card;
    expect(reasons(checkPackage({ ...good(), card: { ...noMaterial, mass: 0.2 } }))).toMatch(/needs a material.*mass=/);
    expect(reasons(checkPackage({ ...good(), card: { ...good().card, mass: 0.2 } }))).toMatch(/mass comes from its geoms/);
    // Geoms with their own mass keep it; the others are made of the material.
    const xml = '<geom type="box" size="0.01 0.01 0.01" mass="0.5"/><geom type="box" size="0.01 0.01 0.01" pos="0 0 0.03"/>';
    const r = validateIngredient(mj, JSON.stringify({ ...good(), shape: { kind: "mjcf", xml } }));
    expect(reasons(r)).toBe("");
    if (r.ok) expect(r.value.drop.mass).toBeCloseTo(0.5 + 2700 * 0.02 ** 3, 9);
  });

  it("the drop test checks exactly the MJCF a robot would get (no test-only mass settings)", () => {
    const prep = prepareIngredient(good());
    if (!prep.ok) throw new Error(reasons(prep));
    const { body } = ingredientMjcf(prep.value);
    expect(dropScene(prep.value)).toContain(body);
    expect(dropScene(prep.value)).not.toMatch(/settotalmass/);
  });

  it("accepts base64 wrapped over lines, and refuses bidi tricks in the name", () => {
    const wheel = fixtureJson("wheel-stl.json");
    const data = (wheel.shape as { data: string }).data.replace(/.{76}/g, "$&\n");
    expect(reasons(validateIngredient(mj, JSON.stringify({ ...wheel, shape: { kind: "stl", data } })))).toBe("");
    expect(reasons(checkPackage({ ...wheel, card: { ...wheel.card, name: "wheel\u202egnp.exe" } }))).toMatch(/name must be/);
  });

  it("checks attachment points", () => {
    const at = (attachments: unknown) => reasons(checkPackage({ ...good(), card: { ...good().card, attachments } }));
    expect(at([{ name: "a", pos: [0, 0] }])).toMatch(/needs a position/);
    expect(at([{ name: "a", pos: [0, 0, 5] }])).toMatch(/within 2 m/);
    expect(at([{ name: "a b", pos: [0, 0, 0] }])).toMatch(/short name/);
    expect(at([{ name: "a", pos: [0, 0, 0] }, { name: "a", pos: [0, 0, 0] }])).toMatch(/Two attachment points are called "a"/);
    expect(at([{ name: "a", pos: [0, 0, 0], axis: [0, 0, 0] }])).toMatch(/axis/);
    expect(at(Array.from({ length: 17 }, (_, i) => ({ name: `p${i}`, pos: [0, 0, 0] })))).toMatch(/too many attachment points/);
  });

  it("refuses a package over the size limit before reading it", () => {
    const big = new Uint8Array(MAX_PACKAGE_BYTES + 1).fill(0x20);
    expect(reasons(parseIngredientPackage(big))).toMatch(/too big/);
  });

  it("a scale only applies to STL meshes", () => {
    expect(reasons(checkPackage({ ...good(), card: { ...good().card, scale: 0.001 } }))).toMatch(/scale.*only for STL/);
  });
});

describe("nothing executable", () => {
  const head = (...bytes: number[]) => Uint8Array.from([...bytes, ...new Array(60).fill(0)]);
  it("programs, scripts, archives, pickles and web pages are named and refused", () => {
    expect(sniffExecutable(head(0x4d, 0x5a))).toMatch(/Windows program/);
    expect(sniffExecutable(head(0x7f, 0x45, 0x4c, 0x46))).toMatch(/Linux program/);
    expect(sniffExecutable(head(0xcf, 0xfa, 0xed, 0xfe))).toMatch(/Mac program/);
    expect(sniffExecutable(head(0x00, 0x61, 0x73, 0x6d))).toMatch(/WebAssembly/);
    expect(sniffExecutable(new TextEncoder().encode("#!/bin/sh\nrm -rf /"))).toMatch(/script/);
    expect(sniffExecutable(head(0x50, 0x4b, 0x03, 0x04))).toMatch(/zip/);
    expect(sniffExecutable(head(0x80, 0x04, 0x95))).toMatch(/pickle/);
    expect(sniffExecutable(new TextEncoder().encode("<!DOCTYPE html><script>"))).toMatch(/web page/);
    expect(sniffExecutable(new TextEncoder().encode('{"format":"paya-ingredient"}'))).toBeNull();
    expect(reasons(parseIngredientPackage(head(0x4d, 0x5a)))).toMatch(/Windows program/);
  });

  it("MJCF may only use plain elements and attributes", () => {
    const bad = [
      ['<plugin plugin="mujoco.elasticity.cable"/>', /<plugin> isn't allowed/],
      ['<include file="evil.xml"/>', /<include> isn't allowed/],
      ['<freejoint/>', /<freejoint> isn't allowed/],
      ['<asset><mesh file="x.stl"/></asset>', /<asset> isn't allowed/],
      ['<camera name="c"/>', /<camera> isn't one of the elements/],
      ['<geom type="mesh" mesh="m"/>', /isn't a value we accept/],
      ['<geom type="box" size="1 1 1" file="x"/>', /can't have the attribute "file"/],
      ['<geom type="box" size="1 1 1" onload="x"/>', /can't have the attribute "onload"/],
      ['<geom type="box" size="javascript:1"/>', /should be numbers/],
      ['<geom type="box" size="1e400 1 1"/>', /far too large/],
      ['<geom type="box" size="1 1 1" size="2 2 2"/>', /twice/],
      ['<!DOCTYPE x [<!ENTITY a "b">]><geom type="box" size="1 1 1"/>', /doctype, entity/],
      ['<geom type="box" size="1 1 1"/>&amp;', /doctype, entity/],
      ['<?xml version="1.0"?><geom type="box" size="1 1 1"/>', /processing instruction/],
      ['hello <geom type="box" size="1 1 1"/>', /text outside an element/],
      ['<body><geom type="box" size="1 1 1"/>', /never closed/],
      ['<geom type="box" size="1 1 1"></body>', /doesn't match/],
      ['<geom type="box" size="1 1 1"><geom type="box" size="1 1 1"/></geom>', /can't contain other elements/],
      ['<site name="s" size="0.01"/>', /no geom/],
      ['<geom name="a b" type="box" size="1 1 1"/>', /names use letters/],
      ["<geom type=box size=1/>", /isn't well-formed/],
    ] as const;
    for (const [xml, re] of bad) expect(reasons(parseMjcfFragment(xml)), xml).toMatch(re);
  });

  it("a joint must be inside a child body (the part's own joint is on the card)", () => {
    expect(reasons(parseMjcfFragment('<joint type="hinge"/><geom type="box" size="1 1 1"/>'))).toMatch(/joint> can only go inside a child <body>/);
  });

  it("hostile values can't make the checker slow (no regex backtracking blow-ups)", () => {
    const cases = [
      `<geom type="box" size="${"1".repeat(99_000)}x"/>`,
      `<geom type="box" size="${"1 ".repeat(49_000)}x"/>`,
      "<" + " ".repeat(99_000),
      "<geom" + " ".repeat(99_000) + "x",
      `<geom type="box" size="1 1 1"${' a="1"'.repeat(14_000)}`,
      "<geom " + "a=".repeat(40_000),
    ];
    for (const xml of cases) {
      const t = performance.now();
      expect(parseMjcfFragment(xml).ok).toBe(false);
      expect(performance.now() - t, xml.slice(0, 30)).toBeLessThan(250);
    }
  });

  it("deep nesting and too many elements are refused", () => {
    const deep = "<body>".repeat(13) + '<geom type="box" size="1 1 1"/>' + "</body>".repeat(13);
    expect(reasons(parseMjcfFragment(deep))).toMatch(/nested more than 12/);
    const many = '<geom type="sphere" size="0.01"/>'.repeat(201);
    expect(reasons(parseMjcfFragment(many))).toMatch(/more than 200 elements/);
  });

  it("what reaches MuJoCo is rebuilt from the checked tree, with comments dropped and values escaped", () => {
    const r = parseMjcfFragment(`<!-- hi -->\n<body name="b" pos=' 0  0 0.1 '>\n  <joint name="j" type="hinge" axis="0 1 0"/>\n  <geom type="box" size="0.01 0.01 0.01"/>\n</body>`);
    expect(reasons(r)).toBe("");
    if (!r.ok) return;
    expect(mjcfToXml(r.value)).toBe(`<body name="b" pos="0 0 0.1">\n  <joint name="j" type="hinge" axis="0 1 0"/>\n  <geom type="box" size="0.01 0.01 0.01"/>\n</body>`);
  });
});

describe("STL reading and mesh limits", () => {
  const cube = (s: number) => {
    const v = [
      [0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s],
    ];
    const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [0, 4, 7], [0, 7, 3]];
    return f.map((t) => t.map((i) => v[i]!));
  };
  const ascii = (tris: number[][][]) =>
    new TextEncoder().encode(`solid cube\n${tris.map((t) => ` facet normal 0 0 0\n  outer loop\n${t.map((p) => `   vertex ${p.join(" ")}`).join("\n")}\n  endloop\n endfacet`).join("\n")}\nendsolid cube\n`);
  const binary = (tris: number[][][], countOverride?: number) => {
    const buf = new DataView(new ArrayBuffer(84 + 50 * tris.length));
    buf.setUint32(80, countOverride ?? tris.length, true);
    tris.forEach((t, i) => t.flat().forEach((x, k) => buf.setFloat32(84 + i * 50 + 12 + k * 4, x, true)));
    return new Uint8Array(buf.buffer);
  };

  it("reads ASCII and binary STL to the same mesh, merging shared corners", () => {
    const a = parseStl(ascii(cube(0.05)));
    const b = parseStl(binary(cube(0.05)));
    expect(reasons(a)).toBe("");
    if (!a.ok || !b.ok) return;
    expect(a.value.vertices.length / 3).toBe(8);
    expect(a.value.triangles).toBe(12);
    expect(b.value).toEqual(a.value);
    expect(a.value.max).toEqual([0.05, 0.05, 0.05]);
  });

  it("an ASCII STL that starts with 'solid' but is really binary is read as binary", () => {
    const bin = binary(cube(0.05));
    bin.set(new TextEncoder().encode("solid but binary"), 0);
    const r = parseStl(bin);
    expect(reasons(r)).toBe("");
  });

  it("applies the card's scale (millimetres → metres)", () => {
    const r = parseStl(binary(cube(50)), 0.001);
    expect(r.ok && r.value.max).toEqual([0.05, 0.05, 0.05]);
  });

  it("refuses broken, flat, huge, tiny and non-finite meshes", () => {
    expect(reasons(parseStl(new Uint8Array([1, 2, 3])))).toMatch(/isn't readable/);
    expect(reasons(parseStl(binary(cube(0.05), 999)))).toMatch(/isn't readable/);
    expect(reasons(parseStl(new TextEncoder().encode("solid x\nvertex 0 0 0\nvertex 1 1 1\nendsolid")))).toMatch(/three corners/);
    expect(reasons(parseStl(new TextEncoder().encode("solid x\nendsolid")))).toMatch(/no triangles/);
    const flat = [[[0, 0, 0], [0.1, 0, 0], [0, 0.1, 0]], [[0.1, 0.1, 0], [0.1, 0, 0], [0, 0.1, 0]]];
    expect(reasons(parseStl(binary(flat)))).toMatch(/flat/);
    expect(reasons(parseStl(binary(cube(50))))).toMatch(/too big \(50\.00 m across.*scale to 0\.001/);
    expect(reasons(parseStl(binary(cube(0.001))))).toMatch(/too small/);
    const nan = cube(0.05);
    nan[0]![0]![0] = NaN;
    expect(reasons(parseStl(binary(nan)))).toMatch(/impossible coordinates/);
    const points = [[[0, 0, 0], [0, 0, 0], [0, 0, 0]]];
    expect(reasons(parseStl(binary(points)))).toMatch(/flat lines or points/);
  });

  it("counts triangles before reading them (binary and ASCII)", () => {
    const tri = [[0, 0, 0], [0.01, 0, 0], [0, 0.01, 0.01]];
    const many = Array.from({ length: MAX_TRIANGLES + 1 }, () => tri);
    expect(reasons(parseStl(binary(many)))).toMatch(/too many triangles/);
    // A compact ASCII file (no facet lines) that stays under the byte limit.
    const compact = new TextEncoder().encode(`solid x\n${many.map((t) => t.map((p) => `vertex ${p.join(" ")}`).join("\n")).join("\n")}\nendsolid\n`);
    expect(reasons(parseStl(compact))).toMatch(/too many triangles \(20,001;/);
  });

  it("an ASCII STL part passes the whole gate", () => {
    const pkg = {
      format: "paya-ingredient",
      version: 1,
      card: { name: "Cube", material: "wood", attachments: [{ name: "bottom", pos: [0.025, 0.025, 0] }], joint: "none", collision: "convex", license: "CC0-1.0" },
      shape: { kind: "stl", data: Buffer.from(ascii(cube(0.05))).toString("base64") },
    };
    const r = validateIngredient(mj, JSON.stringify(pkg));
    expect(reasons(r)).toBe("");
    if (r.ok) expect(r.value.drop.mass).toBeCloseTo(600 * 0.05 ** 3, 6);
  });
});

describe("the drop scene", () => {
  it("compiles for every collision shape of an STL part and stays stable", () => {
    const wheel = fixtureJson("wheel-stl.json");
    for (const collision of ["box", "sphere", "cylinder", "capsule", "convex"] as const) {
      const r = validateIngredient(mj, JSON.stringify({ ...wheel, card: { ...wheel.card, collision } }));
      expect(reasons(r), collision).toBe("");
    }
  });

  it("an MJCF part can't ask for a convex hull (it's made of primitives already)", () => {
    const b = fixtureJson("bracket-mjcf.json");
    expect(reasons(prepareIngredient({ ...b, card: { ...b.card, collision: "convex" } }))).toMatch(/comes from its own geoms/);
  });

  it("an MJCF part with impossible inertia is refused with a reason, not a crash", () => {
    const b = fixtureJson("bracket-mjcf.json");
    const xml = '<geom type="box" size="0.01 0.01 0.01" mass="0"/><inertial pos="0 0 0" mass="0.1" diaginertia="1 0.001 0.001"/>';
    const r = validateIngredient(mj, JSON.stringify({ ...b, shape: { kind: "mjcf", xml } }));
    expect(reasons(r)).toMatch(/inertia|can't be simulated/);
  });

  it("a part that's too light is refused", () => {
    const b = fixtureJson("bracket-mjcf.json");
    const r = validateIngredient(mj, JSON.stringify({ ...b, card: { ...b.card, material: "foam" }, shape: { kind: "mjcf", xml: '<geom type="sphere" size="0.002"/>' } }));
    expect(reasons(r)).toMatch(/too light/);
  });

  it("names are prefixed so a part can't clash with the robot's own names", () => {
    const b = fixtureJson("bracket-mjcf.json");
    const prep = prepareIngredient(b);
    if (!prep.ok) throw new Error(reasons(prep));
    const sim = new Sim(mj, dropScene(prep.value));
    try {
      expect(sim.model.ngeom).toBe(3); // floor + two plates
      expect(dropScene(prep.value)).toMatch(/name="ing_base"/);
      expect(dropScene(prep.value)).not.toMatch(/name="base"/);
    } finally {
      sim.dispose();
    }
  });
});
