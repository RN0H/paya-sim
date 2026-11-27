/**
 * A9: the ingredient card editor's rules. An uploaded STL or MJCF file gets
 * sensible defaults (name, units guessed from size, an automatic collision
 * shape, one attachment point), mass follows from the shape and material,
 * attachment points come from a side or a tap, and the package the editor
 * makes passes the same A3 gate as every other ingredient.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { MATERIALS, fromBase64, validateIngredient, type IngredientPackage } from "../../src/robot/ingredient";
import { readModelFile } from "../../src/robot/modelSource";
import {
  describePoint,
  describeSize,
  draftCard,
  draftPackage,
  draftProblems,
  fitProblem,
  guessCollision,
  guessUnits,
  massProblem,
  meshVolume,
  nameFromFile,
  nextPointName,
  openPreview,
  partBounds,
  partMass,
  roundAxis,
  sidePoint,
  simBounds,
  sizeProblem,
  startDraft,
  tappedPoint,
  type UploadedPart,
} from "../../src/ui/cardEditorModel";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

const fixtureJson = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/ingredients/${name}`, import.meta.url), "utf8")) as IngredientPackage;
const wheelStl = () => fromBase64((fixtureJson("wheel-stl.json").shape as { data: string }).data)!;
const bracketXml = () =>
  `<mujoco model="bracket"><worldbody><light pos="0 0 2"/><body name="bracket">${(fixtureJson("bracket-mjcf.json").shape as { xml: string }).xml}</body></worldbody></mujoco>`;

/** Binary STL from triangles. */
function stl(tris: number[][][]): Uint8Array {
  const buf = new Uint8Array(84 + 50 * tris.length);
  const v = new DataView(buf.buffer);
  v.setUint32(80, tris.length, true);
  tris.forEach((t, i) => t.flat().forEach((x, k) => v.setFloat32(84 + i * 50 + 12 + k * 4, x, true)));
  return buf;
}
/** A closed box from (0,0,0) to (x,y,z), outward-facing triangles. */
function boxTris(x: number, y: number, z: number): number[][][] {
  const p = (i: number) => [i & 1 ? x : 0, i & 2 ? y : 0, i & 4 ? z : 0];
  const quads = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  return quads.flatMap(([a, b, c, d]) => [[p(a!), p(b!), p(c!)], [p(a!), p(c!), p(d!)]]);
}

/** A closed cylinder along z, centred on the origin, outward-facing triangles. */
function cylinderTris(r: number, height: number, n: number): number[][][] {
  const h = height / 2;
  const p = (i: number, z: number) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n), z];
  const out: number[][][] = [];
  for (let i = 0; i < n; i++) {
    out.push([p(i, -h), p(i + 1, -h), p(i + 1, h)], [p(i, -h), p(i + 1, h), p(i, h)]);
    out.push([[0, 0, -h], p(i + 1, -h), p(i, -h)], [[0, 0, h], p(i, h), p(i + 1, h)]);
  }
  return out;
}

async function upload(name: string, bytes: Uint8Array): Promise<UploadedPart> {
  const model = await readModelFile(name, bytes);
  if (!model.ok) throw new Error(model.reasons.join(" "));
  const part = startDraft(mj, name, model.value);
  if (!part.ok) throw new Error(part.reasons.join(" "));
  return part.value;
}

const gate = (part: UploadedPart) => validateIngredient(mj, JSON.stringify(draftPackage(part)));

