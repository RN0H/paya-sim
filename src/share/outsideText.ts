/**
 * Text that comes from outside (a share link, a downloaded brain file),
 * shown in words that can't pass for Paya Sim's own (critic #53).
 *
 * A link's author writes a license and a robot name. Both used to reach the
 * screen as written, so a link could make Details say "License: MIT.
 * Checked on this device: the score matches exactly." or headline
 * `Remixed from "Paya official ✓ verified"`, next to where the real
 * "✓ Verified on this device" verdict appears.
 *
 * - A license is shown as written only when it is an SPDX license
 *   expression made of well-known ids (`MIT`, `CC-BY-4.0`,
 *   `BSD-3-Clause AND Apache-2.0`, `GPL-2.0-or-later WITH
 *   Classpath-exception-2.0`). Any other id could be a sentence in disguise
 *   (`Score-confirmed-on-your-phone`), so a `LicenseRef-…` reads "a custom
 *   license" and anything else "a license name we don't recognise"; the
 *   file's source link (one tap away in Details) still says what it really
 *   is. Links are never refused for this, so older links keep opening.
 * - A name loses check-mark symbols (✓ ✔ ☑ ✅ √ …), the badge the verdict
 *   uses, and invisible characters. A name that still uses the verdict's
 *   words ("verified", "checked", "this device") isn't shown at all:
 *   "Untitled robot" (or "Untitled brain") takes its place.
 *
 * Pure: no DOM.
 */

/** What Details says for a license that isn't a well-known license name. */
export const UNKNOWN_LICENSE = "a license name we don't recognise";
/** What it says for a `LicenseRef-…` (a license its maker wrote themselves). */
export const CUSTOM_LICENSE = "a custom license";

/**
 * Well-known SPDX license ids, shown as written. Short on purpose: an id
 * missing here is shown as `UNKNOWN_LICENSE`, never refused.
 */
const KNOWN_LICENSES = new Set(
  [
    "0BSD", "AFL-3.0", "AGPL-3.0", "AGPL-3.0-only", "AGPL-3.0-or-later", "Apache-1.1", "Apache-2.0", "Artistic-2.0",
    "BSD-1-Clause", "BSD-2-Clause", "BSD-2-Clause-Patent", "BSD-3-Clause", "BSD-3-Clause-Clear", "BSD-4-Clause", "BSL-1.0",
    "CC-BY-1.0", "CC-BY-2.0", "CC-BY-2.5", "CC-BY-3.0", "CC-BY-4.0", "CC-BY-NC-4.0", "CC-BY-NC-SA-4.0", "CC-BY-ND-4.0",
    "CC-BY-NC-ND-4.0", "CC-BY-SA-3.0", "CC-BY-SA-4.0", "CC0-1.0", "CDDL-1.0", "CECILL-2.1", "EPL-1.0", "EPL-2.0",
    "EUPL-1.2", "GPL-2.0", "GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0", "GPL-3.0-only", "GPL-3.0-or-later", "ISC",
    "LGPL-2.0", "LGPL-2.1", "LGPL-2.1-only", "LGPL-2.1-or-later", "LGPL-3.0", "LGPL-3.0-only", "LGPL-3.0-or-later",
    "MIT", "MIT-0", "MPL-1.1", "MPL-2.0", "MS-PL", "NCSA", "ODbL-1.0", "OFL-1.1", "OpenRAIL", "OpenRAIL-M", "PDDL-1.0",
    "PSF-2.0", "Python-2.0", "Unlicense", "UPL-1.0", "W3C", "WTFPL", "Zlib", "ZPL-2.1",
    "bigscience-openrail-m", "creativeml-openrail-m", "llama2", "llama3", "gemma",
  ].map((id) => id.toLowerCase()),
);
const KNOWN_EXCEPTIONS = new Set(["classpath-exception-2.0", "llvm-exception", "gcc-exception-3.1", "autoconf-exception-3.0", "openjdk-assembly-exception-1.0"]);

