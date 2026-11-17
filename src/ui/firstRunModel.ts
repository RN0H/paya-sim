/**
 * First-run experience: the pure part (no DOM, unit-tested in Node).
 *
 * A first-time visitor sees one question ("What do you want to try?"). The
 * "Drive a robot" choice starts a short guided tour:
 *
 *   pick a robot → watch it go → change one thing → see the difference → share it
 *
 * Finishing or skipping is remembered (in localStorage, wrapped so a blocked
 * or missing storage never breaks the page), and the question and the tour
 * aren't shown again on their own. The Paya Sim name in the header brings the
 * question back on purpose.
 */
import { cloneSpec, type RobotSpec } from "../robot/spec";

export const FIRST_RUN_KEY = "paya.firstRun";
export type FirstRunRecord = "done" | "skipped";

/** The bits of `Storage` we use; null when the browser has none (or blocks it). */
export type StorageLike = Pick<Storage, "getItem" | "setItem"> | null;

/** The page's localStorage, or null if reading it throws (Safari private mode, blocked cookies). */
export function pageStorage(): StorageLike {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** What was remembered about the first run, or null if it never finished (or storage is unavailable). */
export function readFirstRun(storage: StorageLike): FirstRunRecord | null {
  try {
    const v = storage?.getItem(FIRST_RUN_KEY);
    return v === "done" || v === "skipped" ? v : null;
  } catch {
    return null;
  }
}

/** Remember that the first run finished or was skipped. Never throws. */
export function markFirstRun(storage: StorageLike, value: FirstRunRecord): void {
  try {
    storage?.setItem(FIRST_RUN_KEY, value);
  } catch {
    // Full or blocked: the welcome may show again next time, which is harmless.
  }
}

/**
 * Show the welcome question? Only on a plain visit: not after it was finished
 * or skipped, and not when the address already says what to show (a share
 * link, or ?scene= / ?env=).
 */
export function shouldWelcome(opts: { stored: FirstRunRecord | null; hasLink: boolean; search: string }): boolean {
  if (opts.stored !== null || opts.hasLink) return false;
  const params = new URLSearchParams(opts.search);
  return !params.has("scene") && !params.has("env");
}

// ---- The guided tour ----------------------------------------------------------

export type GuideStep = "pick" | "move" | "change" | "compare" | "share";
export const GUIDE_STEPS: readonly GuideStep[] = ["pick", "move", "change", "compare", "share"];

/** "Step 2 of 5". */
export function stepLabel(step: GuideStep): string {
  return `Step ${GUIDE_STEPS.indexOf(step) + 1} of ${GUIDE_STEPS.length}`;
}

/** How long the tour's demo drive lasts, in sim seconds. */
export const GUIDE_SECONDS = 3;

/**
 * The tour's demo: drive straight for GUIDE_SECONDS at 80% of top speed, then
 * stop. It's an ordinary program (same runner as the Code panel), so it runs
 * the same on every device.
 */
export const GUIDE_PROGRAM = `// The guided tour's drive: straight ahead for ${GUIDE_SECONDS} seconds.
function loop() {
  if (robot.time < ${GUIDE_SECONDS}) robot.setWheels(0.8, 0.8);
  else robot.setWheels(0, 0);
}
`;

/** The "one thing" the tour lets you change. */
export interface GuideChoice {
  bigWheels: boolean;
  fastMotors: boolean;
}

export function choiceOf(spec: RobotSpec): GuideChoice {
  return { bigWheels: spec.wheels === "wheel_large", fastMotors: spec.motor === "motor_fast" };
}

/** The spec with the tour's choices applied (a copy; the name and everything else are kept). */
export function applyChoice(spec: RobotSpec, choice: GuideChoice): RobotSpec {
  const next = cloneSpec(spec);
  next.wheels = choice.bigWheels ? "wheel_large" : "wheel_small";
  next.motor = choice.fastMotors ? "motor_fast" : "motor_strong";
  return next;
}

export function sameChoice(a: GuideChoice, b: GuideChoice): boolean {
  return a.bigWheels === b.bigWheels && a.fastMotors === b.fastMotors;
}

/** "1.2 m" (one decimal: what a person can see on screen). */
export function metres(d: number): string {
  return `${(Math.round(d * 10) / 10).toFixed(1)} m`;
}

/**
 * The "see the difference" sentence: how far the robot went before and after
 * the change, and why, in plain words.
 */
export function compareText(before: { choice: GuideChoice; distance: number }, after: { choice: GuideChoice; distance: number }): string {
  const why: string[] = [];
  if (before.choice.bigWheels !== after.choice.bigWheels) {
    why.push(after.choice.bigWheels ? "Bigger wheels roll further with every turn." : "Smaller wheels roll less far with every turn.");
  }
  if (before.choice.fastMotors !== after.choice.fastMotors) {
    why.push(after.choice.fastMotors ? "Fast motors spin the wheels quicker." : "Strong motors push harder, but spin the wheels slower.");
  }
  const b = metres(before.distance);
  const a = metres(after.distance);
  const diff = after.distance - before.distance;
  const verdict = a === b ? "About the same distance." : diff > 0 ? "Further than before!" : "Not as far as before.";
  return [`Before: ${b} in ${GUIDE_SECONDS} seconds. Now: ${a}.`, verdict, ...why].join(" ");
}

/** Pull the share payload out of anything pasted: a full link from any site, or just its #s=… part. */
export function sharedHash(text: string): string | null {
  const t = text.trim();
  const at = t.indexOf("#s=");
  if (at < 0) return null;
  const hash = t.slice(at);
  return /^#s=[A-Za-z0-9_-]+$/.test(hash) ? hash : null;
}
