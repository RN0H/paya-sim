/**
 * MuJoCo Live-style model sources for ingredients.
 *
 * MuJoCo Live (live.mujoco.org) opens models from `https://` URLs, from the
 * `github:owner/repo/ref/path/to/model.xml` shorthand, and from `.mjz` zip
 * archives. This module lets the same sources become Paya ingredients:
 *
 * - `parseModelSource(text)` checks a source and resolves it to the HTTPS
 *   URL to fetch (fetching is the caller's job, so this stays pure);
 * - `readModelFile(name, bytes)` turns a fetched or uploaded model file
 *   (`.xml`, `.mjz`, `.stl`) into an ingredient shape: the model's one body,
 *   rebuilt through the ingredient MJCF whitelist, or its one STL mesh;
 * - `validateModelFile(mj, name, bytes, card)` runs that shape through the
 *   very same gate as every other ingredient (`validateIngredient`).
 *
 * `.mjb` files are refused: they're compiled models tied to one MuJoCo
 * version, and can't be checked like a readable model. Pickles are refused
 * too. Pure plus the physics engine: no DOM, no Three.js.
 */
import type { Mujoco } from "../physics/engine";
import { looksLikeZip, readZip } from "../share/zip";
import {
  INGREDIENT_FORMAT,
  INGREDIENT_VERSION,
  MAX_PACKAGE_BYTES,
  MAX_STL_BYTES,
  mjcfToXml,
  parseMjcfFragment,
  sniffExecutable,
  validateIngredient,
  type Checked,
  type IngredientCard,
  type IngredientPackage,
  type IngredientShape,
  type MjcfElement,
  type ValidIngredient,
} from "./ingredient";

export type ModelFileKind = "xml" | "mjz" | "stl" | "ingredient";

export interface ModelSource {
  /** The HTTPS URL to fetch. */
  url: string;
  /** What the file should be, from its name. */
  kind: ModelFileKind;
  /** The file's name (last path segment). */
  name: string;
}

/** Longest model source we read (a GitHub path or URL). */
export const MAX_SOURCE_CHARS = 2048;
/** Longest model XML we look inside (whole models are bigger than ingredient fragments). */
export const MAX_MODEL_XML_CHARS = 400_000;

const MJB_REASON =
  "This is a .mjb file: a compiled model that only works with one exact version of MuJoCo, and we can't check what's inside it. Use the model's .xml file or a .mjz archive instead.";
const PICKLE_REASON = "This is a Python pickle file, which can run hidden code when opened, so we won't open it.";

/** The kind of model file a name points to, or a plain reason it can't be used. */
export function kindFromName(name: string): Checked<ModelFileKind> {
  const ext = /\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase();
  switch (ext) {
    case "xml":
    case "mjcf":
      return { ok: true, value: "xml" };
    case "mjz":
    case "zip":
      return { ok: true, value: "mjz" };
    case "stl":
      return { ok: true, value: "stl" };
    case "json":
      return { ok: true, value: "ingredient" };
    case "mjb":
      return { ok: false, reasons: [MJB_REASON] };
    case "pt":
    case "pth":
    case "pkl":
    case "pickle":
    case "ckpt":
      return { ok: false, reasons: [PICKLE_REASON] };
    case "urdf":
      return { ok: false, reasons: ["URDF files aren't supported yet. Convert the robot to MJCF (.xml) first."] };
    default:
      return { ok: false, reasons: ["We can only use model files ending in .xml, .mjz or .stl (or a Paya ingredient .json)."] };
  }
}

const GITHUB_OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const GITHUB_REPO = /^[A-Za-z0-9._-]{1,100}$/;
const PATH_PART = /^[A-Za-z0-9._~@+-]{1,255}$/;

/**
 * Check a model source and resolve it to the HTTPS URL to fetch.
 * Accepts `https://…` and `github:owner/repo/ref/path/to/file` (MuJoCo Live's
 * shorthand; `ref` is a branch, tag or commit, and a commit pins it).
 */