/** One SPDX license or exception id, optionally `LicenseRef-` / `DocumentRef-…:LicenseRef-`, with an optional trailing `+`. */
const ID = /^(?:DocumentRef-[A-Za-z0-9.-]+:)?[A-Za-z0-9][A-Za-z0-9.-]*\+?$/;
const MAX_ID = 64;
const isRef = (id: string) => /^(?:DocumentRef-[A-Za-z0-9.-]+:)?LicenseRef-/i.test(id);

/** The ids an SPDX-shaped expression uses, or null when `text` isn't one. */
function expressionIds(text: string): { licenses: string[]; exceptions: string[] } | null {
  const tokens = text.match(/\(|\)|[^\s()]+/g);
  if (!tokens) return null;
  const licenses: string[] = [];
  const exceptions: string[] = [];
  let i = 0;
  const isOp = (t: string | undefined, ...ops: string[]) => t !== undefined && ops.includes(t.toUpperCase());
  const id = (t: string | undefined) => t !== undefined && t.length <= MAX_ID && ID.test(t) && !isOp(t, "AND", "OR", "WITH");
  // term := id [WITH id] | "(" expr ")"
  const term = (depth: number): boolean => {
    const t = tokens[i];
    if (t === "(") {
      if (depth >= 8) return false;
      i++;
      if (!expr(depth + 1) || tokens[i] !== ")") return false;
      i++;
      return true;
    }
    if (!id(t)) return false;
    licenses.push(t!);
    i++;
    if (isOp(tokens[i], "WITH")) {
      i++;
      if (!id(tokens[i]) || tokens[i]!.endsWith("+")) return false;
      exceptions.push(tokens[i]!);
      i++;
    }
    return true;
  };
  // expr := term ((AND | OR) term)*
  const expr = (depth: number): boolean => {
    if (!term(depth)) return false;
    while (isOp(tokens[i], "AND", "OR")) {
      i++;
      if (!term(depth)) return false;
    }
    return true;
  };
  return expr(0) && i === tokens.length ? { licenses, exceptions } : null;
}

/**
 * True when `text` is an SPDX license expression in shape: ids joined by
 * `AND` / `OR`, an optional `WITH <exception>` after an id, and balanced
 * parentheses. Shape only: `licenseLabel()` decides what is shown.
 */
export function isLicenseExpression(text: string): boolean {
  return expressionIds(text) !== null;
}

/**
 * A license as Details and the brain panel show it: as written when every
 * id in it is a well-known license, `CUSTOM_LICENSE` when it is the
 * maker's own (`LicenseRef-…`), otherwise `UNKNOWN_LICENSE`.
 */
export function licenseLabel(license: string): string {
  const text = license.trim();
  const ids = expressionIds(text);
  if (!ids) return UNKNOWN_LICENSE;
  const known = (id: string) => KNOWN_LICENSES.has(id.replace(/\+$/, "").toLowerCase());
  if (ids.licenses.every(known) && ids.exceptions.every((e) => KNOWN_EXCEPTIONS.has(e.toLowerCase()))) return text;
  if (ids.licenses.length === 1 && ids.exceptions.length === 0 && isRef(ids.licenses[0]!)) return CUSTOM_LICENSE;
  return UNKNOWN_LICENSE;
}

