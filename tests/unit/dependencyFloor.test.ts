/**
 * #159: `npm audit` must stay at 0 so a real advisory isn't lost in noise.
 * `npm audit` needs the network, which tests never touch (ground rule 4),
 * so this pins the fix in the lockfile instead: every installed copy of a
 * package with a known advisory must be at or above the patched version.
 * Add a row here whenever a lockfile bump fixes an advisory.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface Floor {
  name: string;
  /** Lowest patched version; anything below is affected. */
  patched: string;
  advisory: string;
}

const FLOORS: Floor[] = [
  // ws 8.0.0–8.22.2: memory exhaustion via unbounded automatic pongs. Comes in
  // through pyodide (its Node path only), so it's a lockfile-only bump.
  { name: "ws", patched: "8.22.3", advisory: "GHSA-37g9-w4hg-h9qr" },
];

interface Lock {
  packages: Record<string, { version?: string }>;
}
const LOCK = JSON.parse(readFileSync(new URL("../../package-lock.json", import.meta.url), "utf8")) as Lock;

function parse(v: string): number[] {
  const core = v.split(/[-+]/)[0] ?? "";
  return core.split(".").map((p) => Number(p));
}

/** -1 if a < b, 0 if equal, 1 if a > b (major.minor.patch only). */
function compare(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** Every installed copy of `name` in the lockfile, with its path. */
function installed(name: string): Array<{ path: string; version: string }> {
  return Object.entries(LOCK.packages)
    .filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))
    .map(([path, entry]) => ({ path, version: entry.version ?? "" }));
}

describe("dependency floors (#159)", () => {
  it("compares versions numerically", () => {
    expect(compare("8.22.1", "8.22.3")).toBe(-1);
    expect(compare("8.23.2", "8.22.3")).toBe(1);
    expect(compare("8.22.3", "8.22.3")).toBe(0);
    expect(compare("8.100.0", "8.22.3")).toBe(1);
    expect(compare("9.0.0-rc.1", "8.22.3")).toBe(1);
  });

  for (const floor of FLOORS) {
    it(`${floor.name} is at or above ${floor.patched} everywhere (${floor.advisory})`, () => {
      const copies = installed(floor.name);
      // If the package disappears from the tree, the advisory can't apply;
      // the row can then be removed.
      for (const copy of copies) {
        expect(copy.version, `${copy.path} must be a valid version`).toMatch(/^\d+\.\d+\.\d+/);
        expect(compare(copy.version, floor.patched), `${copy.path}@${copy.version} is below ${floor.patched}`).toBeGreaterThanOrEqual(0);
      }
    });
  }

  it("keeps the engine pinned at exactly 3.17.0 (alpha ground rule 6)", () => {
    const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies["@mujoco/mujoco"]).toBe("3.17.0");
    expect(installed("@mujoco/mujoco").map((c) => c.version)).toEqual(["3.17.0"]);
  });
});
