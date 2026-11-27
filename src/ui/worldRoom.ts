/**
 * #109: how much room the 3D world has on a phone, and what steps aside so the
 * robot stays in sight. Pure (no DOM), so it's unit-tested in Node; main.ts
 * measures the view and sets the matching body classes.
 *
 * The decision uses the height actually left for the world (the strip between
 * the header, the Remix bar and an open sheet), not the window height: a tall
 * phone with the Blocks sheet open is as cramped as a short one with Build open,
 * and phone browsers' toolbars change the window height as you scroll.
 */

/** Widest screen laid out as a phone (matches the CSS breakpoint). */
export const PHONE_MAX_WIDTH = 600;
/**
 * With a panel open, a world strip shorter than this has the robot (in the
 * middle of the strip) at or under the top of the drive pad (2 × 56 px + gap +
 * 16 px margin ≈ 134 px, plus "Find my robot" when it shows). So the pad steps
 * aside while the person builds or programs. A 390×844 phone with Build open
 * (a strip of about 330 px) keeps its pad: building and driving there at once
 * is part of the A9 acceptance run.
 */
export const TUCK_BELOW = 300;
/**
 * A strip shorter than this (and no panel tucking the pad): the hint sits
 * beside the drive pad, at the bottom left, instead of above it, where it
 * would cover the robot.
 */
export const BESIDE_BELOW = 520;

export interface WorldRoomInput {
  /** The page's width in CSS px. */
  width: number;
  /** The 3D view's height in CSS px. */
  worldHeight: number;
  /** Build or Code is open. */
  panelOpen: boolean;
}

export interface WorldRoom {
  /** The drive pad steps aside (a panel is open and the strip is short). */
  tuckPad: boolean;
  /** The hint sits beside the drive pad rather than above it. */
  hintBeside: boolean;
}

export function worldRoom({ width, worldHeight, panelOpen }: WorldRoomInput): WorldRoom {
  const phone = width <= PHONE_MAX_WIDTH;
  const tuckPad = phone && panelOpen && worldHeight < TUCK_BELOW;
  const hintBeside = phone && !tuckPad && worldHeight < BESIDE_BELOW;
  return { tuckPad, hintBeside };
}

/**
 * The touch instruction for driving. With the pad tucked away behind an open
 * panel it says how to get it back. `object` names what's driven ("it").
 */
export function padHowTo(tuckedBy: "Build" | "Code" | null, object?: string): string {
  const drive = object ? `drive ${object}` : "drive";
  return tuckedBy ? `Close ${tuckedBy} to ${drive} with the arrow pad` : `${drive[0]!.toUpperCase()}${drive.slice(1)} with the arrow pad`;
}
