/**
 * The headless ingredient checker (A9, agent route): the same A3 gate the
 * page runs (`validateIngredient()`), from a terminal. A person's own AI
 * agent runs it before handing them an ingredient file; nothing is sent
 * anywhere, it only reads and writes local files.
 *
 *   paya-ingredient check <package.json>...        is this file a valid ingredient?
 *   paya-ingredient pack <model> --card <card.json> turn an STL / MJCF / .mjz + card into a package
 *   paya-ingredient card [--mjcf]                   print a starter card to fill in
 *
 * Add --json for machine-readable output. Exit codes: 0 = accepted,
 * 1 = refused (the reasons are printed), 2 = usage or file error.
 *
 * Node only (file paths), but every file access goes through `CliIo`, so the
 * unit tests drive it directly. The entry point is ./paya-ingredient.ts;
 * the guide for agents is docs/agents/ingredient-skill.md.
 */
import { basename, dirname, extname, join } from "node:path";
import type { Mujoco } from "../src/physics/engine";
import { validateIngredient, type IngredientCard, type IngredientPackage, type ValidIngredient } from "../src/robot/ingredient";
import { packageFromModel, readModelFile } from "../src/robot/modelSource";

export const EXIT_OK = 0;
export const EXIT_REFUSED = 1;
export const EXIT_USAGE = 2;

export interface CliIo {
  readFile(path: string): Uint8Array;
  writeFile(path: string, text: string): void;
  exists(path: string): boolean;
  out(text: string): void;
  err(text: string): void;
  /** The physics engine, loaded only when a command needs it. */
  engine(): Promise<Mujoco>;
}

export const USAGE = `paya-ingredient: check Paya Sim ingredient files on this computer (nothing is sent anywhere).

Usage:
  paya-ingredient check <ingredient.json>...
      Run each file through the same checks Paya Sim runs before it accepts a part.
  paya-ingredient pack <model.stl|model.xml|model.mjz> --card <card.json> [--out <file>] [--force]
      Combine a model file and a card into one ingredient file, checked.
      Writes <model name>.ingredient.json next to the model unless --out says otherwise.
  paya-ingredient card [--mjcf]
      Print a starter card (for an STL mesh, or --mjcf for an MJCF part) to edit.

Options:
  --json   Print one JSON object instead of sentences.

Exit codes: 0 accepted, 1 refused (reasons printed), 2 usage or file error.
Guide: docs/agents/ingredient-skill.md`;

/** One file's result, as printed with --json. */
export interface CheckResult {
  file: string;
  ok: boolean;
  /** Plain-language reasons the file was refused (empty when accepted). */
  reasons: string[];
  name?: string;
  massKg?: number;
  triangles?: number;
}

/** A starter card: every field a person must decide, with sensible defaults. */
export function starterCard(kind: "stl" | "mjcf"): IngredientCard {
  return kind === "stl"
    ? {
        name: "My part",
        material: "plastic",
        attachments: [{ name: "mount", pos: [0, 0, 0], axis: [0, 0, 1] }],
        joint: "none",
        collision: "convex",
        license: "CC-BY-4.0",
        scale: 0.001,
      }
    : {
        name: "My part",
        material: "plastic",
        attachments: [{ name: "mount", pos: [0, 0, 0], axis: [0, 0, 1] }],
        joint: "none",
        collision: "box",
        license: "CC-BY-4.0",
      };
}

interface Parsed {
  command: string;
  files: string[];
  flags: Map<string, string | true>;
}

const VALUE_FLAGS = new Set(["--card", "--out"]);
const BOOL_FLAGS = new Set(["--json", "--force", "--mjcf", "--help"]);

function parseArgs(argv: string[]): Parsed | string {
  const [command = "", ...rest] = argv;
  const files: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (VALUE_FLAGS.has(a)) {
      const v = rest[++i];
      if (v === undefined || v.startsWith("--")) return `${a} needs a file name after it.`;
      flags.set(a, v);
    } else if (BOOL_FLAGS.has(a) || a === "-h") flags.set(a === "-h" ? "--help" : a, true);
    else if (a.startsWith("--")) return `Unknown option ${a}.`;
    else files.push(a);
  }
  return { command, files, flags };
}

function summary(file: string, v: ValidIngredient): CheckResult {
  const r: CheckResult = { file, ok: true, reasons: [], name: v.pkg.card.name, massKg: round(v.drop.mass) };
  if (v.prepared.mesh) r.triangles = v.prepared.mesh.triangles;
  return r;
}

const round = (x: number) => Number(x.toPrecision(4));

