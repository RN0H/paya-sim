/**
 * Entry point of the headless ingredient checker (see ./ingredient-cli.ts).
 *
 * Built into one file by `vite build -c vite.tools.config.ts`:
 * dist/tools/paya-ingredient.mjs, with MuJoCo's mujoco.wasm beside it. The
 * built site serves both under tools/, so anyone who can open Paya Sim can
 * download the checker and run it with Node (20 or newer):
 *
 *   node paya-ingredient.mjs check wheel.ingredient.json
 *
 * In a checkout of the repo: `npm run ingredient -- check <file>`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadEngine } from "../src/physics/engine";
import { EXIT_BROKEN, EXIT_USAGE, runIngredientCli } from "./ingredient-cli";

// `npm run ingredient` runs from the repo root; read paths from where the person typed the command.
if (process.env.npm_lifecycle_event === "ingredient" && process.env.INIT_CWD) process.chdir(process.env.INIT_CWD);

// The built tool ships MuJoCo's wasm next to itself; point the loader at it.
const wasm = fileURLToPath(new URL("./mujoco.wasm", import.meta.url));

const main = async (): Promise<number> =>
  runIngredientCli(process.argv.slice(2), {
    readFile: (path) => readFileSync(path),
    writeFile: (path, text, replace) => writeFileSync(path, text, { flag: replace ? "w" : "wx" }),
    exists: (path) => existsSync(path),
    out: (text) => console.log(text),
    err: (text) => console.error(text),
    engine: () => {
      if (!existsSync(wasm)) {
        console.error(`The checker needs mujoco.wasm in the same folder as itself (${wasm}). Download it from the same place as paya-ingredient.mjs.`);
        process.exit(EXIT_USAGE);
      }
      return loadEngine({ locateFile: (path: string) => (path.endsWith(".wasm") ? wasm : path) });
    },
  });

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    console.error(`Something went wrong inside the checker: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = EXIT_BROKEN;
  },
);
