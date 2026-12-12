/**
 * A6 box 1: giving the robot you built a brain (a trained policy) of your
 * own, by its address (a Hugging Face file at a fixed version, or any https
 * address) or from a file on this device to try it.
 *
 * A brain is two files side by side: the weights (`.safetensors` or
 * `.onnx`) and its `io.json` (the I/O contract: what it reads, which motors
 * it drives; the `PolicyIO` shape, checked by the same rules as a link's).
 * The license comes from the safetensors metadata (`paya.license`) or a
 * `"license"` entry in `io.json`. A safetensors file that names the body it
 * was made for (`paya.robot`) only goes on that body.
 *
 * Everything a link then claims is pinned: the weights' SHA-256 is taken
 * here, so whoever opens the link gets exactly these bytes or nothing.
 *
 * Pure: no DOM, no Three.js, no network (the page passes what it downloaded).
 */
import { TIMESTEP } from "../robot/compile";
import type { RobotSpec } from "../robot/spec";
import { hashRobotSpec, sha256Hex } from "../share/hash";
import { MAX_LICENSE_CHARS, MAX_URL_CHARS, parsePolicyIO, type PolicyIO, type PolicyRef, type WeightFormat } from "../share/link";
import { brainWorkProblem } from "./cost";
import { ADDRESS_REDIRECTS, brainRedirect, downloadCapped, HUGGING_FACE_HOSTS, REDIRECT_REFUSED, weightsUrlProblem, type FetchLike } from "./fetch";
import { POLICY_LIMITS, TOO_BIG } from "./limits";
import { isPickleName, PICKLE_REFUSED } from "./load";
import { inputSize, outputSize, type Mlp } from "./mlp";

/** Largest `io.json` we read. */
export const MAX_IO_BYTES = 64 * 1024;

const COMMIT = /^[0-9a-f]{40}$/i;

export const NOT_AN_ADDRESS = "That isn't a web address. Paste the address of the brain file, starting with https://.";
export const NOT_A_BRAIN_FILE = "Paste the address of the brain file itself: one ending in .safetensors or .onnx.";
export const HF_NOT_A_FILE =
  "That Hugging Face address isn't a file. Open the brain file on Hugging Face (it ends in .safetensors or .onnx) and copy its address.";
export const HF_UNPINNED =
  "This address always points at the newest version of the brain, which can change after you share it. Use the address of one fixed version: on Hugging Face, open the file's history, pick a version, and copy the link to the file.";
export const ADDRESS_HAS_QUERY =
  "This address has extra settings after a \"?\" (often a private access code that stops working), so it can't go in a link. Use a public address of the file, without a \"?\".";
export const ADDRESS_TOO_LONG = "That address is too long to go in a link.";
export const NO_IO_FILE =
  "We found the brain file but not its io.json next to it. A brain needs both: io.json says what the brain reads and which motors it drives.";
export const IO_TOO_BIG = "This brain's io.json is too big to be one (the most is 64 KB). io.json only says what the brain reads and which motors it drives.";
export const BAD_IO_FILE = "This brain's io.json isn't one we can read. It must say what the brain reads (observation), which motors it drives (action) and how often (controlHz).";
export const IO_DOESNT_MATCH = "This brain's io.json doesn't match its file: they disagree on how many numbers go in or come out.";
export const OTHER_BODY_ATTACH = "This brain was made for a different robot body, so it won't drive this one.";
export const NEEDS_TWO_FILES = "Pick the brain file (.safetensors or .onnx) and its io.json together.";

export const SHARE_NEEDS_URL =
  "This brain is from a file on this device, so it stays here: links you share won't include it. To share it, put the brain file and its io.json online (for example on Hugging Face) and give its address instead.";
export const SHARE_NEEDS_LICENSE =
  "This brain doesn't say what license it's under, so links you share won't include it. Its maker can add a \"license\" entry to its io.json.";

export type Got<T> = { ok: true; value: T } | { ok: false; error: string };

/** Where a brain lives: its weights, and the io.json beside them. */
export interface BrainAddress {
  weightsUrl: string;
  ioUrl: string;
  format: WeightFormat;
  /** A Hugging Face file at a fixed version (a 40-character commit). */
  huggingFace: boolean;
}

