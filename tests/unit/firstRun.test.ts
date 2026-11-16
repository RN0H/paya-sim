/**
 * A2: the first-run experience's logic (src/ui/firstRunModel.ts): when the
 * welcome shows, what's remembered (and that broken storage never throws),
 * the tour's "change one thing" and its "see the difference" sentence, and
 * the pasted-link parser. The tour's demo drive is run for real in Node:
 * every robot moves, every change the tour offers makes a visible
 * difference, and it is stable and deterministic.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { Controller, InlineBrain } from "../../src/control/controller";
import { ROBOT_BODY } from "../../src/robot/compile";
import { TEMPLATES, templateSpec } from "../../src/robot/templates";
import { validateSpec } from "../../src/robot/spec";
import { envScene, findEnv } from "../../src/envs";
import {
  applyChoice,
  choiceOf,
  compareText,
  FIRST_RUN_KEY,
  GUIDE_PROGRAM,
  GUIDE_SECONDS,
  GUIDE_STEPS,
  markFirstRun,
  metres,
  readFirstRun,
  sameChoice,
  sharedHash,
  shouldWelcome,
  stepLabel,
  type GuideChoice,
  type StorageLike,
} from "../../src/ui/firstRunModel";

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

const throwing: StorageLike = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

describe("remembering the first run", () => {
  it("starts unknown, then remembers done or skipped", () => {
    const s = memoryStorage();
    expect(readFirstRun(s)).toBeNull();
    markFirstRun(s, "skipped");
    expect(readFirstRun(s)).toBe("skipped");
    markFirstRun(s, "done");
    expect(readFirstRun(s)).toBe("done");
    expect(s.getItem(FIRST_RUN_KEY)).toBe("done");
  });

  it("ignores values it didn't write", () => {
    const s = memoryStorage();
    s.setItem(FIRST_RUN_KEY, "maybe");
    expect(readFirstRun(s)).toBeNull();
  });

  it("never throws when storage is missing or blocked", () => {
    expect(readFirstRun(null)).toBeNull();
    expect(() => markFirstRun(null, "done")).not.toThrow();
    expect(readFirstRun(throwing)).toBeNull();
    expect(() => markFirstRun(throwing, "done")).not.toThrow();
  });
});

describe("when the welcome shows", () => {
  it("on a plain first visit (other query options don't matter)", () => {
    expect(shouldWelcome({ stored: null, hasLink: false, search: "" })).toBe(true);
    expect(shouldWelcome({ stored: null, hasLink: false, search: "?quality=low" })).toBe(true);
  });

  it("never again once finished or skipped", () => {
    expect(shouldWelcome({ stored: "done", hasLink: false, search: "" })).toBe(false);
    expect(shouldWelcome({ stored: "skipped", hasLink: false, search: "" })).toBe(false);
  });

  it("not when the address already says what to show", () => {
    expect(shouldWelcome({ stored: null, hasLink: true, search: "" })).toBe(false);
    expect(shouldWelcome({ stored: null, hasLink: false, search: "?scene=arm" })).toBe(false);
    expect(shouldWelcome({ stored: null, hasLink: false, search: "?env=maze" })).toBe(false);
  });
});

describe("the tour's steps", () => {
  it("has five steps in order, labelled for people", () => {
    expect(GUIDE_STEPS).toEqual(["pick", "move", "change", "compare", "share"]);
    expect(stepLabel("pick")).toBe("Step 1 of 5");
    expect(stepLabel("share")).toBe("Step 5 of 5");
  });
});

describe("change one thing", () => {
  it("reads and applies the two switches, keeping everything else", () => {
    for (const t of TEMPLATES) {
      const spec = templateSpec(t.id);
      const c = choiceOf(spec);
      expect(applyChoice(spec, c)).toEqual(spec);
      for (const flip of [{ ...c, bigWheels: !c.bigWheels }, { ...c, fastMotors: !c.fastMotors }]) {
        const next = applyChoice(spec, flip);
        expect(validateSpec(next).ok, `${t.id}: ${JSON.stringify(flip)}`).toBe(true);
        expect(choiceOf(next)).toEqual(flip);
        expect({ ...next, wheels: spec.wheels, motor: spec.motor }).toEqual(spec);
      }
    }
  });

  it("doesn't change the spec it was given", () => {
    const spec = templateSpec("scout");
    const before = JSON.stringify(spec);
    applyChoice(spec, { bigWheels: false, fastMotors: false });
    expect(JSON.stringify(spec)).toBe(before);
  });

  it("compares choices", () => {
    expect(sameChoice({ bigWheels: true, fastMotors: false }, { bigWheels: true, fastMotors: false })).toBe(true);
    expect(sameChoice({ bigWheels: true, fastMotors: false }, { bigWheels: false, fastMotors: false })).toBe(false);
  });
});

describe("see the difference", () => {
  const small: GuideChoice = { bigWheels: false, fastMotors: true };
  const big: GuideChoice = { bigWheels: true, fastMotors: true };

  it("says how far, before and after, and why, in plain words", () => {
    const t = compareText({ choice: small, distance: 1.04 }, { choice: big, distance: 1.66 });
    expect(t).toBe(`Before: 1.0 m in ${GUIDE_SECONDS} seconds. Now: 1.7 m. Further than before! Bigger wheels roll further with every turn.`);
    const back = compareText({ choice: big, distance: 1.66 }, { choice: small, distance: 1.04 });
    expect(back).toContain("Not as far as before.");
    expect(back).toContain("Smaller wheels");
  });

  it("explains both switches when both changed, and doesn't claim a difference it can't show", () => {
    const t = compareText({ choice: { bigWheels: false, fastMotors: false }, distance: 0.5 }, { choice: { bigWheels: true, fastMotors: true }, distance: 0.52 });
    expect(t).toContain("About the same distance.");
    expect(t).toContain("Bigger wheels");
    expect(t).toContain("Fast motors");
  });

  it("rounds to what a person can see", () => {
    expect(metres(0)).toBe("0.0 m");
    expect(metres(1.25)).toBe("1.3 m");
    expect(metres(2)).toBe("2.0 m");
  });

  it("uses no robotics jargon", () => {
    const words = compareText({ choice: small, distance: 1 }, { choice: { bigWheels: true, fastMotors: false }, distance: 1.2 }).toLowerCase();
    for (const jargon of ["torque", "rad/s", "actuator", "radius", "velocity", "ctrl"]) expect(words).not.toContain(jargon);
  });
});

describe("opening a pasted link", () => {
  it("takes the #s= part of a link from any site", () => {
    expect(sharedHash("https://example.org/pai-sim/#s=1abc_DEF-9")).toBe("#s=1abc_DEF-9");
    expect(sharedHash("  http://192.168.1.20:4173/pai-sim/?x=1#s=0eyJ2Ijox  ")).toBe("#s=0eyJ2Ijox");
    expect(sharedHash("#s=1abc")).toBe("#s=1abc");
  });

  it("rejects anything that isn't a share link", () => {
    for (const bad of ["", "hello", "https://example.org/", "https://example.org/#s=", "https://e.org/#s=abc def", "#s=<script>"]) {
      expect(sharedHash(bad), bad).toBeNull();
    }
  });
});

describe("the tour's demo drive (real physics)", () => {
  let mj: Mujoco;
  const sims: Sim[] = [];
  beforeAll(async () => {
    mj = await loadEngine();
  });
  afterEach(() => {
    while (sims.length) sims.pop()!.dispose();
  });

  /** Run the demo like the app does, and measure like the app does: straight-line distance at GUIDE_SECONDS. */
  function drive(spec: ReturnType<typeof templateSpec>): number {
    const built = envScene(findEnv("playground"), spec);
    if (!built.ok) throw new Error(built.errors.join(" "));
    const sim = new Sim(mj, built.xml);
    sims.push(sim);
    const brain = new InlineBrain();
    const ctl = new Controller(sim, GUIDE_PROGRAM, brain);
    brain.controller = ctl;
    const id = sim.bodyId(ROBOT_BODY);
    const start = [sim.data.xpos[3 * id]!, sim.data.xpos[3 * id + 1]!];
    while (sim.time < GUIDE_SECONDS) {
      expect(ctl.beforeStep()).toBe(true);
      sim.step();
    }
    expect(sim.instabilityCount()).toBe(0);
    return Math.hypot(sim.data.xpos[3 * id]! - start[0]!, sim.data.xpos[3 * id + 1]! - start[1]!);
  }

  it("every ready-made robot visibly moves, and every switch makes a visible difference", () => {
    for (const t of TEMPLATES) {
      const spec = templateSpec(t.id);
      const base = drive(spec);
      expect(base, t.id).toBeGreaterThan(0.3);
      const c = choiceOf(spec);
      for (const flip of [{ ...c, bigWheels: !c.bigWheels }, { ...c, fastMotors: !c.fastMotors }]) {
        const after = drive(applyChoice(spec, flip));
        expect(after).toBeGreaterThan(0.3);
        // The sentence must not say "about the same": the change shows.
        expect(metres(after), `${t.id} ${JSON.stringify(flip)}`).not.toBe(metres(base));
        expect(compareText({ choice: c, distance: base }, { choice: flip, distance: after })).not.toContain("About the same");
      }
    }
  });

  it("is deterministic: the same robot goes exactly the same distance every time", () => {
    const spec = templateSpec("hauler");
    expect(drive(spec)).toBe(drive(spec));
  });
});
