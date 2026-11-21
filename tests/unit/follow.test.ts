/** The follow camera's rule (#25). PROTECTED: see CLAUDE.md. */
import { describe, expect, it } from "vitest";
import { FOLLOW_EDGE, followShift, viewRadius } from "../../src/render/follow";

const at = (x: number, y: number, behind = false) => ({ x, y, behind });

describe("followShift", () => {
  it("leaves the camera alone while the robot is in the middle of the view", () => {
    expect(followShift(at(0, 0), [0, 0])).toEqual([0, 0]);
    expect(followShift(at(0.3, -0.2), [1, 0.5])).toEqual([0, 0]);
    expect(followShift(at(FOLLOW_EDGE, 0), [1, 0])).toEqual([0, 0]);
    expect(followShift(at(0, -FOLLOW_EDGE), [0, 2])).toEqual([0, 0]);
  });

  it("slides toward the robot once it nears an edge, just enough to bring it back", () => {
    // Seen at 0.9 with the edge at 0.6: shift a third of the way (0.9 → 0.6).
    const [dx, dy] = followShift(at(0.9, 0.1), [3, -1.5], 0.6);
    expect(dx).toBeCloseTo(1, 12);
    expect(dy).toBeCloseTo(-0.5, 12);
    // Up/down counts the same as sideways.
    const [ux, uy] = followShift(at(0.1, -1.2), [0, 4], 0.6);
    expect(ux).toBeCloseTo(0, 12);
    expect(uy).toBeCloseTo(2, 12);
  });

  it("never overshoots: the robot ends up no closer to the centre than the edge", () => {
    for (const s of [0.61, 0.8, 1, 1.5, 3, 10]) {
      const [dx] = followShift(at(s, 0), [1, 0]);
      expect(dx).toBeGreaterThan(0);
      expect(dx).toBeLessThan(1);
      // Where the robot appears scales with the remaining offset.
      expect(s * (1 - dx)).toBeCloseTo(FOLLOW_EDGE, 12);
    }
  });

  it("centres on a robot behind the camera or with no usable projection", () => {
    expect(followShift(at(0, 0, true), [2, -3])).toEqual([2, -3]);
    expect(followShift(at(Number.NaN, 0), [1, 1])).toEqual([1, 1]);
    expect(followShift(at(Infinity, 0), [1, 1])).toEqual([1, 1]);
  });

  it("does nothing with a broken position", () => {
    expect(followShift(at(2, 0), [Number.NaN, 0])).toEqual([0, 0]);
    expect(followShift(at(0, 0, true), [Infinity, 0])).toEqual([0, 0]);
  });
});

describe("followShift: driving straight away", () => {
  it("follows a robot in the middle of the view once it's too far along the floor", () => {
    expect(followShift(at(0, 0.1), [1, 0], FOLLOW_EDGE, 2)).toEqual([0, 0]);
    const [dx, dy] = followShift(at(0, 0.1), [0, 4], FOLLOW_EDGE, 2);
    expect(dx).toBeCloseTo(0, 12);
    expect(dy).toBeCloseTo(2, 12); // back to 2 m away
  });

  it("takes whichever rule asks for more", () => {
    const [dx] = followShift(at(0.9, 0), [3, 0], 0.45, 2.5);
    expect(dx).toBeCloseTo(1.5, 12); // the edge rule (half way) beats the distance rule (1/6)
  });
});

describe("viewRadius", () => {
  it("is half the narrower side of the view at that distance", () => {
    const fov = (90 * Math.PI) / 180;
    expect(viewRadius(2, fov, 1)).toBeCloseTo(2, 12);
    expect(viewRadius(2, fov, 2)).toBeCloseTo(2, 12); // wide: limited by height
    expect(viewRadius(2, fov, 0.5)).toBeCloseTo(1, 12); // tall phone: limited by width
  });
});
