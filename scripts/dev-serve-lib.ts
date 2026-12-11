/**
 * The dev server's own file routes (#233): Pyodide from node_modules and the
 * ingredient checker from the last build's dist/tools/. Kept here, out of
 * vite.config.ts, so they can be tested in Node.
 *
 * A request must never be able to stop the server: a name is checked before
 * it touches the disk, only regular files are streamed, and every stream has
 * an error handler (a stream's unhandled 'error' ends the whole process, and
 * with it the site for every phone on the Wi-Fi).
 *
 * `npm run dev` serves the project's source files too (that is how Vite's dev
 * server works), so `lanExposureWarning()` says so when it is opened to the
 * network. `npm run build && npm run preview -- --host` serves only the built
 * site.
 */
import { createReadStream, lstatSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";

type Next = (err?: unknown) => void;

/** Content types by extension; anything else in tools/ is plain text (the checker's guide). */
export const DEV_TYPES: Readonly<Record<string, string>> = {
  js: "text/javascript",
  mjs: "text/javascript",
  wasm: "application/wasm",
  zip: "application/zip",
  json: "application/json",
  md: "text/markdown; charset=utf-8",
};

/**
 * The file name a `<prefix>name` request asks for, or null if it isn't one we
 * would ever serve: one path segment of letters, digits, `_`, `-` and `.`,
 * not starting with a dot (so not `.`, `..` or a hidden file). The raw
 * request path is used as it is: percent-escapes such as `%2e%2e` don't match.
 */
export function devFileName(url: string, prefix: string): string | null {
  const path = url.split("?")[0]!.split("#")[0]!;
  if (!path.startsWith(prefix)) return null;
  const name = path.slice(prefix.length);
  if (!/^[\w-][\w.-]*$/.test(name) || name.length > 128) return null;
  return name;
}

/** A regular file itself: not a folder, and not a symlink (which could point anywhere). */
function isRegularFile(file: string): boolean {
  try {
    return lstatSync(file).isFile();
  } catch {
    return false;
  }
}

/** Streams `file`, or calls `fail` if it can't be read; a failure after the first byte just closes the connection. */
function sendFile(res: ServerResponse, file: string, type: string, fail: () => void): void {
  const stream = createReadStream(file);
  // `on`, not `once`: an unhandled second error would still end the process.
  stream.on("error", () => {
    if (res.headersSent) res.destroy();
    else fail();
  });
  stream.once("open", () => {
    res.setHeader("Content-Type", type);
    stream.pipe(res);
  });
  res.once("close", () => stream.destroy());
}

function notFound(res: ServerResponse, text: string): void {
  res.statusCode = 404;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.end(text);
}

export const TOOLS_NOT_FOUND =
  "No such file in tools/. If the ingredient checker hasn't been built yet, run npm run build (or serve the site with npm run build && npm run preview -- --host).\n";

/**
 * `<base>tools/<name>`: the last build's copy from `dir` (dist/tools/), or a
 * plain 404 that says how to make one, instead of the app's page (which a
 * download would otherwise save as "the checker").
 */
export function toolsDevMiddleware(dir: string, base: string) {
  const prefix = `${base}tools/`;
  return (req: IncomingMessage, res: ServerResponse, next: Next): void => {
    const url = req.url ?? "";
    if (!url.split("?")[0]!.startsWith(prefix)) return next();
    const name = devFileName(url, prefix);
    const file = name === null ? null : join(dir, name);
    if (name === null || file === null || !isRegularFile(file)) return notFound(res, TOOLS_NOT_FOUND);
    sendFile(res, file, DEV_TYPES[name.split(".").pop()!] ?? "text/plain; charset=utf-8", () => notFound(res, TOOLS_NOT_FOUND));
  };
}

/** `<base>pyodide/<name>` for the listed files only, from the pinned package in `dir`. */
export function pyodideDevMiddleware(dir: string, base: string, files: readonly string[]) {
  const prefix = `${base}pyodide/`;
  return (req: IncomingMessage, res: ServerResponse, next: Next): void => {
    const name = devFileName(req.url ?? "", prefix);
    if (name === null || !files.includes(name)) return next();
    const file = join(dir, name);
    if (!isRegularFile(file)) return notFound(res, "Python isn't available from this server.\n");
    sendFile(res, file, DEV_TYPES[name.split(".").pop()!] ?? "application/octet-stream", () =>
      notFound(res, "Python isn't available from this server.\n"),
    );
  };
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * What the dev server should print when it is opened to other devices
 * (`--host`), or null when it only listens on this computer. `host` is Vite's
 * `server.host`: `true` or `"0.0.0.0"` mean every network.
 */
export function lanExposureWarning(host: string | boolean | undefined): string | null {
  if (host === undefined || host === false) return null;
  if (typeof host === "string" && LOOPBACK.has(host.trim().toLowerCase())) return null;
  return (
    "The dev server is open to your network, and it serves this project's source files " +
    "(src/, docs/, CLAUDE.md, MILESTONES.md and anything else in the folder) to anyone on the same Wi-Fi. " +
    "To host Paya Sim for phones, use: npm run build && npm run preview -- --host"
  );
}
