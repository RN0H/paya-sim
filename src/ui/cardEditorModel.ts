/**
 * The ingredient card editor's rules (A9): turning an uploaded 3D file (STL,
 * or an MJCF .xml / .mjz) into an ingredient with sensible defaults.
 *
 * Pure logic plus the physics engine wrapper (no DOM, no Three.js), so it is
 * unit-tested in Node. The dialog is ./cardEditor.ts; the 3D preview is
 * src/render/partPreview.ts. What the editor makes is an ordinary ingredient
 * package: it goes through the same A3 gate (`validateIngredient`) as any
 * other file before it's kept.
 */
import { Sim, type Mujoco } from "../physics/engine";
import { partCompileProblem } from "../robot/compileError";
import {
  MATERIALS,
  MAX_EXTENT_M,
  MAX_MASS_KG,
  MAX_NAME_CHARS,
  MIN_MASS_KG,
  fromBase64,
  ingredientMjcf,
  parseStl,
  prepareIngredient,
  type AttachmentPoint,
  type Checked,
  type CollisionShape,
  type IngredientCard,
  type IngredientJoint,
  type IngredientPackage,
  type MaterialId,
  type PreparedIngredient,
} from "../robot/ingredient";
import { packageFromModel, type ModelShape } from "../robot/modelSource";
import { formatMass } from "./myIngredientsModel";

export type Vec3 = [number, number, number];
export interface Bounds {
  min: Vec3;
  max: Vec3;
}

// ---- choices shown to people --------------------------------------------------------

/** The size units an STL file may be in (STL files don't say). */
export const UNITS = [
  { id: "mm", label: "Millimetres (mm)", scale: 0.001 },
  { id: "cm", label: "Centimetres (cm)", scale: 0.01 },
  { id: "m", label: "Metres (m)", scale: 1 },
] as const;
export type UnitId = (typeof UNITS)[number]["id"];

export const MATERIAL_CHOICES: ReadonlyArray<{ id: MaterialId; label: string }> = [
  { id: "foam", label: "Foam (very light)" },
  { id: "wood", label: "Wood" },
  { id: "rubber", label: "Rubber (good for tyres)" },
  { id: "plastic", label: "Plastic (like a 3D print)" },
  { id: "aluminium", label: "Aluminium" },
  { id: "steel", label: "Steel (heavy)" },
];

export const JOINT_CHOICES: ReadonlyArray<{ id: IngredientJoint; label: string }> = [
  { id: "none", label: "Fixed: it doesn't move" },
  { id: "hinge", label: "Spins, like a wheel or a door (hinge)" },
  { id: "slide", label: "Slides in and out (slider)" },
];

export const COLLISION_CHOICES: ReadonlyArray<{ id: CollisionShape; label: string }> = [
  { id: "convex", label: "Its outline (convex hull)" },
  { id: "box", label: "A box" },
  { id: "cylinder", label: "A cylinder" },
  { id: "sphere", label: "A ball" },
  { id: "capsule", label: "A capsule (rounded rod)" },
];

/** A few common licenses, explained in plain words. "CC-BY-4.0" is the default. */
export const LICENSE_CHOICES = [
  { id: "CC-BY-4.0", label: "CC BY 4.0 (credit me)" },
  { id: "CC0-1.0", label: "CC0 (anyone, for anything)" },
  { id: "CC-BY-SA-4.0", label: "CC BY-SA 4.0 (credit me, share alike)" },
  { id: "MIT", label: "MIT (keep my notice)" },
] as const;

/** Where a ready-made attachment point can go: the middle of each side of the part's box. */
export const SIDES = [
  { id: "bottom", label: "Bottom", axis: [0, 0, -1] },
  { id: "top", label: "Top", axis: [0, 0, 1] },
  { id: "front", label: "Front", axis: [1, 0, 0] },
  { id: "back", label: "Back", axis: [-1, 0, 0] },
  { id: "left", label: "Left", axis: [0, 1, 0] },
  { id: "right", label: "Right", axis: [0, -1, 0] },
  { id: "middle", label: "Middle", axis: [0, 0, 1] },
] as const;
export type SideId = (typeof SIDES)[number]["id"];