function describe(r: CheckResult, io: CliIo): void {
  if (r.ok) {
    const parts = [`${r.massKg} kg`];
    if (r.triangles !== undefined) parts.push(`${r.triangles} triangles`);
    parts.push("stable in the drop test");
    io.out(`OK ${r.file}: "${r.name}" passed every check.\n   ${parts.join(", ")}.`);
  } else {
    io.out(`REFUSED ${r.file}:\n${r.reasons.map((why, i) => `   ${i + 1}. ${why}`).join("\n")}`);
  }
}

function read(io: CliIo, path: string): Uint8Array | string {
  try {
    return io.readFile(path);
  } catch (e) {
    const code = (e as { code?: string }).code;
    return code === "ENOENT" ? `There's no file called ${path}.` : `Can't read ${path} (${code ?? (e as Error).message}).`;
  }
}

/** Run one command. Returns the process exit code. */
export async function runIngredientCli(argv: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs(argv);
  if (typeof parsed === "string") {
    io.err(`${parsed}\n\n${USAGE}`);
    return EXIT_USAGE;
  }
  const { command, files, flags } = parsed;
  const json = flags.has("--json");
  if (command === "help" || command === "--help" || command === "-h" || flags.has("--help")) {
    io.out(USAGE);
    return EXIT_OK;
  }
  const usage = (why: string) => {
    io.err(`${why}\n\n${USAGE}`);
    return EXIT_USAGE;
  };

  if (command === "card") {
    if (files.length) return usage("card takes no file names.");
    io.out(JSON.stringify(starterCard(flags.has("--mjcf") ? "mjcf" : "stl"), null, 2));
    return EXIT_OK;
  }

  if (command === "check") {
    if (!files.length) return usage("check needs at least one ingredient file.");
    const results: CheckResult[] = [];
    let mj: Mujoco | null = null;
    for (const file of files) {
      const bytes = read(io, file);
      if (typeof bytes === "string") return usage(bytes);
      mj ??= await io.engine();
      const v = validateIngredient(mj, bytes);
      results.push(v.ok ? summary(file, v.value) : { file, ok: false, reasons: v.reasons });
    }
    const allOk = results.every((r) => r.ok);
    if (json) io.out(JSON.stringify({ ok: allOk, results }, null, 2));
    else for (const r of results) describe(r, io);
    return allOk ? EXIT_OK : EXIT_REFUSED;
  }

  if (command === "pack") {
    if (files.length !== 1) return usage("pack needs exactly one model file (.stl, .xml or .mjz).");
    const model = files[0]!;
    const cardPath = flags.get("--card");
    if (typeof cardPath !== "string") return usage("pack needs a card: --card <card.json> (paya-ingredient card prints a starter).");
    const out = (flags.get("--out") as string | undefined) ?? join(dirname(model), `${basename(model, extname(model))}.ingredient.json`);
    if (io.exists(out) && !flags.has("--force")) return usage(`${out} already exists. Pick another name with --out, or add --force to replace it.`);

    const modelBytes = read(io, model);
    if (typeof modelBytes === "string") return usage(modelBytes);
    const cardBytes = read(io, cardPath);
    if (typeof cardBytes === "string") return usage(cardBytes);
    let card: unknown;
    try {
      card = JSON.parse(new TextDecoder().decode(cardBytes));
    } catch {
      return usage(`${cardPath} isn't readable JSON.`);
    }
    if (typeof card !== "object" || card === null || Array.isArray(card)) return usage(`${cardPath} should hold one JSON object (the card).`);

    const refuse = (reasons: string[]) => {
      const r: CheckResult = { file: out, ok: false, reasons };
      if (json) io.out(JSON.stringify({ ok: false, results: [r] }, null, 2));
      else describe(r, io);
      return EXIT_REFUSED;
    };
    const shape = await readModelFile(model, modelBytes);
    if (!shape.ok) return refuse(shape.reasons);
    const pkg: IngredientPackage = packageFromModel(shape.value, card as IngredientCard);
    const text = `${JSON.stringify(pkg, null, 2)}\n`;
    const v = validateIngredient(await io.engine(), text);
    if (!v.ok) return refuse(v.reasons);
    try {
      io.writeFile(out, text);
    } catch (e) {
      return usage(`Can't write ${out} (${(e as { code?: string }).code ?? (e as Error).message}).`);
    }
    const r = summary(out, v.value);
    if (json) io.out(JSON.stringify({ ok: true, results: [r] }, null, 2));
    else {
      describe(r, io);
      io.out(`Wrote ${out}. In Paya Sim, add it with "Open file" or by dropping it on the page; it then shows under "My ingredients" in Build.`);
    }
    return EXIT_OK;
  }

  return usage(command ? `Unknown command "${command}".` : "Say what to do: check, pack or card.");
}
