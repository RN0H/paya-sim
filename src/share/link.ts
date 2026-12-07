/**
 * Share links: the whole sim (robot, environment, program) in the URL
 * fragment, `#s=<payload>`. No backend: the link *is* the sim.
 *
 * Payload = one format character + base64url bytes:
 *   "1": deflate-compressed JSON (`CompressionStream("deflate")`)
 *   "0": plain UTF-8 JSON, for browsers without `CompressionStream`
 *
 * Pure logic (no DOM): runs in Node for tests. Decoding accepts anything
 * (a link is untrusted input) and never throws; problems come back as
 * plain-language messages.
 */
import type { Language } from "../control/api";
import type { BlocksJson } from "../control/blocks";
import { ENVIRONMENTS } from "../envs";
import { HUMANOID_ENVS, validateHumanoidSpec, type HumanoidSpec } from "../robot/humanoidSpec";
import { quotedId, validateSpec, type RobotSpec } from "../robot/spec";
import { SCENES } from "../scenes";

/**
 * The link format made today. Version 1 links (M6) still open: they decode
 * unchanged (`v: 1`) and `migrateShare()` lifts them to the current version.
 * Version 2 adds optional policy, claimed-result and ingredient slots, and
 * (A7) a third kind of robot, `humanoid`, beside `robot` and `scene`. A
 * build from before A7 reads a humanoid link as broken: it has neither of
 * the two it knew.
 */
export const SHARE_VERSION = 2;
/** Every version this build can open. */
export type ShareVersion = 1 | 2;
/** The fragment key: `#s=…`. */
export const SHARE_PREFIX = "#s=";

/** A controller program as the code panel holds it. */
export interface SharedProgram {
  language: Language;
  code: string;
  /** The Blockly workspace (`BlocksEditor.save()`) when the program was made with blocks. */
  blocks?: BlocksJson;
}

/**
 * A file the recipe needs, fetched from a URL and checked against its hash
 * before use (policy weights, user-made ingredients).
 */
export interface FileRef {
  /** SHA-256 of the file's bytes, lowercase hex. */
  sha256: string;
  /** Where to fetch it: an `https:` URL (e.g. a Hugging Face file at a pinned revision). */
  url: string;
}

/** Policy weight formats the runner accepts. Pickle formats never are (loading one can run code). */
export const WEIGHT_FORMATS = ["safetensors", "onnx"] as const;
export type WeightFormat = (typeof WEIGHT_FORMATS)[number];

/** One slice of a policy's input vector: `size` numbers read from `source`. */
export interface ObservationPart {
  /** What to read, e.g. `"sensor:line_left"` or `"qvel:0-5"`. The policy runner (A4) defines the sources. */
  source: string;
  size: number;
}

/** How sim state becomes the policy's input and its output becomes actuator commands. */
export interface PolicyIO {
  /** The input vector, in order. */
  observation: ObservationPart[];
  /** Input normalisation: `(x - mean) / std`, one entry per input number. */
  normalization?: { mean: number[]; std: number[] };
  /** Output → command: `ctrl[actuators[i]] = out[i] * scale[i] + offset[i]`. */
  action: { actuators: string[]; scale: number[]; offset?: number[] };
  /** Policy steps per simulated second. */
  controlHz: number;
  /**
   * For brains that read a steering command (the `command` source): the
   * command at full stick, per axis, in the fixed order forward speed (m/s),
   * sideways speed (m/s), turning speed (rad/s, left positive). One entry
   * per number the brain reads (1 to 3). Leaving it out means 1 per axis.
   */
  command?: { max: number[] };
}

/** A trained policy (a robot's "brain file") a recipe runs. */
export interface PolicyRef {
  weights: FileRef & { format: WeightFormat };
  /** `hashBody()` of the body the policy was made for (a rover's `hashRobotSpec()`, a humanoid's `hashHumanoidSpec()`). */
  robot: string;
  io: PolicyIO;
  /** The weights' license, e.g. an SPDX id such as `"MIT"` or `"Apache-2.0"`. */
  license: string;
  /** True when the policy runs on the deterministic runner (A4), so its score can be checked exactly. */
  deterministic: boolean;
}

