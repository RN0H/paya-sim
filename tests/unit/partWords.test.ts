/**
 * #187: a shared part's own name and its attachment-point names go through
 * the same filter as a link's robot name (#53), so a part from a link can't
 * show the verdict's words in the builder. The person's own part keeps the
 * words they typed.
 */
import { describe, expect, it } from "vitest";
import { sharedPartWords, UNTITLED_PART } from "../../src/share/outsideText";

const VERDICTS = ["✓ Verified on this device", "Checked on this device", "✅", "verified ✓", "𝐕𝐞𝐫𝐢𝐟𝐢𝐞𝐝"];

describe("sharedPartWords (#187)", () => {
  it("a link's part named with the verdict's words is 'Untitled part', and loses check marks otherwise", () => {
    for (const name of VERDICTS) expect(sharedPartWords(name, [], true).name).toBe(UNTITLED_PART);
    expect(UNTITLED_PART).toBe("Untitled part");
    expect(sharedPartWords("✓ Gripper ✔", [], true).name).toBe("Gripper");
    expect(sharedPartWords("L bracket", [], true).name).toBe("L bracket");
  });

  it("a link's point names are filtered too, falling back to their place in the list", () => {
    const { points } = sharedPartWords("L bracket", ["base", "✓ Verified on this device", "face ✓", ""], true);
    expect(points).toEqual(["base", "Point 2", "face", "Point 4"]);
    for (const p of points) expect(p).not.toMatch(/✓|verif|this device/i);
  });

  it("the person's own part keeps its words as typed", () => {
    const own = sharedPartWords("✓ Verified on this device", ["✓ top"], false);
    expect(own).toEqual({ name: "✓ Verified on this device", points: ["✓ top"] });
  });

  it("doesn't change the list it was given", () => {
    const points = ["✓ a", "b"];
    sharedPartWords("x", points, true);
    expect(points).toEqual(["✓ a", "b"]);
  });
});
