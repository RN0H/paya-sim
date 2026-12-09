import { defineConfig } from "vitest/config";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { cspMetaTag } from "./src/app/csp.ts";
import { compressedMiddleware, precompressDir } from "./scripts/compressed-lib.ts";

/** Oldest browsers we support: iOS/macOS Safari 15, and Chromium/Firefox of the same era. */
export const BUILD_TARGET = ["es2021", "safari15", "chrome90", "edge90", "firefox90"];

/**
 * Serves Pyodide (Python for the browser, ~12 MB) from our own site under
 * `<base>pyodide/`, straight from the pinned npm package: copied into the
 * build, and served from node_modules by the dev server. Nothing is fetched
 * from a CDN, and nothing is downloaded until someone runs a Python program
 * (src/control/pyWorker.ts loads it).
 */

/** What loadPyodide() fetches: the loader, the runtime, the standard library and the package index. */
export const PYODIDE_FILES = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];

const TYPES: Record<string, string> = {
  js: "text/javascript",
  mjs: "text/javascript",
  wasm: "application/wasm",
  zip: "application/zip",
  json: "application/json",
  md: "text/markdown; charset=utf-8",
};

function pyodideDir(): string {
  const require = createRequire(import.meta.url);
  return dirname(require.resolve("pyodide/package.json"));
}

export function pyodidePlugin(): Plugin {
  let base = "/";
  return {
    name: "pai-sim-pyodide",
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      const dir = pyodideDir();
      const prefix = `${base}pyodide/`;
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0]!;
        const name = path.startsWith(prefix) ? path.slice(prefix.length) : "";
        if (!PYODIDE_FILES.includes(name)) return next();
        res.setHeader("Content-Type", TYPES[name.split(".").pop()!] ?? "application/octet-stream");
        createReadStream(join(dir, name)).pipe(res);
      });
    },
    generateBundle() {
      const dir = pyodideDir();
      for (const name of PYODIDE_FILES) {
        this.emitFile({ type: "asset", fileName: `pyodide/${name}`, source: readFileSync(join(dir, name)) });
      }
    },
  };
}

/**
 * The ingredient checker for agents (A9) is built into dist/tools/ by
 * vite.tools.config.ts and served from there by `vite preview`. The dev
 * server serves the last build's copy, or a plain 404 that says how to make
 * one, instead of answering with the app's page (which a download would
 * otherwise save as "the checker").
 */
export function toolsDevPlugin(): Plugin {
  let base = "/";
  return {
    name: "paya-tools-dev",
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      const prefix = `${base}tools/`;
      const dir = fileURLToPath(new URL("./dist/tools/", import.meta.url));
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0]!;
        if (!path.startsWith(prefix)) return next();
        const name = path.slice(prefix.length);
        const file = join(dir, name);
        if (/^[\w.-]+$/.test(name) && existsSync(file)) {
          res.setHeader("Content-Type", TYPES[name.split(".").pop()!] ?? "text/plain; charset=utf-8");
          createReadStream(file).pipe(res);
          return;
        }
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("No such file in tools/. If the ingredient checker hasn't been built yet, run npm run build (or serve the site with npm run build && npm run preview -- --host).\n");
      });
    },
  };
}

/**
 * Puts the Content-Security-Policy (src/app/csp.ts) into index.html, right
 * after the charset and before any script, in dev and in the build.
 */
export function cspPlugin(): Plugin {
  let dev = false;
  return {
    name: "paya-csp",
    configResolved(config) {
      dev = config.command === "serve";
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        const charset = '<meta charset="utf-8" />';
        if (!html.includes(charset)) throw new Error("index.html: expected <meta charset=\"utf-8\" /> to put the CSP after");
        return html.replace(charset, `${charset}\n    ${cspMetaTag(dev)}`);
      },
    },
  };
}

/**
 * Serve the site compressed (#27): after the build, write `.br` and `.gz`
 * copies of the WASM, JS, CSS and JSON next to them; `vite preview` then
 * sends those to browsers that accept them: the 10.9 MB engine becomes
 * 2.7 MB gzip, or 2.3 MB brotli (browsers offer brotli only over HTTPS or
 * localhost, so phones on the LAN get gzip).
 * dist/tools/ (built afterwards by vite.tools.config.ts) isn't compressed.
 * See scripts/compressed-lib.ts.
 */
export function compressedPlugin(): Plugin {
  let base = "/";
  let outDir = "dist";
  return {
    name: "paya-compressed",
    configResolved(config) {
      base = config.base;
      outDir = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const done = await precompressDir(outDir);
      const raw = done.reduce((n, f) => n + f.size, 0);
      const br = done.reduce((n, f) => n + f.br, 0);
      this.info?.(`precompressed ${done.length} files: ${(raw / 1e6).toFixed(1)} MB → ${(br / 1e6).toFixed(1)} MB brotli`);
    },
    configurePreviewServer(server) {
      // Added directly (not returned), so it runs before Vite's own file server.
      const { root, build, preview } = server.config;
      server.middlewares.use(compressedMiddleware(resolve(root, build.outDir), base, preview.headers ?? {}));
    },
  };
}

// Served from https://rn0h.github.io/pai-sim/, so assets live under /pai-sim/.
export default defineConfig({
  base: "/pai-sim/",
  // Python programs: Pyodide is served from our own site, loaded on first use.
  plugins: [cspPlugin(), pyodidePlugin(), toolsDevPlugin(), compressedPlugin()],
  // Older iPhones can't update Safari past iOS 15/16, and Safari < 16.4 rejects
  // newer syntax (e.g. class static blocks in Three.js) with a blank page, so
  // lower the bundle to what Safari 15 parses. See tests/unit/compat.test.ts.
  build: { target: BUILD_TARGET, chunkSizeWarningLimit: 1200 },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
    // tests/unit/memoryBudget.test.ts checks that memory a program drops is given back once collected.
    execArgv: ["--expose-gc"],
  },
});