/** What a recipe's maker says happened when they ran it. Checked, never trusted. */
export interface ClaimedResult {
  score: number;
  /** Hash of the whole run (A4 defines how a trace is hashed). */
  traceHash: string;
  /** The random seeds the score was measured over. */
  seeds: number[];
  /**
   * Which physics build, policy runner and Paya Sim physics generation
   * produced it (`src/share/version.ts`). No `world` means the first one.
   */
  engine: { mujoco: string; runner: string; world?: string };
}

/** Ingredient package formats (`src/robot/ingredient.ts`). */
export const INGREDIENT_FORMATS = ["paya-ingredient"] as const;
export type IngredientFormat = (typeof INGREDIENT_FORMATS)[number];

/** A user-made part a recipe uses, published by its maker. */
export interface IngredientRef extends FileRef {
  format: IngredientFormat;
  license: string;
}

/** What one link describes. */
export interface ShareCore {
  v: ShareVersion;
  /** The builder's robot (with `env`), or… */
  robot?: RobotSpec;
  /** …a humanoid (A7, with `env`: the walkway). No program or home-made parts. Or… */
  humanoid?: HumanoidSpec;
  env?: string;
  /** …a bundled scene id (`src/scenes`). Exactly one of `robot` / `humanoid` / `scene`. */
  scene?: string;
  program?: SharedProgram;
  /** v2: a trained policy driving the robot. */
  policy?: PolicyRef;
  /** v2: the result the maker claims (a replay can be shown before it's checked). */
  result?: ClaimedResult;
  /** v2: user-made ingredients the robot uses. */
  ingredients?: IngredientRef[];
}

/** A link: the sim, plus the sim it was remixed from (one level only). */
export interface ShareState extends ShareCore {
  parent?: ShareCore;
}

export type DecodeResult = { ok: true; state: ShareState } | { ok: false; error: string };

/** Limits on the v2 slots, so a crafted link can't make us allocate or fetch much. */
export const MAX_URL_CHARS = 2048;
export const MAX_LICENSE_CHARS = 64;
export const MAX_OBSERVATION_PARTS = 64;
export const MAX_IO_NUMBERS = 1024;
/** A steering command has at most 3 axes: forward, sideways, turning. */
export const MAX_COMMAND_AXES = 3;
/** Largest full-stick command per axis (m/s or rad/s). */
export const MAX_COMMAND = 10;
export const MAX_SEEDS = 64;
export const MAX_INGREDIENTS = 32;
export const MAX_CONTROL_HZ = 1000;

/** Longest payload we try to read. Browsers and chat apps cut far shorter links anyway. */
export const MAX_PAYLOAD_CHARS = 200_000;
/** Most JSON a link may expand to (guards against decompression bombs). */
export const MAX_JSON_BYTES = 1_000_000;
/** Longest program a link may carry. */
export const MAX_CODE_CHARS = 200_000;
/** Limits on a link's Blockly workspace, so a crafted one can't hang Blockly. */
export const MAX_BLOCK_NODES = 20_000;
export const MAX_BLOCK_DEPTH = 1_000;
/** Largest number allowed in a block's `extraState` (e.g. an if block's else-if count). */
export const MAX_EXTRA_STATE = 200;

const enc = new TextEncoder();

/** Whether this browser can compress links. */
export function canCompress(): boolean {
  return typeof CompressionStream === "function" && typeof DecompressionStream === "function";
}

// ---- base64url -------------------------------------------------------------