/** The format a brain file's name says it is, or null (pickles are caught before this). */
export function formatFromName(name: string): WeightFormat | null {
  const path = name.split(/[?#]/)[0]!.toLowerCase();
  if (path.endsWith(".safetensors")) return "safetensors";
  if (path.endsWith(".onnx")) return "onnx";
  return null;
}

/**
 * Read a brain address someone pasted. A Hugging Face file must be at a
 * fixed version (a commit), so the link keeps working as shared; its
 * `/blob/` page address becomes the `/resolve/` file address.
 */
export function brainAddress(input: string): Got<BrainAddress> {
  const text = input.trim();
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return { ok: false, error: NOT_AN_ADDRESS };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, error: NOT_AN_ADDRESS };
  const problem = weightsUrlProblem(u.href);
  if (problem) return { ok: false, error: problem };
  u.hash = "";
  let huggingFace = false;
  // "huggingface.co." (trailing dot) is the same host: it must not skip the fixed-version rule.
  if (HUGGING_FACE_HOSTS.has(u.hostname.toLowerCase().replace(/\.+$/, ""))) {
    const parts = u.pathname.split("/").filter(Boolean);
    // /<owner>/<repo>/(blob|resolve)/<revision>/<file path…>
    if (parts.length < 5 || (parts[2] !== "blob" && parts[2] !== "resolve")) return { ok: false, error: HF_NOT_A_FILE };
    const revision = decodeURIComponent(parts[3]!);
    if (!formatFromName(parts[parts.length - 1]!)) return { ok: false, error: NOT_A_BRAIN_FILE };
    if (!COMMIT.test(revision)) return { ok: false, error: HF_UNPINNED };
    const file = parts.slice(4).join("/");
    u = new URL(`https://huggingface.co/${parts[0]}/${parts[1]}/resolve/${revision.toLowerCase()}/${file}`);
    huggingFace = true;
  }
  const format = formatFromName(u.pathname);
  if (!format) return { ok: false, error: NOT_A_BRAIN_FILE };
  // A query would go into every shared link (signed addresses carry access codes)
  // and wouldn't reach io.json. Hugging Face's own (e.g. ?download=true) was dropped above.
  if (u.search) return { ok: false, error: ADDRESS_HAS_QUERY };
  if (u.href.length > MAX_URL_CHARS) return { ok: false, error: ADDRESS_TOO_LONG };
  const ioUrl = new URL("io.json", u).href;
  return { ok: true, value: { weightsUrl: u.href, ioUrl, format, huggingFace } };
}

/**
 * The reason to show when the io.json beside a brain couldn't be downloaded:
 * too big gets its own reason; a cancel keeps the cancel message; anything
 * else means we couldn't find it.
 */
export function ioDownloadError(downloadError: string, aborted: boolean): string {
  if (aborted) return downloadError;
  return downloadError === TOO_BIG ? IO_TOO_BIG : NO_IO_FILE;
}

/**
 * "Give it a brain": download the weights and the io.json beside them, each
 * size-capped. The weights follow the same redirect rule a receiver's
 * download does (`brainRedirect`, #205), so an address that would only work
 * for the sharer is refused here, in words that say why. io.json never goes
 * in a link, so it may follow redirects. Never rejects.
 */
export async function downloadBrainAddress(
  addr: BrainAddress,
  fetcher: FetchLike,
  signal?: AbortSignal,
): Promise<{ ok: true; weights: Uint8Array; io: Uint8Array } | { ok: false; error: string }> {
  const [weights, io] = await Promise.all([
    downloadCapped(addr.weightsUrl, fetcher, POLICY_LIMITS.maxFileBytes, signal, brainRedirect(addr.weightsUrl)),
    downloadCapped(addr.ioUrl, fetcher, MAX_IO_BYTES, signal),
  ]);
  if (!weights.ok) return { ok: false, error: weights.error === REDIRECT_REFUSED ? ADDRESS_REDIRECTS : weights.error };
  if (!io.ok) return { ok: false, error: ioDownloadError(io.error, signal?.aborted ?? false) };
  return { ok: true, weights: weights.bytes, io: io.bytes };
}

/** What a brain's `io.json` says: the contract, and the license if it names one. */
export interface IoFile {
  io: PolicyIO;
  license?: string;
}

const isLicense = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= MAX_LICENSE_CHARS && /^[\x20-\x7e]+$/.test(x);

/** Read an `io.json` (bytes as downloaded or picked). */
export function readIoFile(bytes: Uint8Array): Got<IoFile> {
  if (bytes.length > MAX_IO_BYTES) return { ok: false, error: BAD_IO_FILE };
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, error: BAD_IO_FILE };
  }
  const io = parsePolicyIO(json);
  if (!io) return { ok: false, error: BAD_IO_FILE };
  const license = json && typeof json === "object" && Object.prototype.hasOwnProperty.call(json, "license") ? (json as { license: unknown }).license : undefined;
  return { ok: true, value: isLicense(license) ? { io, license } : { io } };
}

