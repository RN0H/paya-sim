/**
 * Ingredients: user-made parts, and the gate every one passes before use.
 *
 * An ingredient package is one JSON file:
 *
 *   {
 *     "format": "paya-ingredient", "version": 1,
 *     "card": { name, material or mass, attachments, joint, collision, license, scale? },
 *     "shape": { "kind": "stl", "data": "<base64 STL>" }
 *            | { "kind": "mjcf", "xml": "<geom …/><body …>…</body>" }
 *   }
 *
 * `validateIngredient()` checks, in order: the file is a package and not
 * something else (an executable, an archive); the schema (unknown fields
 * are refused, so nothing can ride along); size and mesh limits; that the
 * MJCF uses only plain body/geom/joint/site/inertial elements with
 * whitelisted attributes (no plugins, includes or file references); and a
 * physics sanity test: the part is dropped in an empty scene for 2 s and
 * must stay stable, with valid mass and inertia.
 *
 * Pure logic plus the physics engine wrapper: no DOM, no Three.js, so it
 * runs in Node (tests, a user's own agent) exactly as in the browser.
 * Every refusal is a plain-language sentence.
 *
 * Units: metres, kilograms, and angles in radians (MJCF `euler`, `range` and
 * `axisangle` values are read as radians, unlike MuJoCo's degree default).
 */
import { Sim, type Mujoco } from "../physics/engine";
import { partCompileProblem } from "./compileError";
import { xmlAttr } from "./compile";

export const INGREDIENT_FORMAT = "paya-ingredient";
export const INGREDIENT_VERSION = 1;

// ---- limits -----------------------------------------------------------------------

/** Largest package file (the JSON text, including the base64 mesh). */
export const MAX_PACKAGE_BYTES = 2_000_000;
/** Largest STL file inside a package. */
export const MAX_STL_BYTES = 1_400_000;
/** Most triangles a mesh may have (keeps phones fast). */
export const MAX_TRIANGLES = 20_000;
/** Longest MJCF fragment, and most elements in it. */
export const MAX_MJCF_CHARS = 100_000;
export const MAX_MJCF_ELEMENTS = 200;
export const MAX_MJCF_DEPTH = 12;
/** A part must fit in a box this big (metres)… */
export const MAX_EXTENT_M = 2;
/** …and be at least this big in its largest direction. */
export const MIN_EXTENT_M = 0.002;
/** Mass limits (kg). */
export const MIN_MASS_KG = 0.001;
export const MAX_MASS_KG = 50;
export const MAX_ATTACHMENTS = 16;
export const MAX_NAME_CHARS = 40;
export const MAX_LICENSE_CHARS = 64;
/** How long the drop test runs (simulated seconds). */
export const DROP_SECONDS = 2;

// ---- the card ---------------------------------------------------------------------

/** Materials and their densities (kg/m³): mass and inertia follow from shape × density. */
export const MATERIALS = {
  foam: 50,
  wood: 600,
  rubber: 1100,
  plastic: 1250,
  aluminium: 2700,
  steel: 7850,
} as const;
export type MaterialId = keyof typeof MATERIALS;

/** How the part moves relative to what it's attached to. */
export const JOINT_TYPES = ["none", "hinge", "slide"] as const;
export type IngredientJoint = (typeof JOINT_TYPES)[number];

/** The simplified shape used for collisions (`convex` = the mesh's convex hull). */
export const COLLISION_SHAPES = ["box", "sphere", "cylinder", "capsule", "convex"] as const;
export type CollisionShape = (typeof COLLISION_SHAPES)[number];

export interface AttachmentPoint {
  name: string;
  /** Position in the part's frame (metres, after `scale`). */
  pos: [number, number, number];
  /** Direction of the joint axis or mounting face (defaults to +z). */
  axis?: [number, number, number];
}

export interface IngredientCard {
  /** Shown to people. */
  name: string;
  /** Material (density) or an explicit total mass in kg: at least one. A mass wins. */
  material?: MaterialId;
  mass?: number;
  attachments: AttachmentPoint[];
  joint: IngredientJoint;
  collision: CollisionShape;
  /** The part's license, e.g. an SPDX id such as "CC-BY-4.0". */
  license: string;
  /** STL units → metres (0.001 for millimetres). Default 1. STL only. */
  scale?: number;
}

export type IngredientShape = { kind: "stl"; data: string } | { kind: "mjcf"; xml: string };

export interface IngredientPackage {
  format: typeof INGREDIENT_FORMAT;
  version: typeof INGREDIENT_VERSION;
  card: IngredientCard;
  shape: IngredientShape;
}

/**
 * `details` (optional) holds the physics engine's own words behind a plain
 * reason, for makers; it is never shown by default (#30).
 */
