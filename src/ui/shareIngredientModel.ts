/**
 * Sharing your own ingredient (A9, box 4): the rules, with no DOM.
 *
 * Paya Sim has no server, so an ingredient is shared by its maker: they
 * download the ingredient file, publish it themselves (on Hugging Face, or
 * any public https address), and paste the file's link back. We download it
 * once to check it's exactly the file in My ingredients (same SHA-256), then
 * recipes that use the part carry an `IngredientRef` (hash + link + license).
 * Whoever opens such a recipe downloads the file and checks the same hash
 * before the part goes anywhere near their robot.
 *
 * Pure: takes the `fetch` to use (the page passes the browser's, tests pass
 * a fake). Never throws; every refusal is a plain sentence.
 */
import { MAX_PACKAGE_BYTES } from "../robot/ingredient";
import { sha256Hex } from "../share/hash";
import { MAX_URL_CHARS, type IngredientRef } from "../share/link";

/** The small part of `fetch` this needs. */
export type FetchLike = (
  url: string,
  init: { signal?: AbortSignal; credentials: "omit"; redirect: "follow"; referrerPolicy: "no-referrer"; cache: "no-store" | "default" },
) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  body?: ReadableStream<Uint8Array> | null;
  arrayBuffer(): Promise<ArrayBuffer>;
}>;

/** Why a download failed: the link, the site's answer, the connection, the size, or a different file. */
export type FetchProblem = "link" | "status" | "network" | "timeout" | "size" | "changed";
export type Fetched = { ok: true; bytes: Uint8Array } | { ok: false; error: string; problem: FetchProblem };
export type UrlCheck = { ok: true; url: string } | { ok: false; message: string };

export const NEED_LINK = "Paste the link to your file first.";
export const NOT_HTTPS = "That isn't a public https:// link. Copy the file's address from Hugging Face (it starts with https://).";
export const NOT_HUGGING_FACE = "Parts can only be shared from Hugging Face for now (a link starting with https://huggingface.co/). That way, opening a recipe never contacts a site its sharer picked.";
export const TIMED_OUT = "The site took too long to answer. Try again in a moment.";
/** How long a part's download may take before we give up (a link must never stop the page loading). */
export const DOWNLOAD_TIMEOUT_MS = 20_000;
export const PRIVATE_LINK = "That link points at a computer on a private network, so others couldn't open it. Use the link from Hugging Face.";
export const LONG_LINK = `That link is too long (the limit is ${MAX_URL_CHARS} characters).`;
export const DOWNLOAD_FAILED = "We couldn't download the file from that link. Check that the file is public (not in a private repository) and that you're online, then try again.";
export const TOO_BIG = "The file at that link is too big to be an ingredient file.";
export const notFound = (status: number): string =>
  status === 401 || status === 403
    ? "That file isn't public (the site asked for a sign-in). Make the repository public, then try again."
    : `We couldn't download the file from that link (the site answered ${status}). Check the link and try again.`;
/** The maker's own check: the file they published isn't the one in My ingredients. */
export const notTheSameFile = (name: string): string =>
  `The file at that link isn't the same as “${name}” in My ingredients. Upload the file you downloaded here, without changing it, and paste its link again.`;

/** What a recipe's receiver is told when one of its parts can't be used. */
export const PART_CHANGED = "One of this recipe's parts has changed since it was shared, so the recipe wasn't opened. Ask whoever shared it for a new link.";
export const PART_MISSING = "This recipe's robot uses a part the link doesn't say where to find, so it can't be built. Ask whoever shared it for a new link.";
/** What a recipe's receiver is told when a part's download fails (the sharer-facing messages talk about pasting links). */
export function receiverMessage(failed: { error: string; problem: FetchProblem }): string {
  const lead = "This recipe uses a part its sharer made, and";
  switch (failed.problem) {
    case "changed":
      return PART_CHANGED;
    case "network":
      return `${lead} we couldn't download it. Check your connection and try again.`;
    case "timeout":
      return `${lead} the site holding it took too long to answer. Try again in a moment.`;
    case "status":
      return `${lead} the site holding it wouldn't send it (it may have been removed or made private). Ask whoever shared it for a new link.`;
    case "size":
      return `${lead} its file is too big to be a part, so the recipe wasn't opened.`;
    case "link":
      return `${lead} its link isn't a Hugging Face address, so we won't download it.`;
  }
}
/**
 * What a recipe's receiver is told when one of its parts fails the ingredient
 * gate. Always this sentence: the gate's own reasons can quote the file (an
 * unknown field's name, MJCF text, MuJoCo's error), and a link's file must
 * never put its maker's words into our message (critic #70). The detailed
 * reasons are for the maker, in the card editor and `npm run ingredient -- check`.
 */
export const PART_UNUSABLE = "This recipe uses a part its sharer made, and its file isn't a valid ingredient, so the recipe wasn't opened. Ask whoever shared it for a new link.";

/**
 * True for addresses that name this device or a private network. A shared
 * link must not make a phone poke at the network it's on. (Names that only
 * resolve to such addresses can't be spotted here; the hash check still applies.)
 */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (h === "localhost" || /\.(localhost|local|internal|lan|home\.arpa)$/.test(h)) return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (h.includes(":")) return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || /^ff/.test(h) || /^::(ffff:)?[0-9a-f.]+(:[0-9a-f]+)?$/.test(h);
  return false;
}