export function parseModelSource(text: string): Checked<ModelSource> {
  const src = text.trim();
  if (!src) return { ok: false, reasons: ["Paste a model link first."] };
  if (src.length > MAX_SOURCE_CHARS) return { ok: false, reasons: ["This link is too long."] };
  let url: URL;
  if (/^github:/i.test(src)) {
    const parts = src.slice("github:".length).replace(/^\/+/, "").split("/");
    const [owner, repo, ref, ...path] = parts;
    const shape = "GitHub links look like github:owner/repo/branch/path/to/model.xml.";
    if (!owner || !repo || !ref || !path.length) return { ok: false, reasons: [`This GitHub link is missing a part. ${shape}`] };
    if (!GITHUB_OWNER.test(owner) || !GITHUB_REPO.test(repo) || repo === "." || repo === "..") return { ok: false, reasons: [`This GitHub link's owner or repository name isn't valid. ${shape}`] };
    if (![ref, ...path].every((p) => PATH_PART.test(p) && p !== "." && p !== "..")) return { ok: false, reasons: [`This GitHub link's branch or file path isn't valid. ${shape}`] };
    url = new URL(`https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path.join("/")}`);
  } else {
    try {
      url = new URL(src);
    } catch {
      return { ok: false, reasons: ["This isn't a link we can open. Use an https:// link or github:owner/repo/branch/path/to/model.xml."] };
    }
    if (url.protocol === "http:") return { ok: false, reasons: ["This link isn't secure (http). Use the https:// version of the link."] };
    if (url.protocol !== "https:") return { ok: false, reasons: ["Only https:// and github: links can be used."] };
    if (url.username || url.password) return { ok: false, reasons: ["Links with a password in them can't be used."] };
  }
  const segments = url.pathname.split("/");
  let name: string;
  try {
    name = decodeURIComponent(segments[segments.length - 1] ?? "");
  } catch {
    return { ok: false, reasons: ["This link's file name isn't readable."] };
  }
  const kind = kindFromName(name);
  if (!kind.ok) return kind;
  return { ok: true, value: { url: url.href, kind: kind.value, name } };
}

/** True for MuJoCo's compiled-model files (.mjb): they start with the number 54321. */
export function looksLikeMjb(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x31 && bytes[1] === 0xd4 && bytes[2] === 0 && bytes[3] === 0;
}

/** What a model file turned into: an ingredient shape, plus a scale for an STL from a model. */
export interface ModelShape {
  shape: IngredientShape;
  /** For an STL mesh referenced by a model: its uniform `scale` (STL units → metres). */
  scale?: number;
  /** Where the shape came from inside the file, for messages ("model.xml", "parts/wheel.stl"). */
  from: string;
}

/**
 * Read a model file (uploaded or fetched) into an ingredient shape. The
 * file's content decides, not just its name: a zip is read as `.mjz`, a
 * compiled `.mjb` or a program is refused whatever it's called.
 */
export async function readModelFile(name: string, bytes: Uint8Array): Promise<Checked<ModelShape>> {
  if (bytes.length > MAX_PACKAGE_BYTES) return { ok: false, reasons: [`This file is too big (the limit is ${(MAX_PACKAGE_BYTES / 1e6).toFixed(1)} MB).`] };
  if (looksLikeMjb(bytes)) return { ok: false, reasons: [MJB_REASON] };
  if (looksLikeZip(bytes)) return readMjz(bytes);
  const sniff = sniffExecutable(bytes);
  if (sniff) return { ok: false, reasons: [sniff] };
  const kind = kindFromName(name);
  if (!kind.ok) return kind;
  if (kind.value === "mjz") return { ok: false, reasons: ["This .mjz file isn't a zip archive, so it can't be opened."] };
  if (kind.value === "ingredient") return { ok: false, reasons: ["This is an ingredient file: add it as an ingredient, not as a model."] };
  if (kind.value === "stl") {
    const tooBig = stlTooBig(bytes, name);
    return tooBig ?? { ok: true, value: { shape: { kind: "stl", data: toBase64(bytes) }, from: name } };
  }
  const xml = decodeText(bytes);
  if (xml === null) return { ok: false, reasons: ["This model file isn't readable text."] };
  return shapeFromModelXml(xml, name, new Map());
}

