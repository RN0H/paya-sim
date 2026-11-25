/**
 * Which of a shared link's actions leads (#89). Pure: no DOM, so the order is
 * unit-tested in Node.
 *
 * When a link has a brain, the brain is the star: "Check it on this device"
 * leads when there's a claim to check, otherwise "Watch it drive itself". A
 * program that came along is still offered, after them, as "Run its program
 * instead". Without a brain the program leads, as before.
 */

export type RemixAction = "run" | "watch" | "check";

export interface RemixActionButton {
  action: RemixAction;
  primary: boolean;
}

export const RUN_LABEL = "Run its program";
/** The run button's label beside a brain: the program isn't what the link is about. */
export const RUN_INSTEAD_LABEL = "Run its program instead";
/** The run button's label while the program runs (#79): it stops it, like "Stop watching". */
export const STOP_RUN_LABEL = "Stop the program";

/** The actions to show, leading one first. */
export function remixActions(has: { run: boolean; watch: boolean; check: boolean }): RemixActionButton[] {
  const present: RemixAction[] = (["check", "watch", "run"] as const).filter((a) => has[a]);
  const lead: RemixAction | undefined = has.check ? "check" : has.watch ? "watch" : present[0];
  return present.map((action) => ({ action, primary: action === lead }));
}

/** The run button's label. */
export function runLabel(hasBrain: boolean, running = false): string {
  if (running) return STOP_RUN_LABEL;
  return hasBrain ? RUN_INSTEAD_LABEL : RUN_LABEL;
}
