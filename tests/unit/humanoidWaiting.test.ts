/** #147: the words while a recipe's humanoid stands still, waiting for a brain. */
import { describe, expect, it } from "vitest";
import { humanoidWaitingHint } from "../../src/share/details";

describe("humanoidWaitingHint", () => {
  it("says plainly there's nothing to watch yet when the recipe has no brain for it", () => {
    for (const touch of [true, false]) {
      expect(humanoidWaitingHint(false, touch)).toBe("This humanoid needs a brain (a trained program) to walk, and this recipe has none for it yet");
    }
  });
  it("points at the button when it has one, in touch or pointer words", () => {
    expect(humanoidWaitingHint(true, true)).toBe("It stands still until its brain walks it: tap “Watch it drive itself”");
    expect(humanoidWaitingHint(true, false)).toBe("It stands still until its brain walks it: press “Watch it drive itself”");
  });
  it("never blames the person or tells them to retry", () => {
    for (const b of [true, false]) for (const t of [true, false]) expect(humanoidWaitingHint(b, t)).not.toMatch(/fell|Reset|try again/i);
  });
});