/** Read a `.mjz` archive: its root model XML and the files it may refer to. */
async function readMjz(bytes: Uint8Array): Promise<Checked<ModelShape>> {
  const zip = await readZip(bytes, { maxEntries: 64, maxTotalBytes: MAX_PACKAGE_BYTES });
  if (!zip.ok) return zip;
  const files = new Map(zip.value.map((e) => [e.name, e.data]));
  // MuJoCo's encoder writes the model as model.xml; otherwise take the only XML at the top.
  const top = zip.value.filter((e) => !e.name.includes("/") && /\.xml$/i.test(e.name));
  const root = files.has("model.xml") ? "model.xml" : top.length === 1 ? top[0]!.name : null;
  if (!root) {
    return { ok: false, reasons: [top.length ? "This archive has several model files at its top level, and none is called model.xml, so we can't tell which one is the model." : "This archive has no model file (model.xml) in it."] };
  }
  for (const e of zip.value) {
    if (looksLikeMjb(e.data)) return { ok: false, reasons: [`The archive contains a compiled .mjb model ("${e.name}"). ${MJB_REASON}`] };
    const sniff = sniffExecutable(e.data);
    if (sniff && !/\.(stl|xml)$/i.test(e.name)) return { ok: false, reasons: [`"${e.name}" in the archive: ${sniff}`] };
  }
  const xml = decodeText(files.get(root)!);
  if (xml === null) return { ok: false, reasons: [`The archive's model file (${root}) isn't readable text.`] };
  return shapeFromModelXml(xml, root, files);
}

function stlTooBig(bytes: Uint8Array, name: string): Checked<never> | null {
  return bytes.length > MAX_STL_BYTES ? { ok: false, reasons: [`The mesh "${name.slice(0, 60)}" is too big (the limit is ${(MAX_STL_BYTES / 1e6).toFixed(1)} MB). Try a simpler mesh.`] } : null;
}

function decodeText(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return null;
  }
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// ---- reading a whole model ------------------------------------------------------------

/** One element found in a model's text: tag, attributes and where it sits. */
interface Tag {
  tag: string;
  attrs: Map<string, string>;
  /** Index of "<" and just past ">" of the start tag. */
  start: number;
  openEnd: number;
  /** Just past the end of the element (its closing tag, or the start tag if self-closing). */
  end: number;
  children: Tag[];
}

