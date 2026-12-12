/**
 * Downloading a recipe's brain (policy weights) file: only from a public
 * https address, never more than the size limit, and its SHA-256 checked
 * against the recipe's before a single byte is parsed. A mismatch refuses
 * to run. Never throws; every refusal is a plain sentence.
 *
 * Pure: takes the `fetch` to use (the page passes the browser's, tests pass
 * a fake), no DOM, no Three.js.
 */
import { sha256Hex } from "../share/hash";
import { looksLikePickle, type PolicyRef } from "../share/link";
import { POLICY_LIMITS, TOO_BIG } from "./limits";
import { isPickleName, PICKLE_REFUSED } from "./load";

export type FetchLike = (url: string, init: { signal?: AbortSignal; credentials: "omit"; redirect: "follow" | "error" | "manual"; referrerPolicy: "no-referrer"; cache: "no-store" | "default" }) => Promise<{
  ok: boolean;
  status: number;
  /** "opaqueredirect" when a browser was asked not to follow (`redirect: "manual"`) and the server redirected. */
  type?: string;
  headers: { get(name: string): string | null };
  body?: ReadableStream<Uint8Array> | null;
  arrayBuffer(): Promise<ArrayBuffer>;
}>;

export type FetchResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

export const NOT_HTTPS = "This robot's brain file isn't on a secure (https) address, so we won't download it.";
export const PRIVATE_ADDRESS = "This robot's brain file points at a computer on a private network, so we won't download it from a shared link.";
export const HASH_MISMATCH = "This robot's brain file has changed since it was shared, so we won't run it.";
export const DOWNLOAD_FAILED = "We couldn't download this robot's brain file. Check your connection and try again.";
export const DOWNLOAD_CANCELLED = "Stopped downloading the robot's brain file.";
/**
 * #205: a receiver's download from a website that isn't Hugging Face answered
 * with a redirect. The person agreed to that website only, so we don't follow
 * (#60), and it isn't their connection's fault.
 */
export const REDIRECT_REFUSED =
  "The website with this robot's brain file tried to send us to a different address, so we didn't follow it. Ask whoever shared the recipe for a new link.";
/** #205: the same redirect, met when the sharer adds the address ("Give it a brain"): links couldn't include it. */
export const ADDRESS_REDIRECTS =
  "This address passes the brain file on from another address, so links can't include it. Use the address it ends up at, or put the brain on Hugging Face.";
export const notFound = (status: number) => `We couldn't download this robot's brain file (the server answered ${status}).`;

/**
 * True for addresses that name this device or a private network
 * (localhost, 127.x, 10.x, 172.16–31.x, 192.168.x, 169.254.x, IPv6 loopback,
 * unique-local and link-local). A shared link must not make a phone poke at
 * the network it's on. Names that only *resolve* to such addresses can't be
 * spotted from here; https plus the hash check still apply to them.
 */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (h === "localhost" || /\.(localhost|local|internal|lan|home\.arpa)$/.test(h)) return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19));
  }
  // IPv6: loopback, unique-local, link-local, multicast, and IPv4 written as IPv6 (mapped, compatible, NAT64).
  if (h.includes(":")) return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || /^ff/.test(h) || /^::(ffff:)?[0-9a-f.]+(:[0-9a-f]+)?$/.test(h) || h.startsWith("64:ff9b:");
  return false;
}

/** Why this address can't be downloaded from, or null if it can. */
export function weightsUrlProblem(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return NOT_HTTPS;
  }
  if (u.protocol !== "https:" || u.username || u.password) return NOT_HTTPS;
  if (looksLikePickle(url) || isPickleName(u.pathname)) return PICKLE_REFUSED;
  if (isPrivateHost(u.hostname)) return PRIVATE_ADDRESS;
  return null;
}

/** Hugging Face's own names. Its file CDN is reached only by its redirect, never named by a link. */
export const HUGGING_FACE_HOSTS: ReadonlySet<string> = new Set(["huggingface.co", "www.huggingface.co", "hf.co"]);

/**
 * #60: the website a shared brain file would be downloaded from, as the
 * person should see it before anything is sent there: lower case, no
 * trailing dot, and international names in their `xn--` form (so a
 * look-alike letter can't pass for a well-known site). Null when the
 * address won't be downloaded at all (`weightsUrlProblem`), so nothing
 * needs asking.
 */
export function brainHost(url: string): string | null {
  if (weightsUrlProblem(url)) return null;
  return new URL(url).hostname.toLowerCase().replace(/\.+$/, "");
}

/** True when a shared brain file is on Hugging Face, the site alpha's recipes use: no extra question. */
export function isKnownBrainHost(host: string): boolean {
  return HUGGING_FACE_HOSTS.has(host);
}