export type Checked<T> = { ok: true; value: T } | { ok: false; reasons: string[]; details?: string[] };

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const own = (o: Record<string, unknown>, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const isVec3 = (x: unknown): x is [number, number, number] => Array.isArray(x) && x.length === 3 && x.every((v) => typeof v === "number" && Number.isFinite(v));
/** No control characters and no bidirectional overrides (which can make a name display as something else). */
const PRINTABLE = /^[^\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]*$/;
const NAME_TOKEN = /^[A-Za-z0-9_-]{1,40}$/;

function unknownKeys(o: Record<string, unknown>, allowed: readonly string[], where: string, reasons: string[]): void {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) reasons.push(`The ${where} has a field we don't know ("${k.slice(0, 40)}"). Ingredient files can only hold the fields listed in the ingredient guide.`);
}

// ---- sniffing what the file is --------------------------------------------------

/** A plain reason when `bytes` look like a program or an archive rather than a package. */
export function sniffExecutable(bytes: Uint8Array): string | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  const text = new TextDecoder("latin1").decode(bytes.subarray(0, 64)).trimStart();
  if (starts(0x4d, 0x5a)) return "This file is a Windows program, not an ingredient. Ingredients can't contain programs.";
  if (starts(0x7f, 0x45, 0x4c, 0x46)) return "This file is a Linux program, not an ingredient. Ingredients can't contain programs.";
  if (starts(0xcf, 0xfa, 0xed, 0xfe) || starts(0xca, 0xfe, 0xba, 0xbe)) return "This file is a Mac program, not an ingredient. Ingredients can't contain programs.";
  if (starts(0x00, 0x61, 0x73, 0x6d)) return "This file is a WebAssembly program, not an ingredient. Ingredients can't contain programs.";
  if (text.startsWith("#!")) return "This file is a script, not an ingredient. Ingredients can't contain programs.";
  if (starts(0x50, 0x4b, 0x03, 0x04)) return "This file is a zip archive. Unzip it and pick the ingredient's .json file.";
  if (starts(0x80) && bytes[1] !== undefined && bytes[1] <= 5) return "This file is a Python pickle, which can run hidden code when opened, so we won't open it.";
  if (/^<(!doctype\s+html|html|script)/i.test(text)) return "This file is a web page, not an ingredient.";
  return null;
}

// ---- package schema ----------------------------------------------------------------

/**
 * Read a package file (bytes or text) and check its schema and limits.
 * Doesn't look inside the mesh or run physics: see `validateIngredient()`.
 */
export function parseIngredientPackage(input: Uint8Array | string): Checked<IngredientPackage> {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  if (bytes.length > MAX_PACKAGE_BYTES) return { ok: false, reasons: [`This ingredient file is too big (${mb(bytes.length)}; the limit is ${mb(MAX_PACKAGE_BYTES)}). Try a simpler mesh.`] };
  const sniff = sniffExecutable(bytes);
  if (sniff) return { ok: false, reasons: [sniff] };
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, reasons: ["This isn't an ingredient file (it isn't readable JSON). If you have an STL or MJCF file, add it with the card editor instead."] };
  }
  return checkPackage(data);
}

/** Check an already-parsed package object. */
export function checkPackage(data: unknown): Checked<IngredientPackage> {
  if (!isObject(data) || own(data, "format") !== INGREDIENT_FORMAT) return { ok: false, reasons: ["This isn't an ingredient file (it doesn't say \"format\": \"paya-ingredient\")."] };
  const version = own(data, "version");
  if (version !== INGREDIENT_VERSION) {
    return { ok: false, reasons: [typeof version === "number" && version > INGREDIENT_VERSION ? "This ingredient was made for a newer version of Paya Sim. Reload the page to get the latest version." : "This ingredient file has no valid version number."] };
  }
  const reasons: string[] = [];
  unknownKeys(data, ["format", "version", "card", "shape"], "file", reasons);
  const card = checkCard(own(data, "card"), reasons);
  const shape = checkShape(own(data, "shape"), reasons);
  if (card && shape && shape.kind === "mjcf" && card.scale !== undefined) reasons.push("The card's \"scale\" is only for STL meshes; write MJCF sizes in metres.");
  if (card && shape && shape.kind === "mjcf" && card.material === undefined) {
    // One rule for the gate and for robots: an MJCF part's mass comes from its geoms, made of the card's material
    // unless a geom gives its own mass or density. A total mass on the card would mean something else in each.
    reasons.push("An MJCF ingredient needs a material on the card (its geoms are made of it). To set exact masses, put mass=\"…\" on the geoms.");
  }
  if (card && shape && shape.kind === "mjcf" && card.mass !== undefined) {
    reasons.push("An MJCF ingredient's mass comes from its geoms: remove the card's mass and give a material (or put mass=\"…\" on the geoms).");
  }
  if (reasons.length || !card || !shape) return { ok: false, reasons: reasons.length ? reasons : ["This ingredient file is incomplete."] };
  return { ok: true, value: { format: INGREDIENT_FORMAT, version: INGREDIENT_VERSION, card, shape } };
}

