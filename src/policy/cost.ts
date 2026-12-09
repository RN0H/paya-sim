/**
 * How much computing a brain needs (#158). Every brain limit in ./limits.ts
 * is checked on its own (file size, weights, layers), but what a phone has
 * to do is their product: the brain's multiply-adds per thought times how
 * often it thinks. A brain inside every single limit (a million weights)
 * that thinks on every physics step (500 times a second on a rover) needs
 * ~500 million multiply-adds per second of robot time: no phone keeps up
 * while it drives, and "Check it on this device" can never finish.
 *
 * So a brain is also refused, before it runs, when its work per second of
 * robot time is over `MAX_BRAIN_WORK_PER_SECOND`. The limit is chosen so a
 * cheap phone (`PHONE_WORK_PER_SECOND`, a conservative figure for our
 * plain-JavaScript float64 runner) spends at most a sixth of a core on the
 * brain while it drives, and so the longest check any world allows (every
 * standard start run to the world's time limit) fits well inside the
 * check's time limit (unit-tested in tests/unit/brainWork.test.ts).
 *
 * Pure: no DOM, no Three.js, no MuJoCo handle.
 */
import { stepsPerPolicyTick } from "./driver";
import type { Mlp } from "./mlp";

/** Most multiply-adds a brain may need per second of robot (simulated) time. */
export const MAX_BRAIN_WORK_PER_SECOND = 25_000_000;

/**
 * A cheap phone's speed running our brain runner, in multiply-adds per
 * second (a 2024 laptop core does ~750 million in Node; a cheap phone is
 * taken as five times slower).
 */
export const PHONE_WORK_PER_SECOND = 150_000_000;

/** Multiply-adds for one thought (one forward pass). */
export function workPerThought(mlp: Mlp): number {
  let n = 0;
  for (const l of mlp.layers) n += l.inSize * l.outSize + l.outSize;
  for (const s of mlp.input ?? []) n += s.value.length;
  return n;
}

/**
 * How many times a second (of robot time) the brain really thinks: the
 * driver rounds `1 / controlHz` to whole physics steps, at least one, so a
 * `controlHz` above the physics rate runs at the physics rate.
 */
export function thoughtsPerSecond(controlHz: number, timestep: number): number {
  return 1 / (stepsPerPolicyTick(controlHz, timestep) * timestep);
}

/** Multiply-adds per second of robot time. */
export function brainWork(mlp: Mlp, controlHz: number, timestep: number): number {
  return workPerThought(mlp) * thoughtsPerSecond(controlHz, timestep);
}

/** Why a brain is refused for needing too much computing (fixed words: nothing from the link or the file). */
export const TOO_MUCH_WORK = "This brain needs more computing than a phone can give (it's too big for how often it thinks), so we won't run it.";

/** `TOO_MUCH_WORK` when the brain needs more than a phone can give, else null. */
export function brainWorkProblem(mlp: Mlp, controlHz: number, timestep: number): string | null {
  const work = brainWork(mlp, controlHz, timestep);
  return Number.isFinite(work) && work <= MAX_BRAIN_WORK_PER_SECOND ? null : TOO_MUCH_WORK;
}
