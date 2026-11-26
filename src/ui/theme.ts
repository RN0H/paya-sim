/**
 * Design-token helpers (pure: no DOM, so they're unit-tested in Node).
 *
 * The tokens themselves live in `tokens.css` as CSS custom properties, the
 * one place they're defined. This module knows which colour pairs are used
 * for text, and how to check them against WCAG 2.2 AA.
 */

export type Scheme = "light" | "dark";
export type TokenMap = Record<string, string>;

/**
 * Every foreground/background pair the UI uses for text or icons. Both
 * schemes must meet AA for normal text (4.5:1) on all of them.
 */
export const TEXT_PAIRS: ReadonlyArray<readonly [fg: string, bg: string]> = [
  ["--color-ink", "--color-bg"],
  ["--color-ink", "--color-surface"],
  ["--color-ink", "--color-surface-2"],
  ["--color-ink", "--color-accent-soft"],
  ["--color-muted", "--color-bg"],
  ["--color-muted", "--color-surface"],
  ["--color-muted", "--color-surface-2"],
  ["--color-muted", "--color-accent-soft"],
  ["--color-on-accent", "--color-accent"],
  ["--color-on-accent", "--color-accent-hover"],
  ["--color-accent", "--color-surface"],
  ["--color-link", "--color-surface"],
  ["--color-link", "--color-accent-soft"],
  ["--color-danger", "--color-surface"],
  ["--color-danger", "--color-danger-soft"],
  ["--color-ink", "--color-danger-soft"], // the load error's second line
  ["--color-success", "--color-success-soft"],
  ["--color-code-ink", "--color-code-bg"],
  ["--color-bg", "--color-ink"], // toasts
  ["--color-blocks-ink", "--color-blocks-bg"],
  ["--color-blocks-ink", "--color-blocks-toolbox"], // the blocks' categories
  ["--color-blocks-ink", "--color-blocks-flyout"],
];

/** Non-text pairs that must reach 3:1 (WCAG 1.4.11): the focus ring on every surface. */
export const UI_PAIRS: ReadonlyArray<readonly [fg: string, bg: string]> = [
  ["--color-focus", "--color-bg"],
  ["--color-blocks-scrollbar", "--color-blocks-bg"],
  ["--color-blocks-scrollbar", "--color-blocks-flyout"],
  ["--color-focus", "--color-surface"],
  ["--color-focus", "--color-surface-2"],
  ["--color-focus", "--color-accent-soft"],
  ["--color-focus", "--color-danger-soft"],
  ["--color-focus", "--color-success-soft"],
  ["--color-focus", "--color-scene"], // controls over the 3D view
  ["--color-accent", "--color-surface"],
  // Field and switch borders are their only outline.
  ["--color-line-strong", "--color-surface"],
  ["--color-line-strong", "--color-surface-2"],
];

export const AA_TEXT = 4.5;
export const AA_UI = 3;

function declarations(block: string): TokenMap {
  const out: TokenMap = {};
  for (const [, name, value] of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) if (name && value) out[name] = value.trim();
  return out;
}

/** Find the body of the first `selector { … }` block after `from`, braces balanced. */
function blockAfter(css: string, from: number): string | null {
  const open = css.indexOf("{", from);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  return null;
}

/** Strip comments (they may contain braces or colons). */
export function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/**
 * Read the light and dark token sets from tokens.css: light is the top-level
 * `:root`, dark is `:root` inside `@media (prefers-color-scheme: dark)`
 * layered over light.
 */
export function parseTokens(source: string): Record<Scheme, TokenMap> {
  const css = stripComments(source);
  const darkAt = css.search(/@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/);
  const lightAt = css.search(/(^|\})\s*:root\s*\{/);
  const light = declarations(blockAfter(css, lightAt < 0 ? 0 : lightAt) ?? "");
  let dark: TokenMap = {};
  if (darkAt >= 0) {
    const media = blockAfter(css, darkAt) ?? "";
    dark = declarations(blockAfter(media, media.indexOf(":root")) ?? "");
  }
  return { light, dark: { ...light, ...dark } };
}

/** `#rgb` or `#rrggbb` → [r, g, b] in 0…255; null for anything else. */
export function parseHex(color: string): [number, number, number] | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1];
  if (!hex) return null;
  const h = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance. */
export function luminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two `#hex` colours (1…21). */
export function contrastRatio(a: string, b: string): number {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) throw new Error(`not a hex colour: ${ca ? b : a}`);
  const la = luminance(ca);
  const lb = luminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