export function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Null for anything that isn't base64url. */
export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  let bin: string;
  try {
    bin = atob(b64);
  } catch {
    return null;
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---- compression -------------------------------------------------------------

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array | null> {
  const writer = stream.writable.getWriter();
  // Errors surface through the reader; don't leave this promise unhandled.
  writer.write(bytes as Uint8Array<ArrayBuffer>).then(() => writer.close()).catch(() => {});
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

// ---- encode ------------------------------------------------------------------

/**
 * The fragment payload for `state` (without the `#s=`). Compressed when the
 * browser can; `compress: false` forces the plain format.
 */
export async function encodeShare(state: ShareState, opts: { compress?: boolean } = {}): Promise<string> {
  const json = enc.encode(JSON.stringify(state));
  if (opts.compress ?? canCompress()) {
    const packed = await pipe(json, new CompressionStream("deflate"), Infinity);
    return "1" + toBase64Url(packed!);
  }
  return "0" + toBase64Url(json);
}

/**
 * Why a page opening `state` would refuse it, in words for the person sharing
 * it, or null when it would open (#209). It checks exactly what a receiver
 * checks: the state goes through JSON and `parseState`.
 */
export function shareProblem(state: ShareState): string | null {
  let data: unknown;
  try {
    data = JSON.parse(JSON.stringify(state));
  } catch {
    return "This recipe can't go in a link: it holds something a link can't carry.";
  }
  const r = parseCore(data);
  if (r.ok) return null;
  return r.slot
    ? `This recipe can't go in a link yet: the page opening it couldn't read ${r.slot}.`
    : `This recipe can't go in a link yet. The page opening it would say: ${r.error}`;
}

/**
 * A link for `state`, or why a page opening it would refuse it (#209). This
 * is what anything that hands links to people uses (the app's Share, and
 * scripts or agents later), so no one is given a link that fails on the
 * other side.
 */
export async function makeShareLink(base: string, state: ShareState): Promise<{ ok: true; url: string } | { ok: false; reason: string }> {
  const problem = shareProblem(state);
  if (problem) return { ok: false, reason: problem };
  // The receiver's size limits too (review of #209).
  const payload = await encodeShare(state);
  if (payload.length > MAX_PAYLOAD_CHARS || enc.encode(JSON.stringify(state)).length > MAX_JSON_BYTES) {
    return { ok: false, reason: "This recipe is too big for a link. A shorter program makes a shorter link." };
  }
  return { ok: true, url: await shareUrl(base, state) };
}

/**
 * A full share URL: `base` (any URL; its fragment is replaced) + `#s=<payload>`.
 * Unchecked, like `encodeShare` (tests build hostile links with it): to hand
 * a link to a person, use `makeShareLink`.
 */
export async function shareUrl(base: string, state: ShareState): Promise<string> {
  const url = new URL(base);
  url.hash = "";
  return url.toString().replace(/#$/, "") + SHARE_PREFIX + (await encodeShare(state));
}

// ---- decode ------------------------------------------------------------------

/** The payload in a URL fragment (`#s=…`), or null when the fragment isn't a share link. */
export function payloadFromHash(hash: string): string | null {
  return hash.startsWith(SHARE_PREFIX) ? hash.slice(SHARE_PREFIX.length) : null;
}

/** The link was damaged on the way: it doesn't decode, decompress or parse. */
const BROKEN = "This link is broken or incomplete. If it was copied from a message, check the whole link was copied.";

/** Where in a link something this page can't read was found, in plain words (#209). */
type Slot = "what it holds" | "which robot it's for" | "its version" | "its program" | "its brain" | "the score it claims" | "its home-made parts";

/** A refusal; `slot` is set when the link came through whole but holds something we can't read. */
type Fail = { ok: false; error: string; slot?: Slot };

/**
 * The link decoded fine, so copying isn't the problem: it holds something
 * this page can't read (made by a newer version, or by a script or agent).
 * Names the part in our words only, never the link's (#70).
 */
const unreadable = (slot: Slot): Fail => ({
  ok: false,
  slot,
  error: `This link is broken: it came through whole, but this version of Paya Sim can't read ${slot}. If this page is out of date, reloading may help; otherwise ask whoever sent it for a new link.`,
});

/** Read a payload (the part after `#s=`). Never throws. */
export async function decodeShare(payload: string): Promise<DecodeResult> {
  let data: unknown;
  try {
    const d = await decode(payload);
    if (!d.ok) return d;
    data = d.data;
  } catch {
    return { ok: false, error: BROKEN };
  }
  try {
    return parseState(data);
  } catch {
    // It decoded fine, so copying isn't the problem (#209).
    return { ok: false, error: unreadable("what it holds").error };
  }
}

async function decode(payload: string): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  if (payload.length > MAX_PAYLOAD_CHARS) return { ok: false, error: "This link is too long to open." };
  const format = payload[0];
  const bytes = fromBase64Url(payload.slice(1));
  if (!bytes || (format !== "0" && format !== "1")) return { ok: false, error: BROKEN };
  let json: Uint8Array | null;
  if (format === "1") {
    if (!canCompress()) {
      return { ok: false, error: "This browser is too old to open compressed links. Try a recent Chrome, Edge, Firefox or Safari." };
    }
    json = await pipe(bytes, new DecompressionStream("deflate"), MAX_JSON_BYTES).catch(() => null);
  } else {
    json = bytes.length <= MAX_JSON_BYTES ? bytes : null;
  }
  if (!json) return { ok: false, error: BROKEN };
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    return { ok: false, error: BROKEN };
  }
  return { ok: true, data };
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const own = (o: Record<string, unknown>, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

/** Check decoded JSON is a share state. Exported for tests. */
export function parseState(data: unknown): DecodeResult {
  const core = parseCore(data);
  if (!core.ok) return { ok: false, error: core.error };
  const state: ShareState = core.core;
  const parent = isObject(data) ? own(data, "parent") : undefined;
  if (parent !== undefined) {
    // A broken parent never stops the link itself from opening.
    const p = parseCore(parent);
    if (p.ok) state.parent = p.core;
  }
  return { ok: true, state };
}

function parseCore(data: unknown): { ok: true; core: ShareCore } | Fail {
  if (!isObject(data)) return unreadable("what it holds");
  const v = own(data, "v");
  if (v !== 1 && v !== 2) {
    return typeof v === "number" && v > SHARE_VERSION
      ? { ok: false, error: "This link was made by a newer version of Paya Sim. Reload the page to get the latest version." }
      : unreadable("its version");
  }
  const core: ShareCore = { v };
  const robot = own(data, "robot");
  const scene = own(data, "scene");
  // v1 links never had a humanoid: anything there is ignored, like any unknown field.
  const humanoid = v >= 2 ? own(data, "humanoid") : undefined;
  if ([robot, scene, humanoid].filter((x) => x !== undefined).length !== 1) return unreadable("which robot it's for");
  if (humanoid !== undefined) {
    const checked = validateHumanoidSpec(humanoid);
    if (!checked.ok) return { ok: false, error: `The humanoid in this link can't be built: ${checked.errors.join(" ")}` };
    const env = own(data, "env");
    if (typeof env !== "string" || !HUMANOID_ENVS.includes(env)) {
      return { ok: false, error: "This link puts a humanoid somewhere it can't go yet: humanoids only go on the walkway for now." };
    }
    if (own(data, "program") !== undefined) return { ok: false, error: "This link gives a humanoid a program, and humanoids can't run programs yet." };
    if (own(data, "ingredients") !== undefined) return { ok: false, error: "This link fits home-made parts to a humanoid, and humanoids can't carry them yet." };
    core.humanoid = checked.spec;
    core.env = env;
  } else if (robot !== undefined) {
    const checked = validateSpec(robot);
    if (!checked.ok) return { ok: false, error: `The robot in this link can't be built: ${checked.errors.join(" ")}` };
    const env = own(data, "env");
    if (typeof env !== "string" || !ENVIRONMENTS.some((e) => e.id === env)) {
      // Named back only when it looks like one of our ids: a link's words never fill our sentences (critic #70).
      const said = quotedId(env);
      return { ok: false, error: `This link uses an environment${said ? ` (${said})` : ""} that doesn't exist.` };
    }
    core.robot = checked.spec;
    core.env = env;
  } else {
    if (typeof scene !== "string" || !SCENES.some((s) => s.id === scene)) {
      const said = quotedId(scene);
      return { ok: false, error: `This link uses a scene${said ? ` (${said})` : ""} that doesn't exist.` };
    }
    core.scene = scene;
  }
  const program = own(data, "program");
  if (program !== undefined) {
    if (!isObject(program)) return unreadable("its program");
    const language = own(program, "language");
    const code = own(program, "code");
    const blocks = own(program, "blocks");
    if ((language !== "javascript" && language !== "python") || typeof code !== "string") return unreadable("its program");
    if (code.length > MAX_CODE_CHARS) return { ok: false, error: "The program in this link is too long to open." };
    const p: SharedProgram = { language, code };
    if (blocks !== undefined) {
      if (!isObject(blocks) || language !== "javascript" || !blocksLookSane(blocks)) return unreadable("its program");
      p.blocks = blocks;
    }
    core.program = p;
  }
  // v1 links never had these slots: anything there is ignored, like any unknown field.
  if (v >= 2) {
    const policy = own(data, "policy");
    if (policy !== undefined) {
      const p = parsePolicy(policy);
      if (!p.ok) return p;
      core.policy = p.value;
    }
    const result = own(data, "result");
    if (result !== undefined) {
      const r = parseResult(result);
      if (!r) return unreadable("the score it claims");
      core.result = r;
    }
    const ingredients = own(data, "ingredients");
    if (ingredients !== undefined) {
      if (!Array.isArray(ingredients) || ingredients.length > MAX_INGREDIENTS) return unreadable("its home-made parts");
      const list: IngredientRef[] = [];
      for (const x of ingredients) {
        const ref = parseFileRef(x, "its home-made parts");
        if (!ref.ok) return ref;
        const format = isObject(x) ? own(x, "format") : undefined;
        const license = isObject(x) ? own(x, "license") : undefined;
        if (!INGREDIENT_FORMATS.includes(format as IngredientFormat) || !isLicense(license)) return unreadable("its home-made parts");
        list.push({ sha256: ref.value.sha256, url: ref.value.url, format: format as IngredientFormat, license });
      }
      core.ingredients = list;
    }
  }
  return { ok: true, core };
}

// ---- v2 slots --------------------------------------------------------------------

type Parsed<T> = { ok: true; value: T } | Fail;

const PICKLE = "This link points to a Python \"pickle\" file, a kind of file that can run hidden code when it's opened, so we won't open it.";
const isHex64 = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{64}$/.test(x);
const isLicense = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= MAX_LICENSE_CHARS && /^[\x20-\x7e]+$/.test(x);
const isFiniteNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isNumberArray = (x: unknown, n: number): x is number[] => Array.isArray(x) && x.length === n && x.every(isFiniteNumber);
/** Short printable text: ids, version strings, sensor sources. */
const isLabel = (x: unknown, max = 64): x is string => typeof x === "string" && x.length > 0 && x.length <= max && /^[\x21-\x7e]+$/.test(x);

/** True for file names that are pickle formats (`.pt`, `.pth`, `.pkl`, `.pickle`, `.bin` is ambiguous and left to the loader). */
export function looksLikePickle(url: string): boolean {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    /* not a URL: check the text as is */
  }
  return /\.(pt|pth|pkl|pickle|ckpt)$/i.test(path);
}

function parseFileRef(x: unknown, slot: Slot): Parsed<FileRef> {
  if (!isObject(x)) return unreadable(slot);
  const sha256 = own(x, "sha256");
  const url = own(x, "url");
  if (!isHex64(sha256) || typeof url !== "string" || url.length > MAX_URL_CHARS) return unreadable(slot);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return unreadable(slot);
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    return { ok: false, error: "This link points to a file that isn't on a secure (https) address, so we won't fetch it." };
  }
  if (looksLikePickle(url)) return { ok: false, error: PICKLE };
  return { ok: true, value: { sha256, url } };
}

function parsePolicy(x: unknown): Parsed<PolicyRef> {
  if (!isObject(x)) return unreadable("its brain");
  const weights = own(x, "weights");
  const ref = parseFileRef(weights, "its brain");
  if (!ref.ok) return ref;
  const format = own(weights as Record<string, unknown>, "format");
  if (typeof format === "string" && /^(pt|pth|pkl|pickle|ckpt|torch|pytorch)$/i.test(format)) return { ok: false, error: PICKLE };
  if (!WEIGHT_FORMATS.includes(format as WeightFormat)) return unreadable("its brain");
  const robot = own(x, "robot");
  const license = own(x, "license");
  const deterministic = own(x, "deterministic");
  if (!isHex64(robot) || !isLicense(license) || typeof deterministic !== "boolean") return unreadable("its brain");
  const io = parseIO(own(x, "io"));
  if (!io) return unreadable("its brain");
  return { ok: true, value: { weights: { sha256: ref.value.sha256, url: ref.value.url, format: format as WeightFormat }, robot, io, license, deterministic } };
}

/** A policy I/O contract (`io.json`), checked with the same rules as a link's; null if it isn't valid. */
export function parsePolicyIO(x: unknown): PolicyIO | null {
  return parseIO(x);
}

function parseIO(x: unknown): PolicyIO | null {
  if (!isObject(x)) return null;
  const observation = own(x, "observation");
  const action = own(x, "action");
  const controlHz = own(x, "controlHz");
  const normalization = own(x, "normalization");
  if (!Array.isArray(observation) || observation.length === 0 || observation.length > MAX_OBSERVATION_PARTS) return null;
  const obs: ObservationPart[] = [];
  let inputs = 0;
  for (const o of observation) {
    if (!isObject(o)) return null;
    const source = own(o, "source");
    const size = own(o, "size");
    if (!isLabel(source) || !Number.isInteger(size) || (size as number) < 1 || (size as number) > MAX_IO_NUMBERS) return null;
    inputs += size as number;
    obs.push({ source, size: size as number });
  }
  if (inputs > MAX_IO_NUMBERS) return null;
  if (!isFiniteNumber(controlHz) || controlHz <= 0 || controlHz > MAX_CONTROL_HZ) return null;
  if (!isObject(action)) return null;
  const actuators = own(action, "actuators");
  const scale = own(action, "scale");
  const offset = own(action, "offset");
  if (!Array.isArray(actuators) || actuators.length === 0 || actuators.length > MAX_IO_NUMBERS || !actuators.every((a) => isLabel(a))) return null;
  const n = actuators.length;
  if (!isNumberArray(scale, n) || (offset !== undefined && !isNumberArray(offset, n))) return null;
  const io: PolicyIO = { observation: obs, action: { actuators: actuators as string[], scale }, controlHz };
  if (offset !== undefined) io.action.offset = offset as number[];
  if (normalization !== undefined) {
    if (!isObject(normalization)) return null;
    const mean = own(normalization, "mean");
    const std = own(normalization, "std");
    if (!isNumberArray(mean, inputs) || !isNumberArray(std, inputs) || !std.every((s) => s > 0)) return null;
    io.normalization = { mean, std };
  }
  const command = own(x, "command");
  if (command !== undefined) {
    if (!isObject(command)) return null;
    const max = own(command, "max");
    if (!Array.isArray(max) || max.length < 1 || max.length > MAX_COMMAND_AXES || !isNumberArray(max, max.length) || !max.every((m) => m > 0 && m <= MAX_COMMAND)) return null;
    io.command = { max };
  }
  return io;
}

function parseResult(x: unknown): ClaimedResult | null {
  if (!isObject(x)) return null;
  const score = own(x, "score");
  const traceHash = own(x, "traceHash");
  const seeds = own(x, "seeds");
  const engine = own(x, "engine");
  if (!isFiniteNumber(score) || !isHex64(traceHash)) return null;
  if (!Array.isArray(seeds) || seeds.length === 0 || seeds.length > MAX_SEEDS) return null;
  if (!seeds.every((s) => Number.isInteger(s) && s >= 0 && s <= 0xffffffff)) return null;
  if (!isObject(engine)) return null;
  const mujoco = own(engine, "mujoco");
  const runner = own(engine, "runner");
  if (!isLabel(mujoco) || !isLabel(runner)) return null;
  const world = own(engine, "world");
  if (world !== undefined && !isLabel(world)) return null;
  return { score, traceHash, seeds: seeds as number[], engine: world === undefined ? { mujoco, runner } : { mujoco, runner, world } };
}

/**
 * A decoded link in the current format. v1 links carry nothing v2 changed,
 * so lifting one only changes the version number (also in its parent).
 */
export function migrateShare(state: ShareState): ShareState {
  const out: ShareState = { ...state, v: SHARE_VERSION };
  if (state.parent) out.parent = { ...state.parent, v: SHARE_VERSION };
  return out;
}

/**
 * Structural limits on a Blockly workspace from a link: not too many
 * values, not too deep, and small `extraState` numbers (Blockly builds that
 * many inputs). Blockly itself rejects unknown block types when loading.
 */
export function blocksLookSane(json: unknown): boolean {
  const stack: { x: unknown; depth: number; extra: boolean }[] = [{ x: json, depth: 0, extra: false }];
  let nodes = 0;
  while (stack.length) {
    const { x, depth, extra } = stack.pop()!;
    if (++nodes > MAX_BLOCK_NODES || depth > MAX_BLOCK_DEPTH) return false;
    if (typeof x === "number" && extra && !(Math.abs(x) <= MAX_EXTRA_STATE)) return false;
    if (typeof x === "string" && x.length > 10_000) return false;
    if (Array.isArray(x)) for (const v of x) stack.push({ x: v, depth: depth + 1, extra });
    else if (isObject(x)) for (const [k, v] of Object.entries(x)) stack.push({ x: v, depth: depth + 1, extra: extra || k === "extraState" });
  }
  return true;
}

// ---- helpers -------------------------------------------------------------------

/** `state` without its parent: what a remix stores as its parent. */
export function coreOf(state: ShareState): ShareCore {
  const { parent: _parent, ...core } = state;
  return core;
}

/** Deep equality for plain JSON values. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * The state to share for `core`, opened from link `opened` (or null). An
 * unchanged sim keeps the opened link's parent, so re-sharing it gives the
 * same link; a changed one is a remix of the opened link.
 */
export function remixOf(core: ShareCore, opened: ShareState | null): ShareState {
  if (!opened) return { ...core };
  const openedCore = coreOf(opened);
  // A claimed result belongs to the exact sim it was measured on: an
  // unchanged sim keeps the opened link's claim, a remix never inherits it.
  const { result: claimed, ...openedRest } = openedCore;
  const { result: own, ...rest } = core;
  if (sameJson(rest, openedRest)) {
    const result = claimed ?? own;
    const same: ShareState = result ? { ...rest, result } : { ...rest };
    return opened.parent ? { ...same, parent: opened.parent } : same;
  }
  return { ...core, parent: openedCore };
}

/**
 * A copy of a Blockly workspace without block ids. Ids are random strings
 * that don't compress; Blockly makes new ones when the blocks are loaded.
 * Only blocks (objects with a `type` and no `name`) lose their id:
 * variables and the fields that refer to them (`{ VAR: { id } }`, sometimes
 * with a name and type) keep theirs.
 */
export function stripBlockIds(json: BlocksJson): BlocksJson {
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk);
    if (!isObject(x)) return x;
    const isBlock = typeof x.type === "string" && !("name" in x);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) {
      if (isBlock && k === "id") continue;
      out[k] = k === "variables" ? v : walk(v);
    }
    return out;
  };
  return walk(json) as BlocksJson;
}