// ---- the draft card -------------------------------------------------------------------

/** What the editor's form holds. `units` only matters for STL files. */
export interface CardDraft {
  name: string;
  material: MaterialId;
  units: UnitId;
  attachments: AttachmentPoint[];
  joint: IngredientJoint;
  collision: CollisionShape;
  license: string;
}

export const unitScale = (u: UnitId): number => UNITS.find((x) => x.id === u)!.scale;

/** A friendly name from a file name: "left_wheel-v2.stl" → "Left wheel v2". */
export function nameFromFile(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, "").replace(/\.[A-Za-z0-9]{1,5}$/, "");
  const words = base.replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, "").replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
  const name = words ? words[0]!.toUpperCase() + words.slice(1) : "My part";
  return name.length > MAX_NAME_CHARS ? name.slice(0, MAX_NAME_CHARS).trimEnd() : name;
}

/**
 * Guess an STL file's units from its size. Most 3D tools save millimetres,
 * so millimetres win whenever the part would then be between 1 cm and 2 m
 * across; then centimetres; then metres.
 */
export function guessUnits(raw: Bounds): UnitId {
  const extent = Math.max(...raw.max.map((v, i) => v - raw.min[i]!));
  for (const u of ["mm", "cm", "m"] as const) {
    const size = extent * unitScale(u);
    if (size >= 0.01 && size <= MAX_EXTENT_M) return u;
  }
  return "mm";
}

/**
 * A simplified collision shape picked from the mesh: a box, cylinder or ball
 * when the mesh fills that shape closely, else the mesh's outline (convex hull).
 * Compares the mesh's volume with each shape fitted to its bounding box.
 * `startDraft` then checks MuJoCo lines the shape up with the mesh (`fitProblem`).
 */
export function guessCollision(vertices: readonly number[], faces: readonly number[], b: Bounds): CollisionShape {
  const d = b.max.map((v, i) => v - b.min[i]!) as Vec3;
  const boxVol = d[0] * d[1] * d[2];
  if (!(boxVol > 0)) return "convex";
  const vol = Math.abs(meshVolume(vertices, faces));
  const fill = vol / boxVol;
  const close = (a: number, c: number, tol = 0.08) => Math.abs(a - c) <= tol * Math.max(a, c);
  const [x, y, z] = d;
  if (fill > 0.9) return "box";
  // A ball fills π/6 of its box; a cylinder π/4 (its two round sides are equal).
  if (close(x, y) && close(y, z) && Math.abs(fill - Math.PI / 6) < 0.06) return "sphere";
  if ((close(x, y) || close(y, z) || close(x, z)) && Math.abs(fill - Math.PI / 4) < 0.06) return "cylinder";
  return "convex";
}

/** Signed volume of a closed triangle mesh (divergence theorem). */
export function meshVolume(v: readonly number[], f: readonly number[]): number {
  let six = 0;
  for (let t = 0; t + 2 < f.length; t += 3) {
    const a = 3 * f[t]!;
    const b = 3 * f[t + 1]!;
    const c = 3 * f[t + 2]!;
    six +=
      v[a]! * (v[b + 1]! * v[c + 2]! - v[b + 2]! * v[c + 1]!) -
      v[a + 1]! * (v[b]! * v[c + 2]! - v[b + 2]! * v[c]!) +
      v[a + 2]! * (v[b]! * v[c + 1]! - v[b + 1]! * v[c]!);
  }
  return six / 6;
}

/** A position rounded to a tenth of a millimetre (taps aren't more precise, and files stay readable). */
export function roundPoint(p: readonly number[]): Vec3 {
  return p.slice(0, 3).map((x) => Math.round(x * 10_000) / 10_000 + 0) as Vec3;
}