/**
 * #60, #205: whether a brain file's download may follow a redirect. Only
 * Hugging Face (to its own file servers) may; any other website must serve
 * the file itself. The receiver's download and "Give it a brain" both use
 * this, so a sharer is never told an address works that receivers refuse.
 */
export function brainRedirect(url: string): "follow" | "error" {
  const host = brainHost(url);
  return host !== null && isKnownBrainHost(host) ? "follow" : "error";
}

/** The question asked before the first download from a website a link chose (one the site doesn't know). */
export const askBrainHost = (host: string): string =>
  `This robot's brain file is on a website the recipe's sharer chose: ${host}\n\n` +
  `Downloading it lets ${host} see that you opened this recipe, when, and your internet address. Download it?`;

/** What the person sees while a shared brain file downloads: always where from. */
export const gettingBrainFrom = (host: string | null): string =>
  host ? `Getting the robot's brain file from ${host} and checking its fingerprint…` : "Getting the robot's brain file and checking its fingerprint…";

/** Said when the person chose not to download from that website. Nothing was sent. */
export const notDownloaded = (host: string): string => `Didn't download the brain file, so nothing was sent to ${host}.`;

/** Read a response body, giving up as soon as it passes `max` bytes. */
async function readCapped(res: Awaited<ReturnType<FetchLike>>, max: number): Promise<Uint8Array | null> {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!res.body || typeof res.body.getReader !== "function") {
    const all = new Uint8Array(await res.arrayBuffer());
    return all.length > max ? null : all;
  }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export type DownloadResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

/**
 * Download a file the same careful way as a brain file (no cookies, no
 * referrer, at most `max` bytes). The caller checks the address first.
 */
export async function downloadCapped(url: string, fetcher: FetchLike, max: number, signal?: AbortSignal, redirect: "follow" | "error" = "follow"): Promise<DownloadResult> {
  let bytes: Uint8Array | null;
  try {
    // No cookies or credentials: a shared link must not act as the person who opened it.
    // No referrer: the weights host doesn't learn which page (or LAN address) asked.
    // `redirect` is "follow" only for Hugging Face (it sends files from its
    // CDN; `brainRedirect`) and for io.json at "Give it a brain". A followed
    // redirect to a private address can't be spotted here, but its answer is
    // unreadable without CORS and would fail the fingerprint check anyway.
    const res = await fetcher(url, { signal, credentials: "omit", redirect, referrerPolicy: "no-referrer", cache: "default" });
    if (!res.ok) return { ok: false, error: notFound(res.status) };
    bytes = await readCapped(res, max);
  } catch {
    if (signal?.aborted) return { ok: false, error: DOWNLOAD_CANCELLED };
    // #205: a refused redirect looks like a network error to the page. Ask the
    // same address once more without following, to tell the two apart.
    if (redirect === "error" && (await answersWithRedirect(url, fetcher, signal))) return { ok: false, error: REDIRECT_REFUSED };
    return { ok: false, error: signal?.aborted ? DOWNLOAD_CANCELLED : DOWNLOAD_FAILED };
  }
  if (bytes === null) return { ok: false, error: TOO_BIG };
  return { ok: true, bytes };
}

/**
 * #205: true when `url` answers with a redirect. Asks the same address with
 * `redirect: "manual"`, so nothing is sent to wherever it points. Browsers
 * answer an "opaqueredirect" with no body; other fetches give the 3xx itself.
 * Known limit: browsers check CORS on the 3xx first, so a redirect without
 * `Access-Control-Allow-Origin` still reads as a network failure (for the
 * sharer and the receiver alike, as before). Never throws.
 */
async function answersWithRedirect(url: string, fetcher: FetchLike, signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await fetcher(url, { signal, credentials: "omit", redirect: "manual", referrerPolicy: "no-referrer", cache: "default" });
    await res.body?.cancel?.().catch(() => undefined);
    return res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400);
  } catch {
    return false;
  }
}

/**
 * Download a recipe's brain file and check its fingerprint. The bytes come
 * back only when their SHA-256 is exactly the recipe's.
 */
export async function fetchPolicyWeights(policy: PolicyRef, fetcher: FetchLike, signal?: AbortSignal): Promise<FetchResult> {
  const { url, sha256 } = policy.weights;
  const problem = weightsUrlProblem(url);
  if (problem) return { ok: false, error: problem };
  // #60: the person agreed to the website the link named, not to wherever it
  // sends them on, so only Hugging Face (to its own file servers) may redirect.
  const got = await downloadCapped(url, fetcher, POLICY_LIMITS.maxFileBytes, signal, brainRedirect(url));
  if (!got.ok) return got;
  // The fingerprint is checked before anything reads the file.
  if (sha256Hex(got.bytes) !== sha256) return { ok: false, error: HASH_MISMATCH };
  return { ok: true, bytes: got.bytes };
}
