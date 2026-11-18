/**
 * Builds the headless ingredient checker (A9, agent route) into dist/tools/:
 *
 *   paya-ingredient.mjs   one file, our validator + MuJoCo's JS glue (Node 20+)
 *   mujoco.wasm           the same pinned MuJoCo the page runs
 *   ingredient-skill.md   the guide for a person's own AI agent
 *
 * Runs after the site build (`npm run build`), so the site serves them under
 * `<base>tools/`: an agent can fetch the guide and the checker from whatever
 * address serves Paya Sim. Nothing here is loaded by the page itself.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { defineConfig, type Plugin } from "vite";

export const TOOL_FILES = ["paya-ingredient.mjs", "mujoco.wasm", "ingredient-skill.md"];

function toolAssets(): Plugin {
  return {
    name: "paya-tool-assets",
    generateBundle() {
      const require = createRequire(import.meta.url);
      this.emitFile({ type: "asset", fileName: "mujoco.wasm", source: readFileSync(require.resolve("@mujoco/mujoco/mujoco.wasm")) });
      this.emitFile({ type: "asset", fileName: "ingredient-skill.md", source: readFileSync(new URL("./docs/agents/ingredient-skill.md", import.meta.url)) });
    },
  };
}

export default defineConfig({
  publicDir: false,
  plugins: [toolAssets()],
  ssr: { noExternal: true, target: "node" },
  build: {
    ssr: "scripts/paya-ingredient.ts",
    outDir: "dist/tools",
    emptyOutDir: false,
    target: "node20",
    minify: false,
    // MuJoCo's glue code finds its wasm through `new URL(…, import.meta.url)`; we
    // point it at the copy above instead, so don't emit a second one.
    assetsInlineLimit: 0,
    rollupOptions: { output: { format: "es", entryFileNames: "paya-ingredient.mjs" } },
  },
});