const TAG_RE = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
const ATTR_RE = /([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Parse a whole model's element tree (plain XML subset: no doctype, entities or CDATA). */
function parseModelTree(src: string): Checked<Tag[]> {
  const fail = (why: string): Checked<never> => ({ ok: false, reasons: [`This model can't be used as an ingredient: ${why}`] });
  const roots: Tag[] = [];
  const stack: Tag[] = [];
  let at = 0;
  let count = 0;
  while (at < src.length) {
    const lt = src.indexOf("<", at);
    if (lt < 0) break;
    TAG_RE.lastIndex = lt;
    const m = TAG_RE.exec(src);
    if (!m) return fail(`an element near "${src.slice(lt, lt + 30)}" isn't well-formed.`);
    at = TAG_RE.lastIndex;
    const [, closing, tag, attrText, selfClosing] = m as unknown as [string, string, string, string, string];
    if (closing) {
      const open = stack.pop();
      if (!open || open.tag !== tag) return fail(`</${tag}> doesn't match an open element.`);
      open.end = at;
      continue;
    }
    if (++count > 20_000) return fail("it has too many elements.");
    const attrs = new Map<string, string>();
    let a: RegExpExecArray | null;
    ATTR_RE.lastIndex = 0;
    while ((a = ATTR_RE.exec(attrText))) attrs.set(a[1]!, a[2] ?? a[3] ?? "");
    const el: Tag = { tag, attrs, start: lt, openEnd: at, end: at, children: [] };
    (stack[stack.length - 1]?.children ?? roots).push(el);
    if (!selfClosing) {
      stack.push(el);
      if (stack.length > 64) return fail("its elements are nested too deep.");
    }
  }
  if (stack.length) return fail(`<${stack[stack.length - 1]!.tag}> is never closed.`);
  return { ok: true, value: roots };
}

const ANGLE_ATTRS = new Set(["euler", "axisangle"]);
const DEG = Math.PI / 180;

/**
 * Turn a whole MJCF model into an ingredient shape: the model's one top-level
 * body (lights, cameras, the floor and other fixed scenery are left out), or
 * the one STL mesh that body is made of.
 */
export function shapeFromModelXml(xml: string, from: string, files: Map<string, Uint8Array>): Checked<ModelShape> {
  const fail = (why: string): Checked<never> => ({ ok: false, reasons: [`This model can't be used as an ingredient: ${why}`] });
  if (xml.length > MAX_MODEL_XML_CHARS) return fail(`it's too long (the limit is ${MAX_MODEL_XML_CHARS.toLocaleString("en-US")} characters).`);
  let src = xml.replace(/^\s*<\?xml[^>]*\?>/, "");
  src = src.replace(/<!--(?:(?!--)[\s\S])*-->/g, (c) => " ".repeat(c.length));
  if (/<!|<\?|&(?!(?:amp|lt|gt|quot|apos);)|]]>/.test(src)) return fail("it contains a doctype, entity or other XML feature we don't read.");
  const tree = parseModelTree(src);
  if (!tree.ok) return tree;
  const root = tree.value.find((t) => t.tag === "mujoco");
  if (!root || tree.value.length !== 1) return fail("it isn't a MuJoCo model (it should have one <mujoco> element).");
  const sections = root.children;
  const find = (tag: string) => sections.filter((s) => s.tag === tag);
  if (find("include").length || src.includes("<include")) return fail("it includes other model files (<include>). Use a model that's one file, or a .mjz archive made by MuJoCo.");
  if (find("default").some((d) => d.children.length)) return fail("it uses shared settings (<default> classes), which an ingredient can't carry. Put the settings on each element instead.");
  if (find("extension").length || src.includes("<plugin")) return fail("it uses plugins, which an ingredient can't contain.");
  if (find("compiler").length > 1) return fail("it has more than one <compiler> setting. Merge them into one.");
  const compiler = find("compiler")[0];
  const radians = compiler?.attrs.get("angle") === "radian";
  const eulerseq = compiler?.attrs.get("eulerseq");
  if (eulerseq !== undefined && eulerseq !== "xyz") return fail(`it uses a different Euler angle order (eulerseq="${eulerseq.slice(0, 8)}"). Use the default order (xyz).`);
  const worldbodies = find("worldbody");
  if (worldbodies.length !== 1) return fail("it should have exactly one <worldbody>.");
  const bodies = worldbodies[0]!.children.filter((c) => c.tag === "body");
  const other = worldbodies[0]!.children.filter((c) => !["body", "light", "camera", "geom", "site"].includes(c.tag));
  if (other.length) return fail(`its world has a <${other[0]!.tag}>, which an ingredient can't contain.`);
  if (bodies.length !== 1) return fail(bodies.length ? `it has ${bodies.length} separate parts at the top of its world. An ingredient is one part: use a model with one top-level <body>.` : "it has no <body>: an ingredient is one moving part.");
  const body = bodies[0]!;

  // The part's own joint to the robot is the card's joint type: drop a free joint on the top body.
  const kept = body.children.filter((c) => !(c.tag === "freejoint" || (c.tag === "joint" && c.attrs.get("type") === "free")));

  // A body made of one mesh: the mesh is the shape.
  const meshGeoms = collect(kept, (t) => t.tag === "geom" && (t.attrs.get("type") === "mesh" || t.attrs.has("mesh")));
  if (meshGeoms.length) {
    if (kept.length !== 1) return fail("its part has a mesh plus other shapes, parts, joints or sites. A mesh ingredient is one mesh on its own: export it as a single STL file instead.");
    const posed = ["pos", "quat", "euler", "axisangle", "xyaxes", "zaxis", "fromto"].filter((k) => meshGeoms[0]!.attrs.has(k));
    if (posed.length) return fail(`its mesh is moved or turned inside the part (${posed.join(", ")}). Put the mesh at the part's origin, or export it as a single STL file.`);
    const meshName = meshGeoms[0]!.attrs.get("mesh") ?? "";
    const asset = find("asset").flatMap((a) => a.children).find((c) => c.tag === "mesh" && (c.attrs.get("name") ?? baseName(c.attrs.get("file") ?? "")) === meshName);
    const file = asset?.attrs.get("file");
    if (!asset || !file) return fail("its mesh isn't a file we can find in the model.");
    if (asset.attrs.has("refpos") || asset.attrs.has("refquat")) return fail("its mesh is re-centred (refpos or refquat), which isn't supported. Export it as a single STL file instead.");
    if (!/\.stl$/i.test(file)) return fail(`its mesh "${file.slice(0, 60)}" isn't an STL file. Only STL meshes are supported for now.`);
    const meshdir = compiler?.attrs.get("meshdir") ?? compiler?.attrs.get("assetdir") ?? "";
    const path = joinPath(meshdir, file);
    const data = path ? files.get(path) : undefined;
    if (!data) return fail(`its mesh file "${file.slice(0, 60)}" isn't included. Use a .mjz archive that contains it, or upload the STL file itself.`);
    const tooBig = stlTooBig(data, path!);
    if (tooBig) return tooBig;
    const scale = asset.attrs.get("scale")?.trim().split(/\s+/).map(Number);
    if (scale && (scale.length !== 3 || scale.some((s) => !(s > 0)) || scale[0] !== scale[1] || scale[1] !== scale[2])) return fail("its mesh is stretched differently along each axis (scale). Only the same scale on every axis is supported.");
    return { ok: true, value: { shape: { kind: "stl", data: toBase64(data) }, scale: scale?.[0], from: path! } };
  }

  // Primitive shapes: the body's contents, rebuilt through the ingredient whitelist.
  const inner = kept.map((c) => src.slice(c.start, c.end)).join("\n");
  const fragment = parseMjcfFragment(inner);
  if (!fragment.ok) return fragment;
  if (!radians) toRadians(fragment.value);
  return { ok: true, value: { shape: { kind: "mjcf", xml: mjcfToXml(fragment.value) }, from } };
}

