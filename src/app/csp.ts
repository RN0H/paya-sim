/**
 * The site's Content-Security-Policy. A static site can't send headers, so
 * vite.config.ts puts it in a `<meta http-equiv>` tag in index.html (dev and
 * build). Program workers start from `blob:` URLs in a hidden frame with the
 * stricter WORKER_POLICY (src/control/sandbox.ts), and inherit both.
 *
 * What it is for: programs and recipes can come from anyone's share link.
 * `script-src` allows code only from our own site, so a program can't load
 * and run code from another server (`import("https://…")`), which would also
 * tell that server the viewer's address. In workers, the network APIs are
 * removed as well (src/control/workerSafety.ts).
 *
 * What it allows, and why:
 * - `'unsafe-eval'`: older Safari needs it for WebAssembly (MuJoCo, Pyodide,
 *   and QuickJS, where JavaScript programs run: src/control/quickProgram.ts).
 * - `connect-src https:`: the page itself downloads robot models from https
 *   links the user opens and brain files from the https address a recipe names
 *   (e.g. Hugging Face). Programs don't get it: their workers run under
 *   WORKER_POLICY (`connect-src 'self'`), and have no fetch either.
 * - `style-src 'unsafe-inline'`: Blockly and some panels set inline styles.
 *
 * Pure: no DOM.
 */

const BASE: [string, string[]][] = [
  ["default-src", ["'self'"]],
  ["script-src", ["'self'", "blob:", "'unsafe-eval'", "'wasm-unsafe-eval'"]],
  // Older Safari checks workers against child-src instead of worker-src.
  ["worker-src", ["'self'", "blob:"]],
  ["child-src", ["'self'", "blob:"]],
  ["connect-src", ["'self'", "https:", "blob:", "data:"]],
  ["img-src", ["'self'", "data:", "blob:"]],
  ["style-src", ["'self'", "'unsafe-inline'"]],
  ["font-src", ["'self'", "data:"]],
  ["media-src", ["'self'", "data:", "blob:"]],
  ["object-src", ["'none'"]],
  ["base-uri", ["'self'"]],
  ["form-action", ["'self'"]],
];

/** The policy for the built site, or (`dev`) for Vite's dev server, whose live reload talks over a WebSocket. */
export function contentSecurityPolicy(dev = false): string {
  return BASE.map(([name, sources]) => {
    const all = dev && name === "connect-src" ? [...sources, "ws:", "wss:"] : sources;
    return `${name} ${all.join(" ")}`;
  }).join("; ");
}

/**
 * The policy of the hidden frame that program workers are made in
 * (src/control/sandbox.ts): the page's policy, but with no network beyond
 * our own site (Pyodide loads from there). It repeats the page's other
 * directives so it holds on its own even if a browser didn't pass the
 * page's policy on to the frame.
 */
export const WORKER_POLICY: string = BASE.map(([name, sources]) => `${name} ${(name === "connect-src" ? ["'self'"] : sources).join(" ")}`).join("; ");

/** The `<meta>` tag carrying the policy. It must come before any script in `<head>`. */
export function cspMetaTag(dev = false): string {
  return `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(dev)}" />`;
}
