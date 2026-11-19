/**
 * Issue #32: the Content-Security-Policy (src/app/csp.ts) and the blob
 * loader for program workers (src/control/sandbox.ts). Pure checks; the
 * browser behaviour is in tests/e2e/sandbox.spec.ts.
 */
import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, cspMetaTag, WORKER_POLICY } from "../../src/app/csp";
import { loaderSource, sandboxFrameDoc } from "../../src/control/sandbox";

function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split(";").map((d) => {
      const [name, ...sources] = d.trim().split(/\s+/);
      return [name!, sources];
    }),
  );
}

describe("content security policy", () => {
  for (const dev of [false, true]) {
    const d = directives(contentSecurityPolicy(dev));

    it(`scripts come only from our own site and blob workers (${dev ? "dev" : "build"})`, () => {
      expect(d.get("script-src")).toEqual(["'self'", "blob:", "'unsafe-eval'", "'wasm-unsafe-eval'"]);
      expect(d.get("default-src")).toEqual(["'self'"]);
      expect(d.get("object-src")).toEqual(["'none'"]);
      expect(d.get("base-uri")).toEqual(["'self'"]);
      for (const name of ["worker-src", "child-src"]) expect(d.get(name)).toEqual(["'self'", "blob:"]);
    });

    it(`no directive allows every host or plain http (${dev ? "dev" : "build"})`, () => {
      for (const [name, sources] of d) {
        expect(sources, name).not.toContain("*");
        expect(sources, name).not.toContain("http:");
      }
    });
  }

  it("inline scripts are never allowed; inline styles are (Blockly)", () => {
    const d = directives(contentSecurityPolicy());
    expect(d.get("script-src")).not.toContain("'unsafe-inline'");
    expect(d.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it("only the dev server may open WebSockets (live reload)", () => {
    expect(directives(contentSecurityPolicy()).get("connect-src")).not.toContain("ws:");
    expect(directives(contentSecurityPolicy(true)).get("connect-src")).toContain("ws:");
  });

  it("the meta tag has no characters that would break out of its attribute", () => {
    const tag = cspMetaTag();
    expect(tag.startsWith('<meta http-equiv="Content-Security-Policy" content="')).toBe(true);
    expect(tag.endsWith('" />')).toBe(true);
    expect(tag.split('"').length).toBe(5); // only the two attribute values are quoted
    expect(tag.slice(1, -1)).not.toMatch(/[<>]/);
  });
});

describe("program worker policy", () => {
  const worker = directives(WORKER_POLICY);
  const page = directives(contentSecurityPolicy());

  it("lets workers reach only our own site (no JSON-module or other https requests)", () => {
    expect(worker.get("connect-src")).toEqual(["'self'"]);
  });

  it("is otherwise the page's policy, so it holds on its own", () => {
    for (const [name, sources] of page) if (name !== "connect-src") expect(worker.get(name), name).toEqual(sources);
  });

  it("the sandbox frame's document carries it before anything else", () => {
    const doc = sandboxFrameDoc();
    expect(doc).toContain(`<head><meta http-equiv="Content-Security-Policy" content="${WORKER_POLICY}"></head>`);
    expect(doc).not.toMatch(/<script/i);
    expect(WORKER_POLICY).not.toContain('"');
  });
});

describe("sandboxed worker loader", () => {
  it("loads the worker script with a static import or importScripts", () => {
    expect(loaderSource("http://localhost:4173/pai-sim/assets/worker.js", "classic")).toBe('importScripts("http://localhost:4173/pai-sim/assets/worker.js");\n');
    expect(loaderSource("https://example.org/a/pyWorker.js", "module")).toBe('import "https://example.org/a/pyWorker.js";\n');
  });

  it("quotes the URL so it can't inject code", () => {
    const src = loaderSource('http://localhost/x.js?a=");self.bad=1;("', "classic");
    expect(src.split("\n")[0]).toMatch(/^importScripts\("[^"\\]*(\\.[^"\\]*)*"\);$/);
  });

  it("refuses relative URLs and non-http schemes (a blob has no base URL)", () => {
    expect(() => loaderSource("/pai-sim/assets/worker.js", "classic")).toThrow();
    expect(() => loaderSource("data:text/javascript,1", "module")).toThrow();
    expect(() => loaderSource("javascript:alert(1)", "classic")).toThrow();
  });
});
