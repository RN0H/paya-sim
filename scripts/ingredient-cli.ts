/**
 * The headless ingredient checker (A9, agent route): the same A3 gate the
 * page runs (`validateIngredient()`), from a terminal. A person's own AI
 * agent runs it before handing them an ingredient file. It only reads and
 * writes local files; nothing is sent anywhere.
 *
 *   paya-ingredient check <package.json>...        is this file a valid ingredient?
 *   paya-ingredient pack <model> --card <card.json> turn an STL / MJCF / .mjz + card into a package
 *   paya-ingredient card [--mjcf]                   print a starter card to fill in
 *
 * Add --json for one JSON object on stdout, whatever happens. Exit codes:
 * 0 = accepted, 1 = refused (reasons printed), 2 = a usage or file problem,
 * 3 = something broke inside the checker.
 *
 * Node only (file paths), but every file access goes through `CliIo`, so the
 * unit tests drive it directly. The entry point is ./paya-ingredient.ts;
 * the guide for agents is docs/agents/ingredient-skill.md.
 */
import { basename, dirname, extname, join } from "node:path";
import type { Mujoco } from "../src/physics/engine";
import { validateIngredient, type IngredientCard, type IngredientPackage, type ValidIngredient } from "../src/robot/ingredient";
import { kindFromName, packageFromModel, readModelFile } from "../src/robot/modelSource";

export const EXIT_OK = 0;
export const EXIT_REFUSED = 1;
export const EXIT_USAGE = 2;
export const EXIT_BROKEN = 3;

export interface CliIo {
  readFile(path: string): Uint8Array;
  /** Write a new file; with `replace` false it must fail if the file exists (no check-then-write race). */
  writeFile(path: string, text: string, replace: boolean): void;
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

Exit codes: 0 accepted, 1 refused (reasons printed), 2 usage or file problem, 3 checker broke.
Guide: ingredient-skill.md, next to this checker (the site's tools/ folder).`;

/** One file's result, as printed with --json. */
export interface CheckResult {
  file: string;
  ok: boolean;
  /** Plain-language reasons the file was refused, or couldn't be read (empty when accepted). */
  reasons: string[];
  /** The physics engine's own words behind a reason, when it refused the part (#30). */
  details?: string[];
  name?: string;
  massKg?: number;
  triangles?: number;
  /** Things the person should know about an accepted file (e.g. how angles were read). */
  notes?: string[];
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

export const ANGLES_NOTE =
  "Angles in a whole MuJoCo model are read the way MuJoCo reads them (degrees, unless the model has <compiler angle=\"radian\"/>) and saved in the ingredient in radians.";

interface Parsed {
  command: string;
  files: string[];
  flags: Map<string, string | true>;
}

/** Which options each command takes; anything else is a usage mistake rather than silently ignored. */
const OPTIONS: Record<string, { values: string[]; switches: string[] }> = {
  check: { values: [], switches: ["--json"] },
  pack: { values: ["--card", "--out"], switches: ["--json", "--force"] },
  card: { values: [], switches: ["--mjcf"] },
  help: { values: [], switches: [] },
};

function parseArgs(argv: string[]): Parsed | string {
  const [command = "", ...rest] = argv;
  const files: string[] = [];
  const flags = new Map<string, string | true>();
  const allowed = OPTIONS[command];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a === "--help" || a === "-h") {
      flags.set("--help", true);
      continue;
    }
    if (!a.startsWith("--")) {
      files.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    const name = eq > 0 ? a.slice(0, eq) : a;
    if (!allowed) return `Unknown command "${command}".`;
    if (allowed.values.includes(name)) {
      const v = eq > 0 ? a.slice(eq + 1) : rest[++i];
      if (!v || v.startsWith("--")) return `${name} needs a file name after it.`;
      flags.set(name, v);
    } else if (allowed.switches.includes(name) && eq < 0) flags.set(name, true);
    else return `${command} doesn't take the option ${name}.`;
  }
  return { command, files, flags };
}

function summary(file: string, v: ValidIngredient): CheckResult {
  const r: CheckResult = { file, ok: true, reasons: [], name: v.pkg.card.name, massKg: round(v.drop.mass) };
  if (v.prepared.mesh) r.triangles = v.prepared.mesh.triangles;
  return r;
}

function refusal(file: string, v: { reasons: string[]; details?: string[] }): CheckResult {
  return v.details?.length ? { file, ok: false, reasons: v.reasons, details: v.details } : { file, ok: false, reasons: v.reasons };
}

const round = (x: number) => Number(x.toPrecision(4));

/**
 * Reasons and names can quote the file being checked: drop control characters (C0 including
 * newlines, DEL, C1) so a hostile file can't send escape sequences to the terminal (clear it,
 * retitle it) or forge an extra "OK" line.
 */
export const terminalSafe = (text: string): string => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, "");

function describe(r: CheckResult, io: CliIo): void {
  if (r.ok) {
    const parts = [`${r.massKg} kg`];
    if (r.triangles !== undefined) parts.push(`${r.triangles} triangles`);
    parts.push("stable in the drop test");
    io.out(`OK ${terminalSafe(r.file)}: "${terminalSafe(r.name ?? "")}" passed every check.\n   ${parts.join(", ")}.`);
    for (const n of r.notes ?? []) io.out(`   Note: ${terminalSafe(n)}`);
  } else {
    io.out(`REFUSED ${terminalSafe(r.file)}:\n${r.reasons.map((why, i) => `   ${i + 1}. ${terminalSafe(why)}`).join("\n")}`);
    for (const d of r.details ?? []) io.out(`   The physics engine said: ${terminalSafe(d)}`);
  }
}

function read(io: CliIo, path: string): Uint8Array | string {
  try {
    return io.readFile(path);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "ENOENT") return `There's no file called ${path}.`;
    if (code === "EISDIR") return `${path} is a folder, not a file.`;
    return `Can't read ${path} (${code ?? (e as Error).message}).`;
  }
}