/**
 * Hosts a part may be downloaded from: Hugging Face only. Opening a recipe
 * must not tell a server the sharer picked who opened it, or poke at the
 * opener's own network. (Hugging Face's own redirects to its file CDN are fine.)
 */
export function isHuggingFace(hostname: string): boolean {
  return /^(?:[a-z0-9-]+\.)*(?:huggingface\.co|hf\.co)$/i.test(hostname.replace(/\.$/, ""));
}

/** Why a recipe's part can't be downloaded from this address, or null. */
export function linkProblem(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return NOT_HTTPS;
  }
  if (u.protocol !== "https:" || u.username || u.password) return NOT_HTTPS;
  if (isPrivateHost(u.hostname)) return PRIVATE_LINK;
  if (!isHuggingFace(u.hostname)) return NOT_HUGGING_FACE;
  if (url.length > MAX_URL_CHARS) return LONG_LINK;
  return null;
}

/**
 * Turn what the maker pasted into the link a recipe stores. Hugging Face's
 * page for a file (`…/blob/<revision>/<file>`) becomes its download link
 * (`…/resolve/<revision>/<file>`), the form people most often copy.
 */
export function publishedUrl(input: string): UrlCheck {
  const text = input.trim();
  if (!text) return { ok: false, message: NEED_LINK };
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return { ok: false, message: NOT_HTTPS };
  }
  u.hash = "";
  if (/^(www\.)?(huggingface\.co|hf\.co)$/i.test(u.hostname)) {
    // /<user>/<repo>/blob/… or /datasets|spaces/<user>/<repo>/blob/…
    u.pathname = u.pathname.replace(/^((?:\/(?:datasets|spaces))?\/[^/]+\/[^/]+)\/blob\//, "$1/resolve/");
  }
  const url = u.href;
  const problem = linkProblem(url);
  return problem ? { ok: false, message: problem } : { ok: true, url };
}

/** The reference a recipe carries for a shared ingredient. `id` is the package file's SHA-256. */
export function ingredientRef(item: { id: string; license: string }, url: string): IngredientRef {
  return { sha256: item.id, url, format: "paya-ingredient", license: item.license };
}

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

/**
 * Download an ingredient file. The bytes come back only when their SHA-256
 * is exactly `sha256`; `changed` is the message for a file that differs.
 */
export async function fetchIngredient(url: string, sha256: string, fetcher: FetchLike, changed: string, signal?: AbortSignal): Promise<Fetched> {
  const problem = linkProblem(url);
  if (problem) return { ok: false, error: problem, problem: "link" };
  let bytes: Uint8Array | null;
  try {
    // No cookies, no referrer: a shared link must not act as, or point back at, whoever opened it.
    const res = await fetcher(url, { signal, credentials: "omit", redirect: "follow", referrerPolicy: "no-referrer", cache: "no-store" });
    if (!res.ok) return { ok: false, error: notFound(res.status), problem: "status" };
    bytes = await readCapped(res, MAX_PACKAGE_BYTES);
  } catch {
    if (signal?.aborted) return { ok: false, error: TIMED_OUT, problem: "timeout" };
    return { ok: false, error: DOWNLOAD_FAILED, problem: "network" };
  }
  if (bytes === null) return { ok: false, error: TOO_BIG, problem: "size" };
  // The fingerprint is checked before anything reads the file.
  if (sha256Hex(bytes) !== sha256) return { ok: false, error: changed, problem: "changed" };
  return { ok: true, bytes };
}

/**
 * The ingredient references a recipe needs for the parts on its robot, or
 * the ids of the parts that aren't shared yet (in mount order, no repeats).
 */
export function recipeIngredients(
  mounts: readonly { id: string }[],
  refFor: (id: string) => IngredientRef | undefined,
): { ok: true; refs: IngredientRef[] } | { ok: false; privateIds: string[] } {
  const refs: IngredientRef[] = [];
  const privateIds: string[] = [];
  const seen = new Set<string>();
  for (const { id } of mounts) {
    if (seen.has(id)) continue;
    seen.add(id);
    const ref = refFor(id);
    if (ref) refs.push(ref);
    else privateIds.push(id);
  }
  return privateIds.length ? { ok: false, privateIds } : { ok: true, refs };
}

/**
 * Which reference each part on a recipe's robot comes from. Every mounted id
 * must have a matching reference whose hash is that id; anything else means
 * the link can't be built (null).
 */
export function refsForMounts(mounts: readonly { id: string }[], refs: readonly IngredientRef[] | undefined): IngredientRef[] | null {
  const out: IngredientRef[] = [];
  for (const id of new Set(mounts.map((m) => m.id))) {
    const ref = refs?.find((r) => r.sha256 === id);
    if (!ref) return null;
    out.push(ref);
  }
  return out;
}

/**
 * The exact bytes of a stored ingredient, whose SHA-256 is its id. Stored
 * text has lost a leading byte-order mark (some editors, like Windows
 * Notepad, add one), so put it back when that's what the id says.
 */
export function storedBytes(item: { id: string; text: string }): Uint8Array {
  const plain = new TextEncoder().encode(item.text);
  if (sha256Hex(plain) === item.id) return plain;
  const bom = new Uint8Array(plain.length + 3);
  bom.set([0xef, 0xbb, 0xbf]);
  bom.set(plain, 3);
  return sha256Hex(bom) === item.id ? bom : plain;
}

/** A file name for the ingredient's download: its name, made safe for every file system. */
export function downloadName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[^\w\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase()
    .slice(0, 40);
  return `${base || "ingredient"}.paya.json`;
}
