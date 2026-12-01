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
 * - A license is shown only when it is shaped like an SPDX license
 *   expression (`MIT`, `CC-BY-4.0`, `BSD-3-Clause AND Apache-2.0`,
 *   `GPL-2.0-or-later WITH Classpath-exception-2.0`, `LicenseRef-…`) and
 *   has no checking words in it. Anything else reads "a license name we
 *   don't recognise"; the file's source link (one tap away in Details) still
 *   says what it really is. Links are never refused for this, so older
 *   links with free-text licenses keep opening.
 * - A name loses check-mark symbols (✓ ✔ ☑ ✅ 🗸 …), the badge the verdict
 *   uses. The name is still the sharer's own words, in quotes.
 *
 * Pure: no DOM.
 */

/** What Details says for a license that isn't shaped like a standard license name. */
export const UNKNOWN_LICENSE = "a license name we don't recognise (see the file's source)";

/** Words a sharer's text may not carry: they belong to this device's verdicts. */
const CHECK_WORDS = /verif|check|device|exact/i;

/** One SPDX license or exception id, optionally `LicenseRef-` / `DocumentRef-…:LicenseRef-`, with an optional trailing `+`. */
const ID = /^(?:DocumentRef-[A-Za-z0-9.-]+:)?[A-Za-z0-9][A-Za-z0-9.-]*\+?$/;
const MAX_ID = 64;

/**
 * True when `text` is an SPDX license expression in shape: ids joined by
 * `AND` / `OR`, an optional `WITH <exception>` after an id, and balanced
 * parentheses. It doesn't check that the ids exist (the list changes);
 * it checks that the text is a license name and not a sentence.
 */
export function isLicenseExpression(text: string): boolean {
  const tokens = text.match(/\(|\)|[^\s()]+/g);
  if (!tokens || tokens.join("").length !== text.replace(/\s+/g, "").length) return false;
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
    i++;
    if (isOp(tokens[i], "WITH")) {
      i++;
      if (!id(tokens[i]) || tokens[i]!.endsWith("+")) return false;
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
  return expr(0) && i === tokens.length;
}

/** A license as Details and the brain panel show it: as written when it's a license name, otherwise `UNKNOWN_LICENSE`. */
export function licenseLabel(license: string): string {
  const text = license.trim();
  return isLicenseExpression(text) && !CHECK_WORDS.test(text) ? text : UNKNOWN_LICENSE;
}

/** Check marks and ballot boxes with a check, with an optional emoji variation selector. */
const CHECK_MARKS = /[☑✅✓✔\u{1F5F8}\u{1F5F9}\u{2BBD}\u{2BBE}\u{2BBF}][︎️]?/gu;

/** A shared robot's name as the remix bar shows it: without check-mark symbols, which only this device's verdict uses. */
export function sharedName(name: string): string {
  const shown = name.replace(CHECK_MARKS, "").replace(/\s{2,}/g, " ").trim();
  return shown === "" ? "Untitled robot" : shown;
}
