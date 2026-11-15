import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AA_TEXT, AA_UI, contrastRatio, parseHex, parseTokens, stripComments, TEXT_PAIRS, UI_PAIRS } from "../../src/ui/theme";

const SRC = join(__dirname, "../../src");
const tokensCss = readFileSync(join(SRC, "ui/tokens.css"), "utf8");
const tokens = parseTokens(tokensCss);
const SCHEMES = ["light", "dark"] as const;

/** Every CSS file in src/ except the tokens themselves. */
function otherCss(): Array<{ file: string; css: string }> {
  const out: Array<{ file: string; css: string }> = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".css") && e.name !== "tokens.css") out.push({ file: p, css: stripComments(readFileSync(p, "utf8")) });
    }
  };
  walk(SRC);
  return out;
}

/** Flat list of rules: selector + declarations (good enough for our plain CSS). */
function rules(css: string): Array<{ selector: string; body: string }> {
  const out: Array<{ selector: string; body: string }> = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({ selector: (m[1] ?? "").trim(), body: m[2] ?? "" });
  return out;
}

describe("contrast maths", () => {
  it("matches WCAG reference values", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    // #767676 on white is the classic "just passes AA" grey (4.54:1).
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
    expect(contrastRatio("#fff", "#777")).toBeCloseTo(contrastRatio("#777777", "#ffffff"), 10);
  });

  it("rejects colours it can't read", () => {
    expect(parseHex("red")).toBeNull();
    expect(parseHex("#12345")).toBeNull();
    expect(() => contrastRatio("rgb(0 0 0)", "#fff")).toThrow();
  });
});

describe("design tokens", () => {
  it("define light and dark values for every colour", () => {
    const light = Object.keys(tokens.light).filter((k) => k.startsWith("--color-"));
    expect(light.length).toBeGreaterThan(15);
    const darkOnly = parseTokens(tokensCss.replace(/:root\s*\{[\s\S]*?\n\}/, ":root {}"));
    for (const name of light) {
      expect(parseHex(tokens.light[name]!), `${name} (light) is a hex colour`).not.toBeNull();
      expect(darkOnly.dark[name], `${name} has a dark value`).toBeDefined();
      expect(parseHex(tokens.dark[name]!), `${name} (dark) is a hex colour`).not.toBeNull();
    }
  });

  for (const scheme of SCHEMES) {
    it(`every text colour pair meets AA (${scheme})`, () => {
      const t = tokens[scheme];
      for (const [fg, bg] of TEXT_PAIRS) {
        const ratio = contrastRatio(t[fg]!, t[bg]!);
        expect(ratio, `${fg} on ${bg} (${scheme}): ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(AA_TEXT);
      }
    });

    it(`the focus ring and accents stand out from every surface (${scheme})`, () => {
      const t = tokens[scheme];
      for (const [fg, bg] of UI_PAIRS) {
        const ratio = contrastRatio(t[fg]!, t[bg]!);
        expect(ratio, `${fg} on ${bg} (${scheme}): ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(AA_UI);
      }
    });
  }
});

describe("the stylesheets use the tokens", () => {
  const sheets = otherCss();

  it("found the stylesheets", () => {
    expect(sheets.map((s) => s.file).some((f) => f.endsWith("style.css"))).toBe(true);
  });

  it("have no raw colours outside tokens.css", () => {
    for (const { file, css } of sheets) {
      const raw = css.match(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(\s*\d/gi) ?? [];
      expect(raw, `raw colours in ${file}`).toEqual([]);
    }
  });

  it("only use tokens that exist", () => {
    for (const { file, css } of sheets) {
      for (const m of css.matchAll(/var\((--[\w-]+)/g)) {
        expect(tokens.light[m[1]!], `${m[1]} in ${file}`).toBeDefined();
      }
    }
  });

  it("only put text colours on backgrounds that were checked for contrast", () => {
    const checkedFg = new Set(TEXT_PAIRS.map(([fg]) => fg));
    const checked = new Set(TEXT_PAIRS.map(([fg, bg]) => `${fg} on ${bg}`));
    for (const { css } of sheets) {
      for (const { selector, body } of rules(css)) {
        const fg = /(?:^|;|\s)color:\s*var\((--color-[\w-]+)\)/.exec(body)?.[1];
        const bg = /background(?:-color)?:\s*var\((--color-[\w-]+)\)/.exec(body)?.[1];
        if (fg) expect(checkedFg.has(fg), `${selector}: text colour ${fg} isn't in TEXT_PAIRS`).toBe(true);
        if (fg && bg) expect(checked.has(`${fg} on ${bg}`), `${selector}: ${fg} on ${bg} isn't in TEXT_PAIRS`).toBe(true);
      }
    }
  });
});
