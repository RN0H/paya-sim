/**
 * A6 box 4: a recipe's brain belongs to exactly one body. Renaming the robot
 * keeps it; changing the body (chassis, wheels, motor, caster, sensors)
 * marks it as made for a different body, in plain words. Pure, Node only.
 */
import { describe, expect, it } from "vitest";
import { madeForThisBody, otherBodyNote } from "../../src/policy/fit";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec } from "../../src/share/hash";
import type { PolicyRef } from "../../src/share/link";

function policyFor(robotHash: string): PolicyRef {
  return {
    weights: { sha256: "0".repeat(64), url: "https://huggingface.co/a/b/resolve/main/model.safetensors", format: "safetensors" },
    robot: robotHash,
    io: { observation: [], action: { actuators: [], scale: [] }, controlHz: 50 },
    license: "MIT",
    deterministic: true,
  };
}

describe("madeForThisBody", () => {
  const body = templateSpec("sensor-bot");
  const policy = policyFor(hashRobotSpec(body));

  it("fits the body it was made for, whatever the robot is called", () => {
    expect(madeForThisBody(policy, body)).toBe(true);
    expect(madeForThisBody(policy, { ...body, name: "My own name" })).toBe(true);
  });

  it("doesn't fit a changed body", () => {
    expect(madeForThisBody(policy, templateSpec("hauler"))).toBe(false);
    expect(madeForThisBody(policy, { ...body, chassis: "chassis_large" })).toBe(false);
    expect(madeForThisBody(policy, { ...body, sensors: [] })).toBe(false);
  });

  it("a robot with home-made parts is never the bare body's brain (#69: the hash covers them)", () => {
    const withPart = { ...body, ingredients: [{ id: "a".repeat(64), spot: "front", point: 0 }] } as typeof body;
    expect(hashRobotSpec(withPart)).not.toBe(hashRobotSpec(body));
    expect(madeForThisBody(policy, withPart)).toBe(false);
  });

  it("sensor order and repeats aren't a different body", () => {
    const twice = { ...body, sensors: [...body.sensors, ...body.sensors].reverse() };
    expect(madeForThisBody(policy, twice)).toBe(true);
  });
});

describe("otherBodyNote", () => {
  it("says plainly that it won't drive this body, and what to do", () => {
    const edited = otherBodyNote("edited");
    expect(edited).toContain("won't drive this one");
    expect(edited.startsWith("This recipe's brain")).toBe(true); // stands on its own when read aloud
    expect(edited).toContain("Change the body back");
    expect(otherBodyNote("link")).toBe("This recipe's brain was made for a different body, so it won't drive this one.");
    expect(otherBodyNote("link", true)).toBe("This recipe's brain was made for a different body, so it won't drive this one. Open the recipe it was remixed from to watch it drive.");
  });

  it("uses no jargon", () => {
    for (const note of [otherBodyNote("edited"), otherBodyNote("link", true)]) {
      expect(note).not.toMatch(/policy|hash|spec|MLP|weights/i);
    }
  });
});
