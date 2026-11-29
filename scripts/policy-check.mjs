#!/usr/bin/env node
/**
 * A7: check whether downloaded brain (policy) files fit Paya's exact runner,
 * before any code is written for them.
 *
 *   npm run policy-check -- ~/Downloads/policy.onnx [more files…]
 *   npm run policy-check -- --humanoid g1 ~/Downloads/g1-policy.onnx
 *
 * `--humanoid g1` also tries each brain that fits on the G1 humanoid with
 * mjlab's velocity-task inputs (src/robot/humanoid.ts): 20 s standing still
 * and 20 s walking forward, headless.
 *
 * Exit code 0 when every file fits (and, with --humanoid, kept the humanoid
 * up), 1 when one doesn't, 2 on a usage error.
 * Reads the files only; nothing is run from them, and pickles (.pt, .pkl…)
 * are refused by name before they are opened.
 */
import { readFileSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

// `npm run` starts in the repo root; read paths from where the person typed the command.
if (process.env.INIT_CWD) process.chdir(process.env.INIT_CWD);

const { module: lib } = await runnerImport(fileURLToPath(new URL("./policy-check-lib.ts", import.meta.url)));
const USAGE = "Usage: npm run policy-check -- [--humanoid g1] <brain.onnx | brain.safetensors> [more files…]";
const args = process.argv.slice(2).filter((a) => a !== "--");
let humanoid = null;
const at = args.indexOf("--humanoid");
if (at >= 0) {
  humanoid = args[at + 1];
  args.splice(at, 2);
  if (humanoid !== "g1") {
    console.error(`${USAGE}\nThe only humanoid is "g1".`);
    process.exit(2);
  }
}
const files = args;
if (!files.length || files.some((f) => f === "-h" || f === "--help" || f.startsWith("--"))) {
  console.error(USAGE);
  process.exit(2);
}
let mj = null;
if (humanoid) {
  const { module: engine } = await runnerImport(fileURLToPath(new URL("../src/physics/engine.ts", import.meta.url)));
  mj = await engine.loadEngine();
}

let allFit = true;
for (const path of files) {
  const full = resolve(path);
  let bytes;
  try {
    // Pickles are refused by name, before reading a byte.
    if (lib.isPickleName(basename(full))) bytes = new Uint8Array(0);
    else if (!statSync(full).isFile()) {
      console.log(`File: ${lib.printable(basename(full))}\nDoesn't fit: it isn't a regular file.\n${lib.verdictLine(false)}\n`);
      allFit = false;
      continue;
    } else if (statSync(full).size > 64 * 1024 * 1024) {
      console.log(`File: ${lib.printable(basename(full))}\nDoesn't fit: it's bigger than 64 MB, far over the 8 MB we run.\n${lib.verdictLine(false)}\n`);
      allFit = false;
      continue;
    } else bytes = new Uint8Array(readFileSync(full));
  } catch (e) {
    console.error(`Couldn't read ${lib.printable(path)}: ${lib.printable(e instanceof Error ? e.message : String(e))}`);
    process.exit(2);
  }
  const report = lib.checkCandidate(bytes, basename(full));
  const lines = [...report.lines];
  let upright;
  if (mj && report.mlp) {
    const trial = lib.trialReport(mj, report.mlp);
    lines.push(...trial.lines);
    upright = trial.upright;
    if (!upright) allFit = false;
  }
  // The verdict comes last, after everything read from the file.
  console.log(lines.join("\n") + "\n" + lib.verdictLine(report.fits, upright) + "\n");
  if (!report.fits) allFit = false;
}
process.exit(allFit ? 0 : 1);