function collect(tags: Tag[], pred: (t: Tag) => boolean): Tag[] {
  return tags.flatMap((t) => [...(pred(t) ? [t] : []), ...collect(t.children, pred)]);
}

function baseName(file: string): string {
  return (file.split("/").pop() ?? "").replace(/\.[^.]*$/, "");
}

/** `dir` + `file` as an archive path, or null when it would leave the archive. */
function joinPath(dir: string, file: string): string | null {
  const parts = [...dir.split("/"), ...file.split("/")].filter((p) => p && p !== ".");
  if (!parts.length || parts.includes("..") || file.startsWith("/") || dir.startsWith("/")) return null;
  return parts.join("/");
}

/** Ingredients read angles as radians; MJCF's default is degrees. Convert in place. */
function toRadians(els: MjcfElement[]): void {
  for (const e of els) {
    const type = e.attrs.find(([k]) => k === "type")?.[1] ?? "hinge";
    for (const pair of e.attrs) {
      const [key, value] = pair;
      const isAngleRange = e.tag === "joint" && (key === "range" || key === "springref") && (type === "hinge" || type === "ball");
      if (!ANGLE_ATTRS.has(key) && !isAngleRange) continue;
      const nums = value.split(" ").map(Number);
      const out = key === "axisangle" ? nums.map((n, i) => (i === 3 ? n * DEG : n)) : nums.map((n) => n * DEG);
      pair[1] = out.map((n) => String(n)).join(" ");
    }
    toRadians(e.children);
  }
}

// ---- the gate ---------------------------------------------------------------------------

/** The ingredient package for a model file's shape and a card. */
export function packageFromModel(model: ModelShape, card: IngredientCard): IngredientPackage {
  const withScale = model.shape.kind === "stl" && model.scale !== undefined && card.scale === undefined ? { ...card, scale: model.scale } : card;
  return { format: INGREDIENT_FORMAT, version: INGREDIENT_VERSION, card: withScale, shape: model.shape };
}

/**
 * Read a model file and run it through the ingredient gate with `card`: the
 * same schema, limits and physics drop test as every other ingredient.
 */
export async function validateModelFile(mj: Mujoco, name: string, bytes: Uint8Array, card: IngredientCard): Promise<Checked<ValidIngredient>> {
  const model = await readModelFile(name, bytes);
  if (!model.ok) return model;
  return validateIngredient(mj, JSON.stringify(packageFromModel(model.value, card)));
}