/** A unit axis rounded to 3 decimals; never all zero. */
export function roundAxis(a: readonly number[]): Vec3 {
  const len = Math.hypot(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0);
  if (!(len > 1e-9)) return [0, 0, 1];
  const r = a.slice(0, 3).map((x) => Math.round((x / len) * 1000) / 1000 + 0) as Vec3;
  return Math.hypot(...r) > 1e-9 ? r : [0, 0, 1];
}

/** The next free point name: "point1", "point2", … (names must be unique tokens). */
export function nextPointName(have: readonly AttachmentPoint[], base = "point"): string {
  const names = new Set(have.map((p) => p.name));
  for (let i = 1; ; i++) if (!names.has(`${base}${i}`)) return `${base}${i}`;
}

/** A ready-made attachment point in the middle of one side of the part's box. */
export function sidePoint(side: SideId, b: Bounds, have: readonly AttachmentPoint[]): AttachmentPoint {
  const s = SIDES.find((x) => x.id === side)!;
  const mid = b.min.map((v, i) => (v + b.max[i]!) / 2) as Vec3;
  const pos = side === "middle" ? mid : mid.map((m, i) => (s.axis[i]! > 0 ? b.max[i]! : s.axis[i]! < 0 ? b.min[i]! : m));
  const name = have.some((p) => p.name === side) ? nextPointName(have, side) : side;
  return { name, pos: clampPoint(roundPoint(pos)), axis: [...s.axis] as Vec3 };
}

/** A point the person tapped on the model, with the surface's outward direction as its axis. */
export function tappedPoint(pos: readonly number[], normal: readonly number[], have: readonly AttachmentPoint[]): AttachmentPoint {
  return { name: nextPointName(have), pos: clampPoint(roundPoint(pos)), axis: roundAxis(normal) };
}

const clampPoint = (p: Vec3): Vec3 => p.map((x) => Math.max(-MAX_EXTENT_M, Math.min(MAX_EXTENT_M, x))) as Vec3;

/** Which side a point is nearest to, in words ("bottom", "near the top"…), for the list. */
export function describePoint(p: AttachmentPoint, b: Bounds): string {
  const d = b.max.map((v, i) => v - b.min[i]!);
  const rel = p.pos.map((v, i) => (d[i]! > 1e-9 ? (v - b.min[i]!) / d[i]! : 0.5));
  const near = (x: number) => x < 0.15 || x > 0.85;
  const words: string[] = [];
  if (near(rel[2]!)) words.push(rel[2]! < 0.5 ? "bottom" : "top");
  if (near(rel[0]!)) words.push(rel[0]! < 0.5 ? "back" : "front");
  if (near(rel[1]!)) words.push(rel[1]! < 0.5 ? "right" : "left");
  return words.length ? `on the ${words.join(", ")}` : "in the middle";
}

// ---- reading the uploaded file -----------------------------------------------------

/** What the editor knows about the file before any choices are made. */
export interface UploadedPart {
  fileName: string;
  model: ModelShape;
  kind: "stl" | "mjcf";
  /** STL only: the mesh's bounds in the file's own units. */
  rawBounds?: Bounds;
  /** True when the file says its own units (an STL inside a model file), so there's nothing to choose. */
  unitsFixed?: boolean;
  draft: CardDraft;
}

/**
 * Sensible defaults for a freshly uploaded file: a name from the file, its
 * units guessed from its size, plastic, fixed, an automatic collision shape,
 * one attachment point on the bottom, and CC BY 4.0.
 */
