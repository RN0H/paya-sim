/**
 * Plain words for the physics engine's own refusals of a part (#30).
 *
 * When MuJoCo won't build an ingredient, its message names internals
 * ("mjMINVAL", "Element name 'ingredient', id 1, line 7"). People see a plain
 * sentence instead; the engine's own words are kept separately as a detail for
 * makers (`npm run ingredient -- check` prints them under the reason).
 *
 * Pure: no DOM, no Three.js, no engine handles. A part's own names can appear
 * in the engine's message; at worst they pick a different plain sentence, and
 * they never reach the plain sentence itself.
 */

export interface PartCompileProblem {
  /** One plain sentence for the person (no engine internals). */
  plain: string;
  /** The engine's own words, tidied, for makers who need them. Never shown by default. */
  engine: string;
}

/** Longest engine message kept as a detail (a hostile part can't flood the checker's output). */
export const MAX_ENGINE_DETAIL_CHARS = 300;

const PLAIN_FALLBACK = "The simulator couldn't build this part from its shape. Check its sizes and values.";

/** Known refusals, most specific first. Patterns match MuJoCo 3.17.0's wording. */
const KNOWN: readonly (readonly [RegExp, string])[] = [
  [/must be larger than mjMINVAL/i, "The part is too small or too light to simulate. Make it bigger or give it a mass."],
  [/inertia must satisfy/i, "The part's weight is spread in a way that isn't physically possible. Check its inertia values."],
  [/mass, inertia or density are negative|negative (mass|inertia|density)/i, "The part has a negative weight or density. Use values above zero."],
  [/size \d+ must be positive|size(s)? (is |are )?too small|zero[- ]size/i, "One of the part's shapes has a size of zero or less. Every size must be above zero."],
  [/fromto points too close/i, "One of the part's shapes starts and ends at the same point. Move its two ends apart."],
  [/fromto requires/i, "Only boxes, capsules, cylinders and ellipsoids can be placed between two points (\"fromto\"). Use \"size\" and \"pos\" for this shape."],
  [/repeated name/i, "Two pieces of the part have the same name. Give each one its own name."],
  [/does not have enough data|has too much data|bad format|attribute .* (missing|invalid)/i, "One of the part's values has the wrong number of numbers (for example, a colour needs four)."],
  [/mesh volume is too small|mesh.*too small/i, "The part's mesh is too thin to simulate. Give it some thickness."],
  [/inconsistent orientation|faces .* orientation/i, "The part's mesh has faces turned the wrong way. Re-export it from your 3D tool as a closed, solid shape."],
  [/XML_ERROR|XML parse error|XML Error/i, "The part's shape description isn't valid. Check it for a typo."],
];

/** Map an engine refusal to a plain sentence, keeping the engine's own words as a detail. */
export function partCompileProblem(err: unknown): PartCompileProblem {
  // The engine's messages are short; a cap keeps the patterns cheap whatever comes in.
  const raw = (err instanceof Error ? err.message : String(err)).slice(0, 4 * MAX_ENGINE_DETAIL_CHARS);
  const tidied = raw.replace(/^(\s*(MuJoCo Error|Loading error|Error)\s*:\s*)+/i, "").replace(/\s+/g, " ").trim();
  // Drop control and direction-mark characters a part's names could carry into the message.
  // The engine's "Element …, line N" points into the test scene the gate builds around the part, not
  // into the maker's file, so it's dropped rather than sending them to a line that isn't theirs.
  const engine = tidied
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s*Element\s+(name\s+'[^']*',\s*id\s+\d+|'[^']*'),\s*line\s+\d+\s*$/i, "")
    .trim()
    .slice(0, MAX_ENGINE_DETAIL_CHARS);
  for (const [pattern, plain] of KNOWN) if (pattern.test(raw)) return { plain, engine };
  return { plain: PLAIN_FALLBACK, engine };
}
