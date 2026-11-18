/**
 * A9: "My ingredients": importing a file goes through the A3 gate (fixture
 * packages accepted or refused with the right plain reason), duplicates and
 * a full list are refused, descriptions are plain, and the store keeps the
 * newest first.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { MAX_PACKAGE_BYTES, validateIngredient } from "../../src/robot/ingredient";
import { sha256Hex } from "../../src/share/hash";
import {
  describeIngredient,
  formatMass,
  importIngredient,
  looksLikeIngredientFile,
  MAX_MY_INGREDIENTS,
  memoryStore,
  shortName,
  type StoredIngredient,
} from "../../src/ui/myIngredientsModel";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../fixtures/ingredients/${name}`, import.meta.url)));
const validate = (b: Uint8Array) => validateIngredient(mj, b);
const add = (name: string, have: StoredIngredient[] = []) => importIngredient(name, fixture(name), validate, have, 1000);

describe("importing an ingredient", () => {
  it("keeps a valid STL wheel with its card, mass and file", () => {
    const r = add("wheel-stl.json");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.item).toMatchObject({ name: "Chunky wheel", kind: "stl", license: "CC0-1.0", material: "rubber", addedAt: 1000 });
    expect(r.item.id).toBe(sha256Hex(fixture("wheel-stl.json")));
    expect(r.item.mass).toBeGreaterThan(0);
    // The stored text is the file itself, so it can pass the gate again before use.
    expect(validate(new TextEncoder().encode(r.item.text)).ok).toBe(true);
  });

  it("keeps a valid MJCF bracket", () => {
    const r = add("bracket-mjcf.json");
    expect(r.ok && r.item.kind).toBe("mjcf");
  });

  it.each([
    ["missing-license.json", /Couldn't add "missing-license\.json"\. The card needs a license/],
    ["oversized-mesh.json", /Couldn't add "oversized-mesh\.json"\. .*too many triangles/],
    ["blows-up.json", /Couldn't add "blows-up\.json"\. The part blew up in the physics test/],
  ])("refuses %s with the gate's plain reason", (name, reason) => {
    const r = add(name);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(reason);
  });

  it("refuses things that aren't ingredients", () => {
    const r = importIngredient("robot.json", new TextEncoder().encode("{}"), validate, [], 0);
    expect(!r.ok && r.message).toMatch(/^Couldn't add "robot\.json"\. This isn't an ingredient file/);
    const exe = importIngredient("part.json", new Uint8Array([0x4d, 0x5a, 0, 0]), validate, [], 0);
    expect(!exe.ok && exe.message).toMatch(/Windows program/);
  });

  it("refuses an oversized file before reading it", () => {
    let called = false;
    const r = importIngredient("big.json", new Uint8Array(MAX_PACKAGE_BYTES + 1), () => ((called = true), { ok: false, reasons: [] }), [], 0);
    expect(!r.ok && r.message).toMatch(/too big/);
    expect(called).toBe(false);
  });

  it("counts the other reasons without listing them all", () => {
    const r = importIngredient("x.json", new Uint8Array([1]), () => ({ ok: false, reasons: ["First.", "Second.", "Third."] }), [], 0);
    expect(!r.ok && r.message).toBe('Couldn\'t add "x.json". First. (and 2 more things to fix)');
  });

  it("says when you already have it", () => {
    const first = add("wheel-stl.json");
    if (!first.ok) throw new Error("expected the wheel to pass");
    const again = add("wheel-stl.json", [first.item]);
    expect(!again.ok && again.message).toBe('You already have "Chunky wheel" in My ingredients.');
  });

  it("refuses more than the limit", () => {
    const have = Array.from({ length: MAX_MY_INGREDIENTS }, (_, i) => ({ id: String(i), name: `p${i}`, kind: "stl", license: "MIT", mass: 1, text: "", addedAt: i }) as StoredIngredient);
    const r = add("wheel-stl.json", have);
    expect(!r.ok && r.message).toMatch(/My ingredients is full/);
  });
});

describe("plain words", () => {
  const item: StoredIngredient = { id: "a", name: "Wheel", kind: "stl", license: "CC0-1.0", mass: 0.1234, material: "rubber", text: "", addedAt: 0 };
  it("describes an ingredient without jargon", () => {
    expect(describeIngredient(item)).toBe("3D model · rubber · 123 g · License: CC0-1.0");
    expect(describeIngredient({ ...item, kind: "mjcf", material: undefined, mass: 2.5 })).toBe("Simple shapes · custom mass · 2.5 kg · License: CC0-1.0");
  });
  it("formats masses", () => {
    expect(formatMass(0.0001)).toBe("1 g");
    expect(formatMass(0.5)).toBe("500 g");
    expect(formatMass(12.345)).toBe("12.3 kg");
  });
  it("keeps file names short and printable", () => {
    expect(shortName("a‮b.json")).toBe("ab.json");
    expect(shortName("x".repeat(60))).toHaveLength(38);
    expect(shortName("  ")).toBe("the file");
  });
  it("tells ingredient files from robot models", () => {
    expect(looksLikeIngredientFile("wheel.json", "")).toBe(true);
    expect(looksLikeIngredientFile("WHEEL.JSON", "")).toBe(true);
    expect(looksLikeIngredientFile("download", '  {"format"')).toBe(true);
    expect(looksLikeIngredientFile("robot.xml", "<mujoco>")).toBe(false);
  });
});

describe("the page-lifetime store", () => {
  it("lists newest first, replaces by id, and removes", async () => {
    const s = memoryStore();
    expect(s.lasting).toBe(false);
    const base = { kind: "stl", license: "MIT", mass: 1, text: "" } as const;
    await s.put({ ...base, id: "a", name: "A", addedAt: 1 });
    await s.put({ ...base, id: "b", name: "B", addedAt: 2 });
    expect((await s.list()).map((i) => i.id)).toEqual(["b", "a"]);
    await s.put({ ...base, id: "a", name: "A2", addedAt: 3 });
    expect((await s.list()).map((i) => i.name)).toEqual(["A2", "B"]);
    expect(await s.remove("a")).toBe(true);
    expect(await s.remove("a")).toBe(false);
    expect((await s.list()).map((i) => i.id)).toEqual(["b"]);
  });
});