export function startDraft(mj: Mujoco, fileName: string, model: ModelShape): Checked<UploadedPart> {
  const kind = model.shape.kind;
  const base: Omit<CardDraft, "attachments" | "collision"> = { name: nameFromFile(fileName), material: "plastic", units: "m", joint: "none", license: "CC-BY-4.0" };
  if (model.shape.kind === "stl") {
    const bytes = fromBase64(model.shape.data);
    if (!bytes) return { ok: false, reasons: ["The STL mesh isn't readable."] };
    // The gate's STL reader refuses parts over 2 m, and a millimetre file read as metres often is:
    // read it shrunk until it fits, then undo the shrinking to get the file's own numbers.
    let raw = parseStl(bytes, 1);
    let shrink = 1;
    for (const s of [0.01, 0.001, 1e-4, 1e-6]) {
      if (raw.ok || !/too big/.test(raw.reasons[0] ?? "")) break;
      shrink = s;
      raw = parseStl(bytes, s);
    }
    if (!raw.ok) return raw;
    const unshrink = (v: Vec3) => v.map((x) => Number((x / shrink).toPrecision(7))) as Vec3;
    const rawBounds: Bounds = { min: unshrink(raw.value.min), max: unshrink(raw.value.max) };
    // A model file (.xml / .mjz) that used an STL says its own scale; a bare STL gets a guess.
    const fixed = model.scale;
    const units = fixed === undefined ? guessUnits(rawBounds) : "m";
    const b = scaleBounds(rawBounds, fixed ?? unitScale(units));
    const collision = guessCollision(raw.value.vertices, raw.value.faces, { min: raw.value.min, max: raw.value.max });
    const draft: CardDraft = { ...base, units, collision, attachments: [sidePoint("bottom", b, [])] };
    const up: UploadedPart = { fileName, model, kind, rawBounds, unitsFixed: fixed !== undefined, draft };
    // Only suggest a simpler shape that MuJoCo will actually line up with the mesh.
    if (fitProblem(mj, up)) draft.collision = "convex";
    return { ok: true, value: up };
  }
  // MJCF parts are made of simple shapes already and collide as themselves. The card still needs a
  // primitive there (the A3 gate refuses "convex" for MJCF), so "box" is stored; the editor doesn't offer a choice.
  const draft: CardDraft = { ...base, collision: "box", attachments: [] };
  const up: UploadedPart = { fileName, model, kind, unitsFixed: true, draft };
  const b = partBounds(mj, up);
  if (!b.ok) return b;
  draft.attachments = [sidePoint("bottom", b.value, [])];
  return { ok: true, value: up };
}

export function scaleBounds(b: Bounds, s: number): Bounds {
  return { min: b.min.map((v) => v * s) as Vec3, max: b.max.map((v) => v * s) as Vec3 };
}

/** The card a draft makes (an MJCF part has no units and collides as its own shapes). */
export function draftCard(part: UploadedPart, draft: CardDraft = part.draft): IngredientCard {
  const card: IngredientCard = {
    name: draft.name.trim(),
    material: draft.material,
    attachments: draft.attachments.map((a) => ({ name: a.name, pos: [...a.pos] as Vec3, ...(a.axis ? { axis: [...a.axis] as Vec3 } : {}) })),
    joint: draft.joint,
    collision: part.kind === "mjcf" ? "box" : draft.collision,
    license: draft.license,
  };
  if (part.kind === "stl") card.scale = part.model.scale ?? unitScale(draft.units);
  return card;
}

/** The ingredient package the draft makes; its text is what My ingredients checks and keeps. */
export function draftPackage(part: UploadedPart, draft: CardDraft = part.draft): IngredientPackage {
  return packageFromModel(part.model, draftCard(part, draft));
}

/** Problems with the form itself, before the physics check, in plain words. */
export function draftProblems(draft: CardDraft): string[] {
  const out: string[] = [];
  if (!draft.name.trim()) out.push("Give the part a name.");
  if (draft.attachments.length === 0) out.push("Add at least one attachment point: tap the part, or pick a side.");
  return out;
}

// ---- physics: mass and size ---------------------------------------------------------

function prepared(part: UploadedPart, draft: CardDraft): Checked<PreparedIngredient> {
  return prepareIngredient(draftPackage(part, { ...draft, name: draft.name.trim() || "part" }));
}