/** Run one command. Returns the process exit code. */
export async function runIngredientCli(argv: string[], io: CliIo): Promise<number> {
  const json = argv.includes("--json");
  /** A usage mistake: say what's wrong and how to use the checker. */
  const usage = (why: string) => {
    if (json) io.out(JSON.stringify({ ok: false, error: why }, null, 2));
    io.err(`${why}\n\n${USAGE}`);
    return EXIT_USAGE;
  };
  /** A file problem (missing, unreadable, unwritable): just the sentence. */
  const fileProblem = (why: string) => {
    if (json) io.out(JSON.stringify({ ok: false, error: why }, null, 2));
    io.err(why);
    return EXIT_USAGE;
  };
  const report = (results: CheckResult[]) => {
    const ok = results.every((r) => r.ok);
    if (json) io.out(JSON.stringify({ ok, results }, null, 2));
    else for (const r of results) describe(r, io);
    return ok;
  };

  const parsed = parseArgs(argv);
  if (typeof parsed === "string") return usage(parsed);
  const { command, files, flags } = parsed;
  if (command === "help" || command === "--help" || command === "-h" || flags.has("--help")) {
    io.out(USAGE);
    return EXIT_OK;
  }

  if (command === "card") {
    if (files.length) return usage("card takes no file names.");
    io.out(JSON.stringify(starterCard(flags.has("--mjcf") ? "mjcf" : "stl"), null, 2));
    return EXIT_OK;
  }

  if (command === "check") {
    if (!files.length) return usage("check needs at least one ingredient file.");
    const results: CheckResult[] = [];
    let unreadable = false;
    let mj: Mujoco | null = null;
    for (const file of files) {
      const bytes = read(io, file);
      if (typeof bytes === "string") {
        // Keep going: one missing file shouldn't hide the other files' results.
        unreadable = true;
        results.push({ file, ok: false, reasons: [bytes] });
        continue;
      }
      mj ??= await io.engine();
      const v = validateIngredient(mj, bytes);
      results.push(v.ok ? summary(file, v.value) : refusal(file, v));
    }
    const ok = report(results);
    return ok ? EXIT_OK : unreadable ? EXIT_USAGE : EXIT_REFUSED;
  }

  if (command === "pack") {
    if (files.length !== 1) return usage("pack needs exactly one model file (.stl, .xml or .mjz).");
    const model = files[0]!;
    const cardPath = flags.get("--card");
    if (typeof cardPath !== "string") return usage("pack needs a card: --card <card.json> (paya-ingredient card prints a starter).");
    const kind = kindFromName(model);
    if (kind.ok && kind.value === "ingredient") return usage(`${model} looks like an ingredient file already: use "check" to check it.`);
    const out = (flags.get("--out") as string | undefined) ?? join(dirname(model), `${basename(model, extname(model))}.ingredient.json`);
    const replace = flags.has("--force");
    if (io.exists(out) && !replace) return fileProblem(`${out} already exists. Pick another name with --out, or add --force to replace it.`);

    const modelBytes = read(io, model);
    if (typeof modelBytes === "string") return fileProblem(modelBytes);
    const cardBytes = read(io, cardPath);
    if (typeof cardBytes === "string") return fileProblem(cardBytes);
    let card: unknown;
    try {
      card = JSON.parse(new TextDecoder().decode(cardBytes));
    } catch {
      return fileProblem(`${cardPath} isn't readable JSON.`);
    }
    if (typeof card !== "object" || card === null || Array.isArray(card)) return fileProblem(`${cardPath} should hold one JSON object (the card).`);

    // A refusal names the model: the output file is never written.
    const shape = await readModelFile(model, modelBytes);
    if (!shape.ok) {
      report([{ file: model, ok: false, reasons: shape.reasons }]);
      return EXIT_REFUSED;
    }
    const pkg: IngredientPackage = packageFromModel(shape.value, card as IngredientCard);
    const text = `${JSON.stringify(pkg, null, 2)}\n`;
    const v = validateIngredient(await io.engine(), text);
    if (!v.ok) {
      report([refusal(model, v)]);
      return EXIT_REFUSED;
    }
    try {
      io.writeFile(out, text, replace);
    } catch (e) {
      const code = (e as { code?: string }).code;
      return fileProblem(code === "EEXIST" ? `${out} already exists. Pick another name with --out, or add --force to replace it.` : `Can't write ${out} (${code ?? (e as Error).message}).`);
    }
    const r = summary(out, v.value);
    // A whole model's angles follow MuJoCo's rules, not the ingredient's: say so, since it changes the numbers.
    if (pkg.shape.kind === "mjcf") r.notes = [ANGLES_NOTE];
    report([r]);
    if (!json) io.out(`Wrote ${out}. In Paya Sim, add it with "Open file" or by dropping it on the page; it then shows under "My ingredients" in Build.`);
    return EXIT_OK;
  }

  return usage(command ? `Unknown command "${command}".` : "Say what to do: check, pack or card.");
}