/** What a safetensors file says about itself in its metadata (`paya.license`, `paya.robot`, `paya.name`). Empty for ONNX or anything unreadable. */
export function readBrainCard(bytes: Uint8Array, format: WeightFormat): { license?: string; robot?: string; name?: string } {
  if (format !== "safetensors" || bytes.length < 9) return {};
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const len = view.getUint32(0, true);
    if (view.getUint32(4, true) !== 0 || len > POLICY_LIMITS.maxHeaderBytes || 8 + len > bytes.length) return {};
    const header: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(8, 8 + len)));
    const meta = header && typeof header === "object" && Object.prototype.hasOwnProperty.call(header, "__metadata__") ? (header as { __metadata__: unknown }).__metadata__ : null;
    if (!meta || typeof meta !== "object") return {};
    const m = meta as Record<string, unknown>;
    const pick = (key: string) => (Object.prototype.hasOwnProperty.call(m, key) ? m[key] : undefined);
    const out: { license?: string; robot?: string; name?: string } = {};
    const license = pick("paya.license");
    const robot = pick("paya.robot");
    const name = pick("paya.name");
    if (isLicense(license)) out.license = license;
    if (typeof robot === "string" && /^[0-9a-f]{64}$/.test(robot)) out.robot = robot;
    if (typeof name === "string" && name.length > 0 && name.length <= 80 && !/[\x00-\x1f\x7f]/.test(name)) out.name = name;
    return out;
  } catch {
    return {};
  }
}

/** A brain given to the robot being built. */
export interface AttachedBrain {
  /** The policy reference (its `url` is empty for a file from this device). */
  policy: PolicyRef;
  /** A short name to show (the file's own name, or its file name). */
  name: string;
  /** True when it came from a file on this device. */
  fromFile: boolean;
  /** Why links won't include it, or null when they will. */
  shareNote: string | null;
}

export interface AttachInput {
  bytes: Uint8Array;
  format: WeightFormat;
  /** The weights as parsed (by the worker). */
  mlp: Mlp;
  ioFile: IoFile;
  /** The weights' https address, or null for a file from this device. */
  url: string | null;
  /** The file name, used when the file doesn't name itself. */
  fileName: string;
  /** The robot it goes on. */
  spec: RobotSpec;
}

/**
 * Put a brain on the robot being built: checks it fits the robot's body and
 * its own io.json, and pins its weights' SHA-256. Whether it can drive this
 * robot's sensors and motors is checked against the built model separately
 * (`bindPolicy`, which needs the sim).
 */
export function attachBrain(input: AttachInput): Got<AttachedBrain> {
  const { bytes, format, mlp, ioFile, url, spec } = input;
  const card = readBrainCard(bytes, format);
  const body = hashRobotSpec(spec);
  if (card.robot && card.robot !== body) return { ok: false, error: OTHER_BODY_ATTACH };
  const inputs = ioFile.io.observation.reduce((n, o) => n + o.size, 0);
  if (inputs !== inputSize(mlp) || ioFile.io.action.actuators.length !== outputSize(mlp)) return { ok: false, error: IO_DOESNT_MATCH };
  // #158: refused here, so a brain no phone could run never goes into a link.
  const tooMuch = brainWorkProblem(mlp, ioFile.io.controlHz, TIMESTEP);
  if (tooMuch) return { ok: false, error: tooMuch };
  const license = card.license ?? ioFile.license;
  const policy: PolicyRef = {
    weights: { sha256: sha256Hex(bytes), url: url ?? "", format },
    robot: body,
    io: ioFile.io,
    license: license ?? "",
    // Every brain we can read runs on the fixed-order runner (A4).
    deterministic: true,
  };
  const shareNote = url === null ? SHARE_NEEDS_URL : license === undefined ? SHARE_NEEDS_LICENSE : null;
  return { ok: true, value: { policy, name: card.name ?? input.fileName, fromFile: url === null, shareNote } };
}

/** The policy a share link should carry for this brain, or null when links can't include it. */
export function brainForLink(brain: AttachedBrain | null): PolicyRef | null {
  return brain && brain.shareNote === null ? brain.policy : null;
}

/** Split picked files into the brain file and its io.json. */
export function pickBrainFiles<F extends { name: string }>(files: readonly F[]): Got<{ weights: F; io: F; format: WeightFormat }> {
  if (files.some((f) => isPickleName(f.name))) return { ok: false, error: PICKLE_REFUSED };
  const weights = files.filter((f) => formatFromName(f.name) !== null);
  const io = files.filter((f) => /\.json$/i.test(f.name));
  if (weights.length !== 1 || io.length !== 1 || files.length !== 2) return { ok: false, error: NEEDS_TWO_FILES };
  return { ok: true, value: { weights: weights[0]!, io: io[0]!, format: formatFromName(weights[0]!.name)! } };
}
