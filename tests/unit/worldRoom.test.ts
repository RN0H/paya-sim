/**
 * #109: what steps aside on a phone so the robot stays in sight, decided from
 * the room the world actually has.
 * PROTECTED: see CLAUDE.md.
 */
import { describe, expect, it } from "vitest";
import { BESIDE_BELOW, PHONE_MAX_WIDTH, TUCK_BELOW, padHowTo, worldRoom } from "../../src/ui/worldRoom";

describe("worldRoom", () => {
  it("a 360×640 phone with Build open (a ~220 px strip): the pad steps aside", () => {
    expect(worldRoom({ width: 360, worldHeight: 220, panelOpen: true })).toEqual({ tuckPad: true, hintBeside: false });
  });

  it("a tall phone with the Blocks sheet open is as cramped as a short one", () => {
    expect(worldRoom({ width: 390, worldHeight: 190, panelOpen: true }).tuckPad).toBe(true);
    expect(worldRoom({ width: 360, worldHeight: 272, panelOpen: true }).tuckPad).toBe(true);
  });

  it("a 390×844 phone with Build open (~330 px) keeps its pad (A9: build and drive at once), with the hint beside it", () => {
    expect(worldRoom({ width: 390, worldHeight: 330, panelOpen: true })).toEqual({ tuckPad: false, hintBeside: true });
  });

  it("never tucks the pad without a panel open, however short the world", () => {
    expect(worldRoom({ width: 360, worldHeight: 120, panelOpen: false })).toEqual({ tuckPad: false, hintBeside: true });
  });

  it("a shared recipe on a small phone (Remix bar, ~330 px of world): the hint goes beside the pad, not on the robot", () => {
    expect(worldRoom({ width: 360, worldHeight: 330, panelOpen: false })).toEqual({ tuckPad: false, hintBeside: true });
  });

  it("plenty of room: nothing changes", () => {
    expect(worldRoom({ width: 390, worldHeight: BESIDE_BELOW, panelOpen: false })).toEqual({ tuckPad: false, hintBeside: false });
    expect(worldRoom({ width: 390, worldHeight: 700, panelOpen: true })).toEqual({ tuckPad: false, hintBeside: false });
  });

  it("wider than a phone (tablets, desktops, phones on their side): nothing changes", () => {
    expect(worldRoom({ width: PHONE_MAX_WIDTH + 1, worldHeight: 150, panelOpen: true })).toEqual({ tuckPad: false, hintBeside: false });
    expect(worldRoom({ width: 1280, worldHeight: 100, panelOpen: false })).toEqual({ tuckPad: false, hintBeside: false });
  });

  it("the edges are where the constants say", () => {
    expect(worldRoom({ width: 360, worldHeight: TUCK_BELOW - 1, panelOpen: true }).tuckPad).toBe(true);
    expect(worldRoom({ width: 360, worldHeight: TUCK_BELOW, panelOpen: true }).tuckPad).toBe(false);
    expect(worldRoom({ width: PHONE_MAX_WIDTH, worldHeight: 100, panelOpen: true }).tuckPad).toBe(true);
  });
});

describe("padHowTo", () => {
  it("says how to drive, and how to get the pad back when it stepped aside", () => {
    expect(padHowTo(null)).toBe("Drive with the arrow pad");
    expect(padHowTo(null, "it")).toBe("Drive it with the arrow pad");
    expect(padHowTo("Build")).toBe("Close Build to drive with the arrow pad");
    expect(padHowTo("Code", "it")).toBe("Close Code to drive it with the arrow pad");
  });
});
