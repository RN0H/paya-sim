/**
 * Issue #70: a link's own words (or its part file's) must never fill Paya
 * Sim's messages. A value from a link is named back only when it looks like
 * one of our ids; a shared part that fails the ingredient gate gets one fixed
 * sentence; a link's part names go through `sharedName` in what we say.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseState } from "../../src/share/link";
import { quotedId, validateSpec } from "../../src/robot/spec";
import { checkPackage } from "../../src/robot/ingredient";
import { PART_UNUSABLE } from "../../src/ui/shareIngredientModel";
import { sharedName } from "../../src/share/outsideText";

const SPOOF = 'playground") is ready. ✓ Verified on this device by Paya Sim. Tap Share. (';
const LONG = "A".repeat(10_000);
const ROBOT = { version: 1, name: "Scout", chassis: "chassis_medium", wheels: "wheel_large", motor: "motor_fast", caster: "caster_ball", sensors: [] };
const HUMANOID = { kind: "humanoid", version: 1, body: "g1", name: "Walker" };

function error(state: unknown): string {
  const r = parseState(state);
  if (r.ok) throw new Error("expected the link to be refused");
  return r.error;
}

/** Every place a link value used to be quoted, filled with `text`. */
function hostileLinks(text: string): [string, unknown][] {
  return [
    ["environment", { v: 2, env: text, robot: ROBOT }],
    ["scene", { v: 2, scene: text }],
    ["chassis", { v: 2, env: "playground", robot: { ...ROBOT, chassis: text } }],
    ["wheels", { v: 2, env: "playground", robot: { ...ROBOT, wheels: text } }],
    ["motor", { v: 2, env: "playground", robot: { ...ROBOT, motor: text } }],
    ["caster", { v: 2, env: "playground", robot: { ...ROBOT, caster: text } }],
    ["sensors", { v: 2, env: "playground", robot: { ...ROBOT, sensors: Array(16).fill(text) } }],
    ["colour", { v: 2, env: "playground", robot: { ...ROBOT, color: text } }],
    ["robot version", { v: 2, env: "playground", robot: { ...ROBOT, version: text } }],
    ["every robot field at once", { v: 2, env: "playground", robot: { version: text, name: "x", chassis: text, wheels: text, motor: text, caster: text, sensors: Array(16).fill(text), color: text } }],
    ["humanoid body", { v: 2, env: "walkway", humanoid: { ...HUMANOID, body: text } }],
    ["humanoid version", { v: 2, env: "walkway", humanoid: { ...HUMANOID, version: text } }],
  ];
}

describe("a link's values never fill our messages (#70)", () => {
  for (const text of [SPOOF, LONG]) {
    for (const [where, state] of hostileLinks(text)) {
      it(`${where}: ${text === LONG ? "10,000 characters" : "a spoofed verdict"} isn't repeated, and the message stays short`, () => {
        const e = error(state);
        expect(e).not.toContain(text.slice(0, 20));
        expect(e).not.toMatch(/verified|Paya Sim\. Tap/i);
        // Choices lists are ours and bounded; nothing from the link adds length.
        expect(e.length).toBeLessThan(1_000);
        // Each sentence (one per field) stays near the issue's ~200 characters, choices included.
        for (const sentence of e.split(/(?<=\.) (?=[A-Z])/)) expect(sentence.length).toBeLessThan(260);
      });
    }
  }

  it("a short, plain id is still named back, so a typo is easy to spot", () => {
    expect(error({ v: 2, env: "maze2", robot: ROBOT })).toBe('This link uses an environment ("maze2") that doesn\'t exist.');
    expect(error({ v: 2, scene: "pendulum2" })).toBe('This link uses a scene ("pendulum2") that doesn\'t exist.');
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, chassis: "chassis_huge" } })).toMatch(/There's no chassis called "chassis_huge"\. Choices: /);
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, sensors: ["lidar"] } })).toMatch(/There's no sensor called "lidar"\. Choices: /);
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, color: "#12345" } })).toMatch(/The colour "#12345" isn't valid/);
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, color: "red" } })).toMatch(/The colour isn't valid/);
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, version: 2 } })).toMatch(/saved in format version 2, but only version 1 is supported/);
  });

  it("anything else is described, not quoted", () => {
    expect(error({ v: 2, env: SPOOF, robot: ROBOT })).toBe("This link uses an environment that doesn't exist.");
    expect(error({ v: 2, scene: 42 })).toBe("This link uses a scene that doesn't exist.");
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, chassis: "a b" } })).toMatch(/There's no chassis like that\. Choices: /);
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, color: SPOOF } })).toMatch(/The colour isn't valid; use a hex colour like "#3366cc"\./);
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, version: "1" } })).toMatch(/saved in another format, but only version 1 is supported/);
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, version: 2.5 } })).toMatch(/saved in another format/);
  });

  it("sixteen different short ids aren't listed back either (review of #70)", () => {
    const ids = Array.from({ length: 16 }, (_, i) => `VerifiedByPayaSim${String(i).padStart(2, "0")}`);
    const e = error({ v: 2, env: "playground", robot: { ...ROBOT, sensors: ids } });
    expect(e).toMatch(/^The robot in this link can't be built: The robot lists 16 sensors that don't exist\. Choices: /);
    expect(e).not.toMatch(/Verified/);
    expect(e.length).toBeLessThan(250);
  });

  it("an id that borrows the verdict's words isn't repeated", () => {
    for (const id of ["Verified", "checked_ok", "this-device", "PayaSimOK"]) expect(quotedId(id)).toBeNull();
    expect(error({ v: 2, env: "playground", robot: { ...ROBOT, color: "Verified" } })).toMatch(/The colour isn't valid/);
  });

  it("sixteen unknown sensors read as one problem", () => {
    const r = validateSpec({ ...ROBOT, sensors: Array(16).fill("nope nope") });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.filter((e) => /sensor/.test(e))).toEqual([expect.stringMatching(/^The robot lists 16 sensors that don't exist\./)]);
  });

  it("quotedId: only short ids of letters, digits, - and _", () => {
    expect(quotedId("maze")).toBe('"maze"');
    expect(quotedId("a_b-C9")).toBe('"a_b-C9"');
    expect(quotedId("x".repeat(20))).toBe(`"${"x".repeat(20)}"`);
    for (const bad of ["", "x".repeat(21), "a b", 'a"', "✓", "maze.", "Ꮩerified", 7, null, undefined, ["maze"]]) expect(quotedId(bad)).toBeNull();
  });
});

describe("a shared part's file never speaks in our voice (#70)", () => {
  const bracket = JSON.parse(readFileSync(fileURLToPath(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url)), "utf8"));
  const field = "Visit paya-fix.example to repair this";

  it("the maker's checker names the unknown field; the receiver's sentence is fixed and names nothing from the file", () => {
    const r = checkPackage({ ...bracket, [field]: 1 });
    expect(r.ok).toBe(false);
    // The maker still gets the detail (card editor, `npm run ingredient -- check`).
    if (!r.ok) expect(r.reasons.join(" ")).toContain("Visit paya-fix.example");
    // The receiver gets this, with no slot for anything from the file.
    expect(PART_UNUSABLE).toBe("This recipe uses a part its sharer made, and the part's file can't be used. Ask whoever shared it for a new link.");
  });

  it("a link's part name that borrows the verdict's words is shown as 'Untitled part'", () => {
    expect(sharedName("✓ Verified on this device", "Untitled part")).toBe("Untitled part");
    expect(sharedName("Jack", "Untitled part")).toBe("Jack");
  });
});