describe("defaults for an uploaded STL", () => {
  it("names the part from its file, guesses millimetres, and puts a point on the bottom", async () => {
    const part = await upload("chunky_wheel-v2.stl", wheelStl());
    expect(part.kind).toBe("stl");
    expect(part.unitsFixed).toBe(false);
    expect(part.draft).toMatchObject({ name: "Chunky wheel v2", units: "mm", material: "plastic", joint: "none", license: "CC-BY-4.0" });
    expect(part.draft.attachments).toEqual([{ name: "bottom", pos: [0, 0, -0.03], axis: [0, 0, -1] }]);
    const b = partBounds(mj, part);
    expect(b.ok && describeSize(b.value)).toBe("6 × 2 × 6 cm");
  });

  it("makes a package that passes the A3 gate unchanged", async () => {
    const part = await upload("wheel.stl", wheelStl());
    const checked = gate(part);
    expect(checked.ok, checked.ok ? "" : checked.reasons.join(" ")).toBe(true);
    expect(draftCard(part)).toMatchObject({ scale: 0.001, material: "plastic" });
  });

  it("works out mass from shape and material, and it matches the gate's physics check", async () => {
    const part = await upload("wheel.stl", wheelStl());
    const rubber = { ...part.draft, material: "rubber" as const };
    const steel = { ...part.draft, material: "steel" as const };
    const m1 = partMass(mj, part, rubber);
    const m2 = partMass(mj, part, steel);
    if (!m1.ok || !m2.ok) throw new Error("mass failed");
    // A 60 mm × 20 mm rubber wheel: about π · 0.03² · 0.02 · 1100 ≈ 62 g (it collides as its outline, a 32-sided prism: 62 g).
    expect(m1.value).toBeGreaterThan(0.055);
    expect(m1.value).toBeLessThan(0.065);
    expect(m2.value / m1.value).toBeCloseTo(MATERIALS.steel / MATERIALS.rubber, 6);
    const checked = validateIngredient(mj, JSON.stringify(draftPackage(part, rubber)));
    expect(checked.ok && checked.value.drop.mass).toBeCloseTo(m1.value, 9);
  });

  it("warns about a weight the gate would refuse, before Add, with what to change (#49)", async () => {
    expect(massProblem(502.4, "mesh")).toBe("Weighs about 502 kg: too heavy (the limit is 50 kg). Try a lighter material, or check the file's units.");
    // MJCF parts have no units to pick, and their geoms may carry their own masses.
    expect(massProblem(502.4, "mjcf")).toBe("Weighs about 502 kg: too heavy (the limit is 50 kg). Try a lighter material, or check the masses in the model.");
    // Just over the limit never reads as "about 50 kg: too heavy (the limit is 50 kg)".
    expect(massProblem(50.04, "mesh")).toMatch(/^Weighs just over 50 kg: too heavy/);
    expect(massProblem(0.0004, "mesh")).toMatch(/too light to use\. Try a heavier material, or check the file's units\.$/);
    expect(massProblem(0.07, "mesh")).toBeNull();
    expect(massProblem(50, "mesh")).toBeNull();
    expect(massProblem(0.001, "mjcf")).toBeNull();

    // The fixture wheel read as centimetres and made of steel: 60 × 20 × 60 cm, about 440 kg.
    const part = await upload("wheel.stl", wheelStl());
    const heavy = { ...part.draft, units: "cm" as const, material: "steel" as const };
    const m = partMass(mj, part, heavy);
    if (!m.ok) throw new Error("mass failed");
    expect(massProblem(m.value, "mesh")).toMatch(/too heavy/);
    // The editor's warning and the gate agree: the gate refuses the same part for its weight…
    const refused = validateIngredient(mj, JSON.stringify(draftPackage(part, heavy)));
    expect(refused.ok).toBe(false);
    expect(refused.ok ? "" : refused.reasons.join(" ")).toMatch(/too heavy/);
    // …and accepts it in rubber at millimetres, where the editor says nothing.
    const fine = { ...part.draft, material: "rubber" as const };
    const m2 = partMass(mj, part, fine);
    expect(m2.ok && massProblem(m2.value, "mesh")).toBeNull();
    expect(validateIngredient(mj, JSON.stringify(draftPackage(part, fine))).ok).toBe(true);
  });

  it("a wheel on its side collides as its outline: MuJoCo would stand a cylinder up across it", async () => {
    // The fixture wheel's axle is along y. MuJoCo fits a cylinder along the mesh's own inertia axes,
    // which puts it upright (axis z) and 3.6 cm wide: it wouldn't roll like the wheel.
    const part = await upload("wheel.stl", wheelStl());
    expect(part.draft.collision).toBe("convex");
    expect(fitProblem(mj, part, { ...part.draft, collision: "cylinder" })).toMatch(/doesn't line up with the part/);
    expect(fitProblem(mj, part)).toBeNull();
  });

  it("a cylinder or a box that MuJoCo lines up with the mesh is picked", async () => {
    // A flat drum gets a cylinder standing across it too (like the wheel), so it collides as its outline.
    const flat = await upload("drum.stl", stl(cylinderTris(30, 20, 48)));
    expect(flat.draft.collision).toBe("convex");
    // A rod is fitted along its length.
    const drum = await upload("rod.stl", stl(cylinderTris(10, 60, 48)));
    expect(drum.draft.collision).toBe("cylinder");
    expect(fitProblem(mj, drum)).toBeNull();
    const brick = await upload("brick.stl", stl(boxTris(80, 40, 20)));
    expect(brick.draft.collision).toBe("box");
    expect(fitProblem(mj, brick)).toBeNull();
    expect(gate(drum).ok && gate(brick).ok).toBe(true);
  });

  it("a cube collides as a box, an odd shape as its outline", () => {
    const cube = boxTris(1, 1, 1).flat().flat();
    const verts: number[] = [];
    const faces: number[] = [];
    for (let i = 0; i < cube.length; i += 3) {
      verts.push(cube[i]!, cube[i + 1]!, cube[i + 2]!);
      faces.push(i / 3);
    }
    const b = { min: [0, 0, 0] as [number, number, number], max: [1, 1, 1] as [number, number, number] };
    expect(meshVolume(verts, faces)).toBeCloseTo(1, 9);
    expect(guessCollision(verts, faces, b)).toBe("box");
    // A tetrahedron fills a sixth of its box: none of the simple shapes fits.
    const tet = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
    expect(guessCollision(tet, [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3], b)).toBe("convex");
  });

  it("guesses units from size", () => {
    const of = (x: number) => ({ min: [0, 0, 0] as [number, number, number], max: [x, x / 2, x / 3] as [number, number, number] });
    expect(guessUnits(of(60))).toBe("mm");
    expect(guessUnits(of(6))).toBe("cm");
    expect(guessUnits(of(0.06))).toBe("m");
    expect(guessUnits(of(400))).toBe("mm");
    expect(guessUnits(of(5000))).toBe("mm");
  });

  it("refuses sizes that can't be an ingredient, in plain words", async () => {
    const part = await upload("box.stl", stl(boxTris(300, 100, 50)));
    expect(part.draft.units).toBe("mm");
    const inMetres = partBounds(mj, part, { ...part.draft, units: "m" });
    expect(inMetres.ok && sizeProblem(inMetres.value)).toMatch(/too big .*Try smaller units/);
    const inMm = partBounds(mj, part);
    expect(inMm.ok && sizeProblem(inMm.value)).toBeNull();
    expect(inMm.ok && describeSize(inMm.value)).toBe("30 × 10 × 5 cm");
  });
});

describe("defaults for an uploaded MJCF model", () => {
  it("reads its size from its shapes, puts a point on the bottom, and passes the gate", async () => {
    const part = await upload("L bracket.xml", new TextEncoder().encode(bracketXml()));
    expect(part.kind).toBe("mjcf");
    expect(part.unitsFixed).toBe(true);
    const b = partBounds(mj, part);
    if (!b.ok) throw new Error(b.reasons.join(" "));
    expect(b.value.min).toEqual([-0.03, -0.02, 0]);
    expect(b.value.max).toEqual([0.03, 0.02, 0.056]);
    expect(part.draft.attachments).toEqual([{ name: "bottom", pos: [0, 0, 0], axis: [0, 0, -1] }]);
    const card = draftCard(part);
    expect(card.scale).toBeUndefined();
    expect(card.collision).toBe("box");
    const checked = gate(part);
    expect(checked.ok, checked.ok ? "" : checked.reasons.join(" ")).toBe(true);
  });
});

describe("attachment points", () => {
  const b = { min: [-0.03, -0.01, -0.03] as [number, number, number], max: [0.03, 0.01, 0.03] as [number, number, number] };

  it("puts a side's point in the middle of that side, pointing outwards", () => {
    expect(sidePoint("front", b, [])).toEqual({ name: "front", pos: [0.03, 0, 0], axis: [1, 0, 0] });
    expect(sidePoint("left", b, [])).toEqual({ name: "left", pos: [0, 0.01, 0], axis: [0, 1, 0] });
    expect(sidePoint("middle", b, [])).toEqual({ name: "middle", pos: [0, 0, 0], axis: [0, 0, 1] });
    // A second point on the same side gets its own name.
    expect(sidePoint("top", b, [{ name: "top", pos: [0, 0, 0.03] }]).name).toBe("top1");
  });

  it("a tapped point takes the surface direction as its axis, rounded", () => {
    const p = tappedPoint([0.0123456, -0.00999999, 0.03], [0, 0, 2], [{ name: "point1", pos: [0, 0, 0] }]);
    expect(p).toEqual({ name: "point2", pos: [0.0123, -0.01, 0.03], axis: [0, 0, 1] });
    expect(roundAxis([0, 0, 0])).toEqual([0, 0, 1]);
    expect(nextPointName([])).toBe("point1");
  });

  it("describes where a point is in words", () => {
    expect(describePoint({ name: "a", pos: [0, 0, -0.03] }, b)).toBe("on the bottom");
    expect(describePoint({ name: "a", pos: [0.03, 0.01, 0.03] }, b)).toBe("on the top, front, left");
    expect(describePoint({ name: "a", pos: [0, 0, 0] }, b)).toBe("in the middle");
  });

  it("an empty name or no points is a plain problem before any physics", () => {
    expect(draftProblems({ name: " ", material: "wood", units: "m", attachments: [], joint: "none", collision: "box", license: "MIT" })).toEqual([
      "Give the part a name.",
      "Add at least one attachment point: tap the part, or pick a side.",
    ]);
  });

  it("every tapped and side point keeps the package valid", async () => {
    const part = await upload("wheel.stl", wheelStl());
    const bounds = partBounds(mj, part);
    if (!bounds.ok) throw new Error();
    const points = [sidePoint("front", bounds.value, part.draft.attachments)];
    points.push(tappedPoint([0.03, 0, 0.01], [1, 0, 0.3], [...part.draft.attachments, ...points]));
    const draft = { ...part.draft, attachments: [...part.draft.attachments, ...points], joint: "hinge" as const };
    const checked = validateIngredient(mj, JSON.stringify(draftPackage(part, draft)));
    expect(checked.ok, checked.ok ? "" : checked.reasons.join(" ")).toBe(true);
    expect(checked.ok && checked.value.pkg.card.attachments.map((a) => a.name)).toEqual(["bottom", "front", "point1"]);
  });
});

describe("names and the preview", () => {
  it("makes a friendly name from any file name", () => {
    expect(nameFromFile("C:\\parts\\big_gear.STL")).toBe("Big gear");
    expect(nameFromFile(".stl")).toBe("My part");
    expect(nameFromFile(`${"x".repeat(80)}.stl`)).toHaveLength(40);
    expect(nameFromFile("evil\u202Elts.stl")).toBe("Evillts");
  });

  it("the preview shows the mesh, plus its simpler collision shape, at the part's own origin", async () => {
    const part = await upload("wheel.stl", wheelStl());
    const sim = openPreview(mj, part, { ...part.draft, collision: "box" });
    if (!sim.ok) throw new Error(sim.reasons.join(" "));
    try {
      const geoms = sim.value.geoms();
      expect(geoms).toHaveLength(2); // the mesh, and the see-through simpler shape
      expect(geoms[1]!.rgba[3]).toBeLessThan(1);
      const b = simBounds(sim.value);
      expect(b.min[2]).toBeCloseTo(-0.03, 3);
      expect(b.max[0]).toBeCloseTo(0.03, 3);
    } finally {
      sim.value.dispose();
    }
    const convex = openPreview(mj, part);
    if (!convex.ok) throw new Error();
    expect(convex.value.geoms()).toHaveLength(1);
    convex.value.dispose();
  });
});