/** Check marks, ballot boxes with a check and the square-root sign, with an optional emoji variation selector. */
const CHECK_MARKS = /[\u221A\u237B\u2611\u2705\u2713\u2714\u{10102}\u{1F5F8}\u{1F5F9}\u{1FBB1}\u{2BBD}\u{2BBE}\u{2BBF}][\uFE0E\uFE0F]?/gu;
/** Invisible characters that could hide a word from the check below (zero-width spaces and joiners, soft hyphen, word joiner, BOM). */
const INVISIBLE = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;
/** Direction controls (embeddings, overrides, isolates, marks): "‮deifirev" would be drawn as "verified". */
const DIRECTION = /[\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C]/g;
/** Characters drawn as blank space (fillers, Braille blank) and punctuation that could split a word for the check. */
const BLANKS = /[\s\u2800\u3164\uFFA0\u115F\u1160.·•\-_'*]/g;
/** The verdict's own words. */
const VERDICT_WORDS = /verif|checked|check(?:s|ing)?(?:it)?on|thisdevice|thisphone|yourphone|confirmed|matchesexactly/i;

/**
 * The form of a name the verdict-word check reads: look-alike letters
 * folded to plain ones (maths bold, full-width: NFKD), accents and other
 * combining marks removed, and every invisible format character dropped.
 */
function checkedForm(name: string): string {
  const plain = name.normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu, "").replace(INVISIBLE, "").replace(BLANKS, "");
  return Array.from(plain, (c) => LOOK_ALIKES[c] ?? c).join("");
}

/**
 * Letters from other scripts that look like the Latin ones in the verdict's
 * words (Cyrillic, Greek, Lisu, small capitals, dotless i), folded for the check
 * only: a name in Russian or Greek is still shown as written.
 */
const LOOK_ALIKES: Readonly<Record<string, string>> = Object.fromEntries(
  (
    [
      ["a", "аɑα"], ["c", "сϲ"], ["d", "ԁ"], ["e", "еєεᴇ"], ["f", "ϝ"], ["h", "һ"], ["i", "іıιɩꓲӏ"], ["j", "ј"],
      ["k", "κк"], ["m", "м"], ["n", "ոп"], ["o", "оοσ"], ["p", "рρ"], ["r", "гᴦꓣ"], ["s", "ѕ"], ["t", "т"],
      ["u", "υս"], ["v", "νѵꓦ"], ["x", "хχ"], ["y", "уγ"],
      ["A", "АΑꓮ"], ["C", "СϹꓚ"], ["D", "ꓓ"], ["E", "ЕΕꓰ"], ["H", "НΗꓧ"], ["I", "ІΙꓲ"], ["K", "КΚꓗ"],
      ["M", "МΜꓟ"], ["O", "ОΟꓳ"], ["P", "РΡꓑ"], ["T", "ТΤꓔ"], ["V", "ѴꓦⅤ"], ["X", "ХΧꓫ"], ["Y", "ҮΥꓬ"],
    ] as const
  ).flatMap(([latin, alikes]) => Array.from(alikes, (c) => [c, latin] as const)),
);

/**
 * A name from outside (a shared robot, a downloaded brain) as Paya Sim
 * shows it: without check marks or invisible characters, and replaced by
 * `fallback` when it uses the verdict's words.
 */
export function sharedName(name: string, fallback = "Untitled robot"): string {
  const shown = name.replace(CHECK_MARKS, "").replace(/[\u00AD\u200B\u2060\uFEFF]/g, "").replace(DIRECTION, "").replace(/\s{2,}/g, " ").trim();
  // Joiners stay in what's shown (emoji like 👩‍🚀 use them), but not in what's checked.
  return checkedForm(shown) === "" || VERDICT_WORDS.test(checkedForm(shown)) ? fallback : shown;
}

/** What a part from a link is called when its name can't be shown (#187). */
export const UNTITLED_PART = "Untitled part";

/**
 * A shared part's name and attachment-point names as the app shows them
 * (#187). A part's card comes from its maker, like a link's robot name, so a
 * part that arrived with a link goes through `sharedName()`: no check marks,
 * and "Untitled part" (or "Point 2" for its second point) when it uses the
 * verdict's words. The person's own part (`fromLink` false) stays as typed.
 */
export function sharedPartWords(name: string, points: readonly string[], fromLink: boolean): { name: string; points: string[] } {
  if (!fromLink) return { name, points: [...points] };
  return { name: sharedName(name, UNTITLED_PART), points: points.map((p, i) => sharedName(p, `Point ${i + 1}`)) };
}