function checkCard(x: unknown, reasons: string[]): IngredientCard | null {
  if (!isObject(x)) {
    reasons.push("The ingredient has no card (its name, material, attachment points, joint, collision shape and license).");
    return null;
  }
  const before = reasons.length;
  unknownKeys(x, ["name", "material", "mass", "attachments", "joint", "collision", "license", "scale"], "card", reasons);
  const name = own(x, "name");
  if (typeof name !== "string" || !name.trim()) reasons.push("The card needs a name.");
  else if (name.length > MAX_NAME_CHARS || !PRINTABLE.test(name)) reasons.push(`The card's name must be at most ${MAX_NAME_CHARS} ordinary characters.`);
  const material = own(x, "material");
  const mass = own(x, "mass");
  if (material === undefined && mass === undefined) reasons.push(`The card needs a material (${Object.keys(MATERIALS).join(", ")}) or a mass in kg.`);
  if (material !== undefined && !(typeof material === "string" && Object.prototype.hasOwnProperty.call(MATERIALS, material))) {
    reasons.push(`The card's material must be one of: ${Object.keys(MATERIALS).join(", ")}.`);
  }
  if (mass !== undefined && !(typeof mass === "number" && Number.isFinite(mass) && mass >= MIN_MASS_KG && mass <= MAX_MASS_KG)) {
    reasons.push(`The card's mass must be a number of kg between ${MIN_MASS_KG} and ${MAX_MASS_KG}.`);
  }
  const joint = own(x, "joint");
  if (!JOINT_TYPES.includes(joint as IngredientJoint)) reasons.push(`The card needs a joint type: ${JOINT_TYPES.join(", ")} ("none" for a fixed part).`);
  const collision = own(x, "collision");
  if (!COLLISION_SHAPES.includes(collision as CollisionShape)) reasons.push(`The card needs a collision shape: ${COLLISION_SHAPES.join(", ")}.`);
  const license = own(x, "license");
  if (typeof license !== "string" || !license.trim()) reasons.push("The card needs a license (for example \"CC-BY-4.0\" or \"MIT\"), so others know how they may use the part.");
  else if (license.length > MAX_LICENSE_CHARS || !/^[\x20-\x7e]+$/.test(license)) reasons.push(`The card's license must be at most ${MAX_LICENSE_CHARS} plain characters, like "CC-BY-4.0".`);
  const scale = own(x, "scale");
  if (scale !== undefined && !(typeof scale === "number" && Number.isFinite(scale) && scale > 0 && scale <= 10)) reasons.push("The card's scale must be a number above 0 and at most 10 (0.001 for a mesh in millimetres).");
  const attachments = own(x, "attachments");
  const points: AttachmentPoint[] = [];
  if (!Array.isArray(attachments) || attachments.length === 0) reasons.push("The card needs at least one attachment point (where the part connects to a robot).");
  else if (attachments.length > MAX_ATTACHMENTS) reasons.push(`The card has too many attachment points (the limit is ${MAX_ATTACHMENTS}).`);
  else {
    const names = new Set<string>();
    attachments.forEach((a, i) => {
      if (!isObject(a)) {
        reasons.push(`Attachment point ${i + 1} isn't readable.`);
        return;
      }
      unknownKeys(a, ["name", "pos", "axis"], `attachment point ${i + 1}`, reasons);
      const n = own(a, "name");
      const pos = own(a, "pos");
      const axis = own(a, "axis");
      if (typeof n !== "string" || !NAME_TOKEN.test(n)) reasons.push(`Attachment point ${i + 1} needs a short name (letters, digits, - and _).`);
      else if (names.has(n)) reasons.push(`Two attachment points are called "${n}".`);
      else names.add(n);
      if (!isVec3(pos) || pos.some((v) => Math.abs(v) > MAX_EXTENT_M)) reasons.push(`Attachment point ${i + 1} needs a position: three numbers in metres, within ${MAX_EXTENT_M} m of the part's origin.`);
      if (axis !== undefined && (!isVec3(axis) || Math.hypot(...axis) < 1e-9)) reasons.push(`Attachment point ${i + 1}'s axis must be three numbers that aren't all zero.`);
      if (typeof n === "string" && isVec3(pos)) points.push(axis !== undefined && isVec3(axis) ? { name: n, pos, axis } : { name: n, pos });
    });
  }
  if (reasons.length > before) return null;
  const card: IngredientCard = {
    name: (name as string).trim(),
    attachments: points,
    joint: joint as IngredientJoint,
    collision: collision as CollisionShape,
    license: license as string,
  };
  if (material !== undefined) card.material = material as MaterialId;
  if (mass !== undefined) card.mass = mass as number;
  if (scale !== undefined) card.scale = scale as number;
  return card;
}

