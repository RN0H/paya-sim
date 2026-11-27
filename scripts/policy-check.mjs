#!/usr/bin/env node
/**
 * A7: check whether downloaded brain (policy) files fit Paya's exact runner,
 * before any code is written for them.
 *
 *   npm run policy-check -- ~/Downloads/policy.onnx [more files…]
 *
 * Exit code 0 when every file fits, 1 when one doesn't, 2 on a usage error.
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
const files = process.argv.slice(2).filter((a) => a !== "--");
if (!files.length || files.some((f) => f === "-h" || f === "--help")) {
  console.error("Usage: npm run policy-check -- <brain.onnx | brain.safetensors> [more files…]");
  process.exit(2);
}

let allFit = true;
for (const path of files) {
  const full = resolve(path);
  let bytes;
  try {
    // Pickles are refused by name, before reading a byte.
    if (lib.isPickleName(basename(full))) bytes = new Uint8Array(0);
    else if (!statSync(full).isFile()) {
      console.log(`File: ${basename(full)}\nDoesn't fit: it isn't a regular file.\n`);
      allFit = false;
      continue;
    } else if (statSync(full).size > 64 * 1024 * 1024) {
      console.log(`File: ${basename(full)}\nDoesn't fit: it's bigger than 64 MB, far over the 8 MB we run.\n`);
      allFit = false;
      continue;
    } else bytes = new Uint8Array(readFileSync(full));
  } catch (e) {
    console.error(`Couldn't read ${path}: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(2);
  }
  const report = lib.checkCandidate(bytes, basename(full));
  console.log(report.lines.join("\n") + "\n");
  if (!report.fits) allFit = false;
}
process.exit(allFit ? 0 : 1);