/** A scene with just the part, at the origin, for the preview and for measuring it. */
export function previewScene(prep: PreparedIngredient): string {
  const { asset, body } = ingredientMjcf(prep, "p_");
  // An STL part is drawn as its mesh; when it collides as a simpler shape, that shape is shown see-through on top.
  const visual = prep.mesh && prep.pkg.card.collision !== "convex" ? `<geom type="mesh" mesh="p_mesh" contype="0" conaffinity="0" mass="0.001" rgba="0.85 0.6 0.3 1"/>` : "";
  const fitted = visual ? body.replace(/rgba="[^"]*"/, 'rgba="0.25 0.55 0.9 0.3"') : body;
  return `<mujoco model="part preview">
  <compiler angle="radian" autolimits="true"/>
  <asset>${asset}</asset>
  <worldbody>
    <body name="part">
${visual}
${fitted}
    </body>
  </worldbody>
</mujoco>`;
}

/** Open the part's preview scene (the caller disposes the Sim). */
export function openPreview(mj: Mujoco, part: UploadedPart, draft: CardDraft = part.draft): Checked<Sim> {
  const prep = prepared(part, draft);
  if (!prep.ok) return prep;
  try {
    return { ok: true, value: new Sim(mj, previewScene(prep.value)) };
  } catch (err) {
    const problem = partCompileProblem(err);
    return { ok: false, reasons: [problem.plain], details: [problem.engine] };
  }
}

/** The part's bounding box in its own frame (metres), from every geom's box (or only geom `only`). */
export function simBounds(sim: Sim, only?: number): Bounds {
  const m = sim.model;
  const d = sim.data;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let g = 0; g < m.ngeom; g++) {
    if (only !== undefined && g !== only) continue;
    const c = [m.geom_aabb[6 * g]!, m.geom_aabb[6 * g + 1]!, m.geom_aabb[6 * g + 2]!];
    const h = [m.geom_aabb[6 * g + 3]!, m.geom_aabb[6 * g + 4]!, m.geom_aabb[6 * g + 5]!];
    for (let corner = 0; corner < 8; corner++) {
      const local = [0, 1, 2].map((k) => c[k]! + ((corner >> k) & 1 ? h[k]! : -h[k]!));
      for (let i = 0; i < 3; i++) {
        let w = d.geom_xpos[3 * g + i]!;
        for (let k = 0; k < 3; k++) w += d.geom_xmat[9 * g + 3 * i + k]! * local[k]!;
        min[i] = Math.min(min[i]!, w);
        max[i] = Math.max(max[i]!, w);
      }
    }
  }
  return { min: roundPoint(min), max: roundPoint(max) };
}

/** How far apart two boxes' sizes are, as a fraction of the larger (0 = the same size). */
function sizeMismatch(a: Bounds, b: Bounds): number {
  let worst = 0;
  for (let i = 0; i < 3; i++) {
    const da = a.max[i]! - a.min[i]!;
    const db = b.max[i]! - b.min[i]!;
    worst = Math.max(worst, Math.abs(da - db) / Math.max(da, db, 1e-9));
  }
  return worst;
}

/** Most a simpler collision shape's size may differ from the mesh's, in any direction, and still count as fitting. */
export const FIT_TOLERANCE = 0.15;

/**
 * Whether the simpler collision shape MuJoCo fits to an STL mesh lines up
 * with it. MuJoCo fits a box, cylinder, ball or capsule along the mesh's own
 * axes of inertia, so for some parts (a wheel lying on its side, say) a
 * cylinder comes out standing up across the wheel. Returns a plain sentence
 * when the shape doesn't fit, else null. Always null for MJCF parts and for
 * the outline (convex hull), which follows the mesh.
 */
export function fitProblem(mj: Mujoco, part: UploadedPart, draft: CardDraft = part.draft): string | null {
  if (part.kind !== "stl" || draft.collision === "convex") return null;
  const sim = openPreview(mj, part, draft);
  if (!sim.ok) return null;
  try {
    // Geom 0 is the mesh as drawn; geom 1 the fitted shape (see previewScene).
    if (sim.value.model.ngeom < 2) return null;
    const off = sizeMismatch(simBounds(sim.value, 0), simBounds(sim.value, 1));
    return off > FIT_TOLERANCE ? "This shape doesn't line up with the part (see the see-through shape in the preview). Its outline fits better." : null;
  } finally {
    sim.value.dispose();
  }
}