function checkShape(x: unknown, reasons: string[]): IngredientShape | null {
  if (!isObject(x)) {
    reasons.push("The ingredient has no shape (an STL mesh or an MJCF fragment).");
    return null;
  }
  const kind = own(x, "kind");
  if (kind === "stl") {
    unknownKeys(x, ["kind", "data"], "shape", reasons);
    const raw = own(x, "data");
    // Accept base64 wrapped over lines (the \`base64\` command's default output).
    const data = typeof raw === "string" && raw.length <= MAX_PACKAGE_BYTES ? raw.replace(/[\r\n]/g, "") : raw;
    if (typeof data !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(data) || data.length % 4 !== 0 || data.length === 0) {
      reasons.push("The STL mesh isn't readable (it should be base64 text).");
      return null;
    }
    if ((data.length / 4) * 3 > MAX_STL_BYTES + 3) {
      reasons.push(`The STL mesh is too big (the limit is ${mb(MAX_STL_BYTES)}). Try simplifying it in your 3D tool.`);
      return null;
    }
    return { kind, data };
  }
  if (kind === "mjcf") {
    unknownKeys(x, ["kind", "xml"], "shape", reasons);
    const xml = own(x, "xml");
    if (typeof xml !== "string" || !xml.trim()) {
      reasons.push("The MJCF fragment is empty.");
      return null;
    }
    if (xml.length > MAX_MJCF_CHARS) {
      reasons.push(`The MJCF fragment is too long (the limit is ${MAX_MJCF_CHARS.toLocaleString("en-US")} characters).`);
      return null;
    }
    return { kind, xml };
  }
  reasons.push("The ingredient's shape must be an STL mesh (\"kind\": \"stl\") or an MJCF fragment (\"kind\": \"mjcf\").");
  return null;
}

const mb = (n: number) => `${(n / 1_000_000).toFixed(1)} MB`;

// ---- STL --------------------------------------------------------------------------

export interface Mesh {
  /** Unique vertices, xyz, in metres. */
  vertices: number[];
  /** Triangles as vertex indices. */
  faces: number[];
  triangles: number;
  /** Axis-aligned bounds. */
  min: [number, number, number];
  max: [number, number, number];
}

/** Decode standard base64 without relying on DOM APIs that Node lacks. */
export function fromBase64(text: string): Uint8Array | null {
  try {
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/**
 * Read a binary or ASCII STL, scaled to metres, with duplicate vertices
 * merged. Checks the triangle count, that every number is finite, and the
 * part's size.
 */
export function parseStl(bytes: Uint8Array, scale = 1): Checked<Mesh> {
  if (bytes.length > MAX_STL_BYTES) return { ok: false, reasons: [`The STL mesh is too big (the limit is ${mb(MAX_STL_BYTES)}).`] };
  const tris: number[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const binaryCount = bytes.length >= 84 ? view.getUint32(80, true) : -1;
  if (binaryCount >= 0 && bytes.length === 84 + 50 * binaryCount) {
    if (binaryCount > MAX_TRIANGLES) return tooMany(binaryCount);
    for (let t = 0; t < binaryCount; t++) {
      const at = 84 + t * 50 + 12; // skip the normal
      for (let k = 0; k < 9; k++) tris.push(view.getFloat32(at + k * 4, true));
    }
  } else {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return { ok: false, reasons: ["The STL mesh isn't readable (its size doesn't match a binary STL and it isn't text)."] };
    }
    if (!/^\s*solid\b/.test(text)) return { ok: false, reasons: ["The STL mesh isn't readable (it isn't a binary STL and doesn't start with \"solid\")."] };
    const re = /\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
    let m: RegExpExecArray | null;
    let n = 0;
    while ((m = re.exec(text))) {
      if (++n > MAX_TRIANGLES * 3) return tooMany(Math.floor((text.match(/\bvertex\s/g)?.length ?? 0) / 3));
      tris.push(Number(m[1]), Number(m[2]), Number(m[3]));
    }
    if (n % 3 !== 0) return { ok: false, reasons: ["The STL mesh isn't readable (a triangle doesn't have three corners)."] };
  }
  if (tris.length === 0) return { ok: false, reasons: ["The STL mesh has no triangles."] };
  if (!tris.every(Number.isFinite)) return { ok: false, reasons: ["The STL mesh has corners with impossible coordinates (not numbers or infinite)."] };
  // Merge identical corners so the mesh we hand MuJoCo stays small.
  const index = new Map<string, number>();
  const vertices: number[] = [];
  const faces: number[] = [];
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let kept = 0;
  for (let t = 0; t < tris.length; t += 9) {
    const ids: number[] = [];
    for (let c = 0; c < 3; c++) {
      const p = [0, 1, 2].map((k) => Number((shortestFloat32(tris[t + c * 3 + k]!) * scale).toPrecision(9)));
      const key = p.join(",");
      let id = index.get(key);
      if (id === undefined) {
        id = vertices.length / 3;
        index.set(key, id);
        vertices.push(p[0]!, p[1]!, p[2]!);
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k]!, p[k]!);
          max[k] = Math.max(max[k]!, p[k]!);
        }
      }
      ids.push(id);
    }
    if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) continue; // degenerate
    faces.push(ids[0]!, ids[1]!, ids[2]!);
    kept++;
  }
  if (kept === 0) return { ok: false, reasons: ["The STL mesh's triangles are all flat lines or points."] };
  if (vertices.length / 3 < 4) return { ok: false, reasons: ["The STL mesh is flat: a part needs some thickness."] };
  const size = [0, 1, 2].map((k) => max[k]! - min[k]!);
  const largest = Math.max(...size);
  if (largest > MAX_EXTENT_M) {
    return { ok: false, reasons: [`The part is too big (${largest.toFixed(2)} m across; the limit is ${MAX_EXTENT_M} m). If the mesh is in millimetres, set the card's scale to 0.001.`] };
  }
  if (largest < MIN_EXTENT_M) return { ok: false, reasons: [`The part is too small (under ${MIN_EXTENT_M * 1000} mm across). If the mesh is in metres but the card's scale shrinks it, check the scale.`] };
  if (Math.min(...size) <= 0) return { ok: false, reasons: ["The STL mesh is flat: a part needs some thickness."] };
  return { ok: true, value: { vertices, faces, triangles: kept, min, max } };
}

