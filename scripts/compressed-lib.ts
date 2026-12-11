/**
 * Serve the built site compressed (#27).
 *
 * The site is hosted with `npm run build && npm run preview -- --host`.
 * `vite preview` gzips text on the fly, but not `application/wasm`, so the
 * 10.9 MB MuJoCo engine (and Pyodide's 9.6 MB runtime) went out raw: about a
 * minute on a slow phone connection before the first screen works.
 *
 * - `precompressDir()` runs after `vite build`: it writes `<file>.br` and
 *   `<file>.gz` next to every compressible file in `dist/`.
 * - `compressedMiddleware()` runs in `vite preview` (before its own file
 *   server): when the browser accepts brotli or gzip and a precompressed copy
 *   exists, it sends that copy with `Content-Encoding`. Anything else
 *   (no copy, a Range request, an odd path) falls through unchanged.
 *
 * Static files only, nothing computed per request. The bytes the browser
 * decodes are exactly the built file's bytes, so nothing a share link claims
 * can change.
 */
import { open, readdir, readFile, stat, writeFile, type FileHandle } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

/** File types worth compressing, with the Content-Type we send for them. */
export const COMPRESSIBLE_TYPES: Readonly<Record<string, string>> = {
  ".wasm": "application/wasm",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

/** Smaller files aren't worth a second request's worth of headers. */
export const MIN_COMPRESS_BYTES = 1024;

/**
 * Brotli quality. 11 saves another ~10% on the engine but takes ~30 s per
 * WASM file, every build; 9 takes ~1.5 s.
 */
export const BROTLI_QUALITY = 9;

export type Encoding = "br" | "gzip";

/** Suffix of the precompressed copy for each encoding. */
export const SUFFIX: Readonly<Record<Encoding, string>> = { br: ".br", gzip: ".gz" };

/** Whether a built file gets precompressed copies. Index pages are left alone (they're tiny and go through Vite's HTML fallback). */
export function shouldPrecompress(name: string, size: number): boolean {
  const ext = extname(name).toLowerCase();
  return ext in COMPRESSIBLE_TYPES && size >= MIN_COMPRESS_BYTES;
}

/**
 * RFC 9110's `qvalue`: 0 to 1 with at most three decimals. No two parts can
 * match the same characters, so a check costs time linear in its length,
 * and anything longer than "0.000" is refused before the regex runs (#234:
 * the old `[0-9]*\.?[0-9]+` backtracked quadratically on a long run of
 * digits, so one 16 KB header held the server's only thread for 0.3 s).
 */
const QVALUE = /^(?:0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)$/;
const QVALUE_MAX_LENGTH = 5;

/** The weight a `q=` parameter gives, or 0 when it isn't a valid qvalue. */
export function parseQValue(raw: string): number {
  // Strip RFC 9110's optional whitespace (space and tab only) with plain index
  // walks: a regex like `[ \t]+$` would retry from every start, quadratic again.
  let start = 0;
  let end = raw.length;
  while (start < end && (raw[start] === " " || raw[start] === "\t")) start++;
  while (end > start && (raw[end - 1] === " " || raw[end - 1] === "\t")) end--;
  if (end - start > QVALUE_MAX_LENGTH) return 0;
  const text = raw.slice(start, end);
  if (!QVALUE.test(text)) return 0;
  return Number(text);
}

/**
 * The best encoding the request accepts, by `Accept-Encoding` q-values
 * (RFC 9110 §12.5.3). Brotli wins a tie. `*` covers encodings not named.
 * Null means send the file as it is.
 */
export function pickEncoding(header: string | string[] | undefined): Encoding | null {
  const text = Array.isArray(header) ? header.join(",") : header ?? "";
  const q = new Map<string, number>();
  for (const part of text.split(",")) {
    const [rawName, ...params] = part.split(";");
    const name = (rawName ?? "").trim().toLowerCase();
    if (!name) continue;
    let value = 1;
    for (const p of params) {
      const m = /^\s*q\s*=(.*)$/i.exec(p);
      // A malformed weight counts as "not acceptable".
      if (m) value = parseQValue(m[1]!);
    }
    if (!Number.isFinite(value) || value < 0 || value > 1) value = 0;
    // The first mention of a name counts; repeats are ignored.
    if (!q.has(name)) q.set(name, value);
  }
  const star = q.get("*");
  const weight = (name: string): number => q.get(name) ?? (name === "gzip" ? q.get("x-gzip") : undefined) ?? star ?? 0;
  const br = weight("br");
  const gz = weight("gzip");
  if (br <= 0 && gz <= 0) return null;
  return br >= gz ? "br" : "gzip";
}

const brotli = promisify(brotliCompress);
const gzipP = promisify(gzip);

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

/** Write `.br` and `.gz` copies of every compressible file under `dir`. Returns what was written. */
export async function precompressDir(dir: string): Promise<{ file: string; size: number; br: number; gzip: number }[]> {
  const files: string[] = [];
  for await (const f of walk(dir)) {
    if (f.endsWith(SUFFIX.br) || f.endsWith(SUFFIX.gzip)) continue;
    if (shouldPrecompress(f, (await stat(f)).size)) files.push(f);
  }
  // zlib's async calls run on libuv's thread pool, so files compress in parallel.
  return Promise.all(
    files.map(async (file) => {
      const data = await readFile(file);
      const [br, gz] = await Promise.all([
        brotli(data, {
          params: {
            [constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY,
            [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
            [constants.BROTLI_PARAM_MODE]: extname(file) === ".wasm" ? constants.BROTLI_MODE_GENERIC : constants.BROTLI_MODE_TEXT,
          },
        }),
        gzipP(data, { level: 9 }),
      ]);
      await writeFile(file + SUFFIX.br, br);
      await writeFile(file + SUFFIX.gzip, gz);
      return { file, size: data.length, br: br.length, gzip: gz.length };
    }),
  );
}

/** Long-lived caching only for content-hashed build output (`<base>assets/`). */
export const IMMUTABLE = "public, max-age=31536000, immutable";

/**
 * Map a request path to a file under `root`, or null if it isn't a plain
 * path inside `base` and `root` (no `..`, no NUL, no encoded separators).
 */
export function fileForPath(urlPath: string, base: string, root: string): { file: string; rel: string } | null {
  const raw = urlPath.split("?")[0]!.split("#")[0]!;
  if (!raw.startsWith(base)) return null;
  // An encoded "/" or "\" isn't a path the plain file server would answer either.
  if (/%2f|%5c/i.test(raw)) return null;
  let rel: string;
  try {
    rel = decodeURIComponent(raw.slice(base.length));
  } catch {
    return null;
  }
  if (!rel || rel.includes("\0") || rel.includes("\\") || rel.split("/").some((s) => s === ".." || s === "." || s === "")) return null;
  const top = resolve(root);
  const file = resolve(top, rel);
  if (!file.startsWith(top + sep)) return null;
  return { file, rel };
}

type Next = (err?: unknown) => void;

/** Headers this middleware sets on a compressed answer (cleared again if it falls back to the plain file). */
const OWN_HEADERS = ["Content-Encoding", "Content-Type", "Content-Length", "ETag", "Cache-Control"];

/**
 * Connect middleware for `vite preview`: serve `<file>.br` / `<file>.gz`
 * from `root` when the request accepts it. Falls through (calls `next`) for
 * everything else, including a copy older than its file (a stale build).
 * `extraHeaders` are Vite's `preview.headers`, which its own file server
 * would have added.
 */
export function compressedMiddleware(root: string, base: string, extraHeaders: Readonly<OutgoingHttpHeaders> = {}) {
  return (req: IncomingMessage, res: ServerResponse, next: Next): void => {
    const method = req.method ?? "GET";
    if (method !== "GET" && method !== "HEAD") return next();
    const target = fileForPath(req.url ?? "", base, root);
    if (!target || !shouldPrecompress(target.file, MIN_COMPRESS_BYTES)) return next();
    // Whatever happens below, the answer for this path depends on Accept-Encoding.
    res.setHeader("Vary", "Accept-Encoding");
    // Byte ranges of a compressed body would be a different thing; let the plain server answer them.
    if (req.headers.range) return next();
    const enc = pickEncoding(req.headers["accept-encoding"]);
    if (!enc) return next();
    const copy = target.file + SUFFIX[enc];
    let handle: FileHandle | null = null;
    const fallBack = () => {
      void handle?.close().catch(() => undefined);
      if (res.headersSent) return void res.destroy();
      // Undo anything set below so the plain file isn't labelled as compressed.
      for (const h of OWN_HEADERS) res.removeHeader(h);
      res.statusCode = 200;
      next();
    };
    Promise.all([stat(target.file), stat(copy)]).then(async ([orig, packed]) => {
      if (!orig.isFile() || !packed.isFile() || packed.mtimeMs < orig.mtimeMs) return fallBack();
      // Open before sending anything, so a copy that can't be read still falls back to the plain file.
      if (method === "GET") handle = await open(copy, "r");
      const etag = `W/"${orig.size.toString(16)}-${Math.floor(orig.mtimeMs).toString(16)}-${enc}"`;
      for (const [name, value] of Object.entries(extraHeaders)) if (value !== undefined) res.setHeader(name, value);
      res.setHeader("Content-Type", COMPRESSIBLE_TYPES[extname(target.file).toLowerCase()]!);
      res.setHeader("Content-Encoding", enc);
      res.setHeader("ETag", etag);
      res.setHeader("Cache-Control", target.rel.startsWith("assets/") ? IMMUTABLE : "no-cache");
      const match = req.headers["if-none-match"];
      if (match && match.split(",").some((t) => t.trim() === etag || t.trim() === "*")) {
        void handle?.close().catch(() => undefined);
        res.removeHeader("Content-Encoding");
        res.statusCode = 304;
        res.end();
        return;
      }
      res.setHeader("Content-Length", String(packed.size));
      res.statusCode = 200;
      if (!handle) return void res.end(); // HEAD
      // pipeline closes the file if the phone goes away halfway through.
      pipeline(handle.createReadStream(), res).catch(() => res.destroy());
    }, fallBack).catch(fallBack);
  };
}