/** The part's bounds with the draft's units. */
export function partBounds(mj: Mujoco, part: UploadedPart, draft: CardDraft = part.draft): Checked<Bounds> {
  if (part.rawBounds) return { ok: true, value: scaleBounds(part.rawBounds, part.model.scale ?? unitScale(draft.units)) };
  const sim = openPreview(mj, part, draft);
  if (!sim.ok) return sim;
  try {
    return { ok: true, value: simBounds(sim.value) };
  } finally {
    sim.value.dispose();
  }
}

/** The part's total mass (kg) for the draft's material and size, as MuJoCo computes it. */
export function partMass(mj: Mujoco, part: UploadedPart, draft: CardDraft = part.draft): Checked<number> {
  const prep = prepared(part, draft);
  if (!prep.ok) return prep;
  // The same model the drop test uses, without the floor or the preview's extra visual geom.
  const { asset, body } = ingredientMjcf(prep.value, "p_");
  let sim: Sim;
  try {
    sim = new Sim(mj, `<mujoco><compiler angle="radian" autolimits="true"/><asset>${asset}</asset><worldbody><body name="part"><freejoint/>${body}</body></worldbody></mujoco>`);
  } catch (err) {
    const problem = partCompileProblem(err);
    return { ok: false, reasons: [problem.plain], details: [problem.engine] };
  }
  try {
    let mass = 0;
    for (let b = 1; b < sim.model.nbody; b++) mass += sim.model.body_mass[b]!;
    return { ok: true, value: mass };
  } finally {
    sim.dispose();
  }
}

/**
 * Whether the part's weight is outside what the A3 gate accepts, said before
 * the person taps Add, with what they can change on the card. A mesh has
 * units to pick; an MJCF part doesn't, and its geoms may carry their own
 * masses. Uses the gate's own limits on the total mass, so the editor never
 * warns about a part the gate would accept. (The gate's "too light" check is
 * on the root body alone, so a many-body MJCF part with a weightless root can
 * still be refused at Add; that refusal shows above Add too.)
 */
export function massProblem(kg: number, kind: "mesh" | "mjcf"): string | null {
  if (kg > MAX_MASS_KG) {
    const fix = kind === "mesh" ? "Try a lighter material, or check the file's units." : "Try a lighter material, or check the masses in the model.";
    // 50.04 kg would read "about 50 kg: too heavy (the limit is 50 kg)".
    const shown = Number(kg.toPrecision(3)) > MAX_MASS_KG ? `about ${formatMass(kg)}` : `just over ${MAX_MASS_KG} kg`;
    return `Weighs ${shown}: too heavy (the limit is ${MAX_MASS_KG} kg). ${fix}`;
  }
  if (kg < MIN_MASS_KG) {
    const fix = kind === "mesh" ? "Try a heavier material, or check the file's units." : "Try a heavier material, or check the masses in the model.";
    return `Weighs under ${MIN_MASS_KG * 1000} g: too light to use. ${fix}`;
  }
  return null;
}

/** "6 × 2 × 6 cm": the part's size in the units people think in. */
export function describeSize(b: Bounds): string {
  const d = b.max.map((v, i) => v - b.min[i]!);
  const big = Math.max(...d);
  const [unit, k] = big >= 1 ? ["m", 1] : big >= 0.02 ? ["cm", 100] : ["mm", 1000];
  const fmt = (x: number) => String(Number((x * (k as number)).toPrecision(2)));
  return `${d.map(fmt).join(" × ")} ${unit as string}`;
}

/** Whether a choice of units makes the part too big or too small to be an ingredient. */
export function sizeProblem(b: Bounds): string | null {
  const big = Math.max(...b.max.map((v, i) => v - b.min[i]!));
  if (big > MAX_EXTENT_M) return `At this size the part is ${describeSize(b)}: too big (the limit is ${MAX_EXTENT_M} m across). Try smaller units.`;
  if (big < 0.002) return `At this size the part is ${describeSize(b)}: too small to use. Try bigger units.`;
  return null;
}

export { MATERIALS };
