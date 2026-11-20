#!/usr/bin/env node
/**
 * A8: write the Offerings list (src/ui/offerings.json) and its preview images.
 *
 *   npm run offerings                                  # rewrite offerings.json (keeps the brain's address)
 *   npm run offerings -- --policy-ref <hf-user>/<repo> <commit>
 *                                                      # after uploading the A5 brain: list it at its pinned address
 *   npm run offerings -- --previews                    # also re-take the preview pictures (run `npm run build` first;
 *                                                      #   uses CHROME_PATH if set)
 *
 * The recipes themselves are in scripts/offerings-lib.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const OUT = join(root, "src/ui/offerings.json");
const PREVIEWS = join(root, "public/offerings");
const { module: lib } = await runnerImport("/scripts/offerings-lib.ts");

const args = process.argv.slice(2);
let policyUrl = lib.PLACEHOLDER_POLICY_URL;
if (existsSync(OUT)) {
  // Keep the address set by an earlier --policy-ref.
  const old = JSON.parse(readFileSync(OUT, "utf8"));
  if (typeof old.policyUrl === "string") policyUrl = old.policyUrl;
}
const at = args.indexOf("--policy-ref");
if (at >= 0) {
  const repo = args[at + 1];
  const rev = args[at + 2];
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !rev || !/^[0-9a-f]{40}$/.test(rev)) {
    console.error("usage: --policy-ref <hf-user>/<repo> <full 40-character commit hash>");
    process.exit(2);
  }
  policyUrl = `https://huggingface.co/${repo}/resolve/${rev}/model.safetensors`;
}

const entries = await lib.buildOfferings(policyUrl);
const file = {
  about: "A8 Offerings: the curated gallery. Written by scripts/offerings.mjs; edit scripts/offerings-lib.ts, not this file.",
  policyUrl,
  entries,
};
writeFileSync(OUT, JSON.stringify(file, null, 1) + "\n");
console.log(`wrote ${OUT}: ${entries.length} entries (${entries.filter((e) => e.draft).length} draft)`);

/** Scroll-wheel steps towards the scene per picture (0: the default camera). */
const ZOOM = { "line-brain": 8, "line-program": 8, maze: 5, sumo: 8, scout: 8, reach: 0 };

if (args.includes("--previews")) {
  const { chromium } = await import("playwright");
  const { preview } = await import("vite");
  const server = await preview({ root, preview: { port: 4179, strictPort: true }, logLevel: "warn" });
  const base = "http://localhost:4179/pai-sim/";
  const executablePath = process.env.CHROME_PATH;
  const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  mkdirSync(PREVIEWS, { recursive: true });
  try {
    for (const e of entries) {
      // A light-mode 2:1 picture of just the 3D view (the bars and panels hidden).
      const page = await browser.newPage({ viewport: { width: 480, height: 240 }, colorScheme: "light", deviceScaleFactor: 1 });
      await page.addInitScript(() => localStorage.setItem("paya.firstRun", "done"));
      await page.goto(`${base}?quality=high${e.link}`);
      await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 60_000 });
      await page.addStyleTag({ content: ".bar, #remix, #goal, #drive-pad, #hint, #lift, #reach-tag, .ui-toasts, #status { display: none !important; }" });
      // Closer than the default camera, so the robot is easy to see (scroll-to-zoom, like a visitor).
      const zoom = ZOOM[e.id] ?? 0;
      if (zoom) {
        await page.mouse.move(240, 120);
        for (let i = 0; i < zoom; i++) await page.mouse.wheel(0, -100);
      }
      await page.waitForTimeout(1500);
      await page.locator("#viewport").screenshot({ path: join(PREVIEWS, `${e.id}.jpg`), type: "jpeg", quality: 72 });
      await page.close();
      console.log(`preview: ${e.id}`);
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.httpServer.close(r));
  }
}
process.exit(0);
