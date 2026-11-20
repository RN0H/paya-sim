/**
 * "My ingredients" (A9): the user's own parts, kept only in this browser.
 *
 * Pure logic (no DOM, no IndexedDB): turning an imported file into a stored
 * ingredient through the A3 gate, the plain-language messages, and a store
 * interface with an in-memory version. The browser's IndexedDB store is in
 * ./ingredientDb.ts; the panel is ./myIngredients.ts.
 */
import { MAX_PACKAGE_BYTES, type Checked, type ValidIngredient } from "../robot/ingredient";
import { sha256Hex } from "../share/hash";

/** Most ingredients kept in one browser (keeps the list and storage small). */
export const MAX_MY_INGREDIENTS = 50;

/** One imported ingredient, as stored. */
export interface StoredIngredient {
  /** SHA-256 of the package file's bytes: the same file is the same ingredient. */
  id: string;
  name: string;
  kind: "stl" | "mjcf";
  license: string;
  /** Total mass from the physics check (kg). */
  mass: number;
  /** Material name, when the card gives one. */
  material?: string;
  /** The package file itself (the JSON text), so it can be checked again before use. */
  text: string;
  /** When it was added (ms since 1970); the list shows newest first. */
  addedAt: number;
  /** Where its maker published it (checked to be this exact file), once shared. Recipes that use it then carry this link. */
  url?: string;
}

/** Where ingredients are kept. Every method resolves (never rejects): failures are reported as values. */
export interface IngredientStore {
  /** Whether ingredients survive a reload (false when the browser won't keep them). */
  readonly lasting: boolean;
  list(): Promise<StoredIngredient[]>;
  /** Returns false if it couldn't be saved. */
  put(item: StoredIngredient): Promise<boolean>;
  remove(id: string): Promise<boolean>;
}

/** A store that lives only as long as the page (also the fallback when IndexedDB is unavailable). */
export function memoryStore(lasting = false): IngredientStore {
  const items = new Map<string, StoredIngredient>();
  return {
    lasting,
    list: async () => sortNewestFirst([...items.values()]),
    put: async (item) => (items.set(item.id, { ...item }), true),
    remove: async (id) => items.delete(id),
  };
}

export const sortNewestFirst = (items: StoredIngredient[]): StoredIngredient[] =>
  [...items].sort((a, b) => b.addedAt - a.addedAt || a.name.localeCompare(b.name));

export type ImportResult = { ok: true; item: StoredIngredient } | { ok: false; message: string };

/**
 * Check a file the user picked and, if it passes the gate, make the
 * ingredient to store. `validate` is the A3 gate (`validateIngredient`
 * bound to the physics engine). `have` is what's already stored.
 */
export function importIngredient(
  fileName: string,
  bytes: Uint8Array,
  validate: (bytes: Uint8Array) => Checked<ValidIngredient>,
  have: readonly StoredIngredient[],
  now: number,
): ImportResult {
  const shown = shortName(fileName);
  if (bytes.length > MAX_PACKAGE_BYTES) {
    return refused(shown, [`It's too big (${(bytes.length / 1e6).toFixed(1)} MB; the limit is ${(MAX_PACKAGE_BYTES / 1e6).toFixed(1)} MB). Try a simpler mesh.`]);
  }
  const id = sha256Hex(bytes);
  const same = have.find((h) => h.id === id);
  if (same) return { ok: false, message: `You already have "${same.name}" in My ingredients.` };
  if (have.length >= MAX_MY_INGREDIENTS) {
    return { ok: false, message: `My ingredients is full (${MAX_MY_INGREDIENTS} parts). Remove one you don't need, then add this again.` };
  }
  const checked = validate(bytes);
  if (!checked.ok) return refused(shown, checked.reasons);
  const { card } = checked.value.pkg;
  const item: StoredIngredient = {
    id,
    name: card.name,
    kind: checked.value.pkg.shape.kind,
    license: card.license,
    mass: checked.value.drop.mass,
    text: new TextDecoder().decode(bytes),
    addedAt: now,
  };
  if (card.material) item.material = card.material;
  return { ok: true, item };
}

function refused(fileName: string, reasons: string[]): ImportResult {
  // The first reason is the one to fix first; more can follow once it's fixed.
  const first = reasons[0] ?? "It isn't a valid ingredient.";
  const more = reasons.length > 1 ? ` (and ${reasons.length - 1} more thing${reasons.length > 2 ? "s" : ""} to fix)` : "";
  return { ok: false, message: `Couldn't add "${fileName}". ${first}${more}` };
}

/** File names come from the user's device: keep them short and printable in messages. */
export function shortName(name: string): string {
  const clean = name.replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, "").trim() || "the file";
  return clean.length > 40 ? `${clean.slice(0, 37)}…` : clean;
}

/** A plain one-line description: "3D model · rubber · 120 g · License: CC0-1.0". */
export function describeIngredient(item: StoredIngredient): string {
  const parts = [item.kind === "stl" ? "3D model" : "Simple shapes", item.material ?? "custom mass", formatMass(item.mass), `License: ${item.license}`];
  return parts.join(" · ");
}

export function formatMass(kg: number): string {
  if (kg < 1) return `${Math.max(1, Math.round(kg * 1000))} g`;
  return `${Number(kg.toPrecision(3))} kg`;
}

/** Whether a dropped or picked file should go to My ingredients rather than open as a robot model. */
export function looksLikeIngredientFile(name: string, firstText: string): boolean {
  if (/\.json$/i.test(name)) return true;
  return /^\s*\{/.test(firstText);
}

/**
 * Why a recipe whose robot carries the user's own (private) ingredients
 * can't be shared yet. `names` are the quoted ingredient names.
 */
export function privateIngredientsMessage(names: readonly string[]): string {
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]!}`;
  const it = names.length === 1 ? "it" : "them";
  return (
    `Share the ingredient first. Your robot uses ${list} from My ingredients, which ${names.length === 1 ? "is" : "are"} only in this browser, ` +
    `so a link would break for whoever opens it. To share ${it}, open Build and tap “Share” next to ${it} in My ingredients. Or, to share this recipe without ${it}, take ${it} off your robot in Build (“On your robot”).`
  );
}