/**
 * STL stores float32: round to it (so binary and ASCII files of the same
 * mesh agree) and take the shortest decimal that is still that float32,
 * so 0.05 stays 0.05 rather than 0.0500000007.
 */
function shortestFloat32(x: number): number {
  const f = Math.fround(x);
  for (let p = 1; p < 9; p++) {
    const v = Number(f.toPrecision(p));
    if (Math.fround(v) === f) return v;
  }
  return Number(f.toPrecision(9));
}

const tooMany = (n: number): Checked<never> => ({
  ok: false,
  reasons: [`The STL mesh has too many triangles (${n.toLocaleString("en-US")}; the limit is ${MAX_TRIANGLES.toLocaleString("en-US")}). Simplify it ("decimate") in your 3D tool.`],
});

// ---- MJCF fragment ----------------------------------------------------------------

/** One element of an MJCF fragment, after checking. */
export interface MjcfElement {
  tag: string;
  attrs: [string, string][];
  children: MjcfElement[];
}

/** One decimal number. Unambiguous (no nested quantifiers that can split a digit run two ways), so it's linear time. */
const NUMBER = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d{1,3})?$/;
/** Longest attribute value we look at (checked before any pattern runs). */
const MAX_ATTR_CHARS = 400;
/** A space-separated list of numbers, checked token by token (no regex backtracking over the whole value). */
const isNumberList = (value: string): boolean => {
  const parts = value.trim().split(/\s+/);
  return parts.length > 0 && parts.length <= 40 && parts.every((t) => NUMBER.test(t));
};
const GEOM_TYPES = ["sphere", "capsule", "ellipsoid", "cylinder", "box"];
const POSE = ["pos", "quat", "euler", "axisangle"];
/** Every element and attribute an ingredient's MJCF may use. Anything else is refused. */
const MJCF_ALLOWED: Record<string, Record<string, "name" | "nums" | readonly string[]>> = {
  body: { name: "name", ...nums(POSE) },
  geom: { name: "name", type: GEOM_TYPES, ...nums([...POSE, "size", "fromto", "mass", "density", "friction", "rgba"]) },
  joint: { name: "name", type: ["hinge", "slide", "ball"], limited: ["true", "false", "auto"], ...nums(["pos", "axis", "range", "damping", "stiffness", "armature", "frictionloss", "springref"]) },
  site: { name: "name", type: GEOM_TYPES, ...nums([...POSE, "size", "rgba"]) },
  inertial: nums(["pos", "quat", "mass", "diaginertia", "fullinertia"]),
};
function nums(keys: string[]): Record<string, "nums"> {
  return Object.fromEntries(keys.map((k) => [k, "nums" as const]));
}
const CAN_HAVE_CHILDREN = new Set(["body"]);

/**
 * Parse an MJCF fragment: the contents of the part's body (geoms, sites, an
 * inertial, child bodies with joints). Only a strict subset of XML is
 * accepted: elements and attributes from a whitelist, numbers or keywords
 * as values, no text, entities, processing instructions or doctypes. The
 * fragment is rebuilt from this tree (`mjcfToXml`), so what reaches MuJoCo
 * is our own text, never the file's.
 */
export function parseMjcfFragment(xml: string): Checked<MjcfElement[]> {
  const fail = (why: string): Checked<never> => ({ ok: false, reasons: [`The MJCF fragment can't be used: ${why}`] });
  if (xml.length > MAX_MJCF_CHARS) return fail(`it's too long (the limit is ${MAX_MJCF_CHARS.toLocaleString("en-US")} characters).`);
  const src = xml.replace(/<!--(?:(?!--)[\s\S])*-->/g, " ");
  if (/<!|<\?|&|]]>/.test(src)) return fail("it contains a doctype, entity, CDATA section or processing instruction. Only plain elements are allowed.");
  const roots: MjcfElement[] = [];
  const stack: MjcfElement[] = [];
  let count = 0;
  // XML allows no space after "<" or between "/" and ">": the pattern has no two adjacent optional runs, so it stays linear.
  const tagRe = /<(\/?)([A-Za-z_][\w.-]*)((?:\s+[A-Za-z_][\w.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
  let at = 0;
  while (at < src.length) {
    const lt = src.indexOf("<", at);
    const text = lt < 0 ? src.slice(at) : src.slice(at, lt);
    if (text.trim()) return fail(`it contains text outside an element ("${text.trim().slice(0, 30)}").`);
    if (lt < 0) break;
    tagRe.lastIndex = lt;
    const m = tagRe.exec(src);
    if (!m) return fail(`an element near "${src.slice(lt, lt + 30)}" isn't well-formed.`);
    at = tagRe.lastIndex;
    const [, closing, tag, attrText, selfClosing] = m as unknown as [string, string, string, string, string];
    if (closing) {
      if (attrText.trim() || selfClosing) return fail(`the closing tag </${tag}> isn't well-formed.`);
      const open = stack.pop();
      if (!open || open.tag !== tag) return fail(`</${tag}> doesn't match an open element.`);
      continue;
    }
    const allowed = MJCF_ALLOWED[tag];
    if (!allowed) {
      return fail(
        tag === "freejoint" || tag === "include" || tag === "plugin" || tag === "mesh" || tag === "asset"
          ? `<${tag}> isn't allowed in an ingredient (only body, geom, joint, site and inertial are).`
          : `<${tag}> isn't one of the elements an ingredient may use (body, geom, joint, site, inertial).`,
      );
    }
    if (++count > MAX_MJCF_ELEMENTS) return fail(`it has more than ${MAX_MJCF_ELEMENTS} elements.`);
    const attrs: [string, string][] = [];
    const seen = new Set<string>();
    const attrRe = /([A-Za-z_][\w.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let a: RegExpExecArray | null;
    while ((a = attrRe.exec(attrText))) {
      const key = a[1]!;
      const value = a[2] ?? a[3] ?? "";
      const rule = allowed[key];
      if (!rule) return fail(`<${tag}> can't have the attribute "${key}" in an ingredient.`);
      if (seen.has(key)) return fail(`<${tag}> has "${key}" twice.`);
      seen.add(key);
      if (value.length > MAX_ATTR_CHARS) return fail(`<${tag} ${key}> is too long.`);
      if (rule === "name" ? !NAME_TOKEN.test(value) : rule === "nums" ? !isNumberList(value) : !rule.includes(value)) {
        return fail(`<${tag} ${key}="${value.slice(0, 30)}"> isn't a value we accept${rule === "nums" ? " (it should be numbers)" : rule === "name" ? " (names use letters, digits, - and _)" : ` (use one of: ${(rule as readonly string[]).join(", ")})`}.`);
      }
      if (rule === "nums" && value.trim().split(/\s+/).map(Number).some((v) => !Number.isFinite(v) || Math.abs(v) > 1e6)) return fail(`<${tag} ${key}> has a number that's far too large.`);
      attrs.push([key, value.trim().replace(/\s+/g, " ")]);
    }
    const el: MjcfElement = { tag, attrs, children: [] };
    const parent = stack[stack.length - 1];
    if (!parent && tag === "joint") {
      return fail("a <joint> can only go inside a child <body> (it joins that body to the part). The part's own joint to the robot is the card's joint type.");
    }
    if (parent) {
      if (!CAN_HAVE_CHILDREN.has(parent.tag)) return fail(`<${parent.tag}> can't contain other elements.`);
      parent.children.push(el);
    } else roots.push(el);
    if (!selfClosing) {
      stack.push(el);
      if (stack.length > MAX_MJCF_DEPTH) return fail(`its elements are nested more than ${MAX_MJCF_DEPTH} deep.`);
    }
  }
  if (stack.length) return fail(`<${stack[stack.length - 1]!.tag}> is never closed.`);
  if (!roots.length) return fail("it's empty.");
  if (!hasGeom(roots)) return fail("it has no geom, so the part would have no shape.");
  return { ok: true, value: roots };
}

const hasGeom = (els: MjcfElement[]): boolean => els.some((e) => e.tag === "geom" || hasGeom(e.children));

/** Our own XML text for a checked fragment. */
export function mjcfToXml(els: MjcfElement[], indent = ""): string {
  return els
    .map((e) => {
      const attrs = e.attrs.map(([k, v]) => ` ${k}="${xmlAttr(v)}"`).join("");
      if (!e.children.length) return `${indent}<${e.tag}${attrs}/>`;
      return `${indent}<${e.tag}${attrs}>\n${mjcfToXml(e.children, indent + "  ")}\n${indent}</${e.tag}>`;
    })
    .join("\n");
}

// ---- turning a package into MJCF --------------------------------------------------

/** A package whose shape has been read: ready to put in a model. */
export interface PreparedIngredient {
  pkg: IngredientPackage;
  mesh?: Mesh;
  fragment?: MjcfElement[];
}

/** Read the package's shape (STL or MJCF). */
export function prepareIngredient(pkg: IngredientPackage): Checked<PreparedIngredient> {
  if (pkg.shape.kind === "stl") {
    const bytes = fromBase64(pkg.shape.data);
    if (!bytes) return { ok: false, reasons: ["The STL mesh isn't readable (it should be base64 text)."] };
    const mesh = parseStl(bytes, pkg.card.scale ?? 1);
    return mesh.ok ? { ok: true, value: { pkg, mesh: mesh.value } } : mesh;
  }
  if (pkg.card.collision === "convex") {
    // MJCF parts are made of primitives already; "convex" would mean nothing.
    return { ok: false, reasons: ["An MJCF ingredient's collision shape comes from its own geoms: set the card's collision to the closest primitive (box, sphere, cylinder or capsule)."] };
  }
  const fragment = parseMjcfFragment(pkg.shape.xml);
  return fragment.ok ? { ok: true, value: { pkg, fragment: fragment.value } } : fragment;
}

const num = (n: number) => String(Number(n.toPrecision(9)));

/**
 * MJCF for the part: `asset` (mesh, if any) and `body` (the contents of the
 * part's body). Names are prefixed with `prefix` so several ingredients can
 * share one model.
 */
export function ingredientMjcf(prep: PreparedIngredient, prefix = "ing_"): { asset: string; body: string } {
  const { card } = prep.pkg;
  const massAttr = (mass: number | undefined) => (mass !== undefined ? `mass="${num(mass)}"` : `density="${MATERIALS[card.material!]}"`);
  if (prep.mesh) {
    const { vertices, faces } = prep.mesh;
    const mesh = `${prefix}mesh`;
    const asset = `<mesh name="${mesh}" vertex="${vertices.map(num).join(" ")}" face="${faces.join(" ")}"/>`;
    // One geom: the collision shape, fitted to the mesh by MuJoCo; it also carries the mass.
    const type = card.collision === "convex" ? "mesh" : card.collision;
    const body = `<geom name="${prefix}shape" type="${type}" mesh="${mesh}" ${massAttr(card.mass)} rgba="0.85 0.6 0.3 1"/>`;
    return { asset, body };
  }
  let els = renameFragment(prep.fragment!, prefix);
  // Geoms that don't say their own mass or density are made of the card's material.
  if (card.material) els = withDensity(els, MATERIALS[card.material]);
  return { asset: "", body: mjcfToXml(els) };
}

function withDensity(els: MjcfElement[], density: number): MjcfElement[] {
  return els.map((e) => ({
    tag: e.tag,
    attrs: e.tag === "geom" && !e.attrs.some(([k]) => k === "mass" || k === "density") ? [...e.attrs, ["density", String(density)] as [string, string]] : e.attrs,
    children: withDensity(e.children, density),
  }));
}

function renameFragment(els: MjcfElement[], prefix: string): MjcfElement[] {
  return els.map((e) => ({ tag: e.tag, attrs: e.attrs.map(([k, v]) => [k, k === "name" ? prefix + v : v] as [string, string]), children: renameFragment(e.children, prefix) }));
}

/** A complete test scene: a floor and the part on a free joint, `height` m up. */
export function dropScene(prep: PreparedIngredient, height = 0.5): string {
  const { asset, body } = ingredientMjcf(prep);
  return `<mujoco model="ingredient drop test">
  <compiler angle="radian" autolimits="true"/>
  <option timestep="0.002" integrator="implicitfast"/>
  <asset>${asset}</asset>
  <worldbody>
    <geom name="floor" type="plane" size="5 5 0.1"/>
    <body name="ingredient" pos="0 0 ${num(height)}">
      <freejoint name="ingredient_free"/>
${body}
    </body>
  </worldbody>
</mujoco>`;
}

// ---- the drop test ---------------------------------------------------------------

export interface DropReport {
  /** Total mass of the part (kg). */
  mass: number;
  /** Height of the part's root body after the drop (m). */
  restHeight: number;
  /** Largest speed of any degree of freedom at the end (m/s or rad/s). */
  finalSpeed: number;
}

/**
 * Drop the part on an empty floor for `DROP_SECONDS` and check the physics
 * stays sane: it compiles, never goes unstable, mass and inertia are valid,
 * and it doesn't fall through the floor or fly away.
 */
export function dropTest(mj: Mujoco, prep: PreparedIngredient): Checked<DropReport> {
  let sim: Sim;
  try {
    sim = new Sim(mj, dropScene(prep, 0));
  } catch (err) {
    const problem = partCompileProblem(err);
    return { ok: false, reasons: [problem.plain], details: [problem.engine] };
  }
  try {
    const m = sim.model;
    const nbody = m.nbody;
    let mass = 0;
    for (let b = 1; b < nbody; b++) {
      const bm = m.body_mass[b]!;
      const inertia = [m.body_inertia[b * 3]!, m.body_inertia[b * 3 + 1]!, m.body_inertia[b * 3 + 2]!];
      if (!Number.isFinite(bm) || bm < 0 || inertia.some((v) => !Number.isFinite(v) || v < 0)) return { ok: false, reasons: ["The part's mass or inertia isn't valid (a negative or impossible value)."] };
      if (bm > 0) {
        const [a, b2, c] = inertia as [number, number, number];
        // The triangle inequality every real inertia satisfies (with a little rounding slack).
        const slack = 1e-9 + 1e-6 * (a + b2 + c);
        if (a + b2 + slack < c || a + c + slack < b2 || b2 + c + slack < a) return { ok: false, reasons: ["The part's inertia isn't physically possible (check the inertial values)."] };
      }
      mass += bm;
    }
    const rootMass = m.body_mass[1]!;
    if (!(rootMass >= MIN_MASS_KG)) return { ok: false, reasons: [`The part is too light (under ${MIN_MASS_KG * 1000} g). Give it a mass or a denser material.`] };
    if (mass > MAX_MASS_KG) return { ok: false, reasons: [`The part is too heavy (${mass.toFixed(1)} kg; the limit is ${MAX_MASS_KG} kg).`] };
    // Lift the part so its lowest point starts 5 cm above the floor.
    const d = sim.data;
    let low = Infinity;
    let high = -Infinity;
    for (let g = 1; g < m.ngeom; g++) {
      const z = d.geom_xpos[g * 3 + 2]!;
      const r = m.geom_rbound[g]!;
      low = Math.min(low, z - r);
      high = Math.max(high, z + r);
    }
    if (high - low > MAX_EXTENT_M * 2) return { ok: false, reasons: [`The part is too big (the limit is ${MAX_EXTENT_M} m across).`] };
    d.qpos[2] = 0.05 - low;
    mj.mj_forward(m, d);
    const steps = Math.round(DROP_SECONDS / sim.timestep);
    for (let i = 0; i < steps; i++) {
      sim.step();
      if (sim.instabilityCount() > 0 || sim.hasInvalidState()) {
        return { ok: false, reasons: ["The part blew up in the physics test (it became unstable when dropped on the floor). Check its joints, masses and stiffness."] };
      }
    }
    const restHeight = d.qpos[2]!;
    if (restHeight < -0.05) return { ok: false, reasons: ["The part fell through the floor in the physics test. Check its collision shape."] };
    let finalSpeed = 0;
    for (const v of d.qvel) finalSpeed = Math.max(finalSpeed, Math.abs(v));
    if (finalSpeed > 50) return { ok: false, reasons: ["The part blew up in the physics test (it was still moving wildly after being dropped on the floor). Check its joints, masses and stiffness."] };
    return { ok: true, value: { mass, restHeight, finalSpeed } };
  } finally {
    sim.dispose();
  }
}

// ---- the gate ---------------------------------------------------------------------

export interface ValidIngredient {
  pkg: IngredientPackage;
  prepared: PreparedIngredient;
  drop: DropReport;
}

/**
 * The gate every ingredient passes before use, whoever made it: schema,
 * limits, nothing executable, then the physics drop test.
 */
export function validateIngredient(mj: Mujoco, file: Uint8Array | string): Checked<ValidIngredient> {
  const pkg = parseIngredientPackage(file);
  if (!pkg.ok) return pkg;
  const prepared = prepareIngredient(pkg.value);
  if (!prepared.ok) return prepared;
  const drop = dropTest(mj, prepared.value);
  if (!drop.ok) return drop;
  return { ok: true, value: { pkg: pkg.value, prepared: prepared.value, drop: drop.value } };
}
