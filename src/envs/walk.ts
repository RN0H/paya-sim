/**
 * Walkway: a straight, open lane with a finish line ahead. Get there
 * without falling over or wandering off the lane. Made for walking robots
 * (A7), and a fair drag race for wheeled ones too.
 *
 * Its claim score (src/policy/score.ts) is the time to the finish line,
 * measured with the same rules as this goal but with arithmetic only.
 */
import { ROBOT_BODY } from "../robot/compile";
import { f, floorLine, VISUAL } from "./mjcf";
import type { Environment, EnvView, GoalStatus } from "./types";

/** Where the robot starts (facing +x, along the lane). */
export const WALK_START = { x: 0, y: 0, yaw: 0 } as const;
/** How far ahead of the start the finish line is, in metres. */
export const WALK_DISTANCE = 3;
/** The finish line's x. */
export const WALK_FINISH_X = WALK_START.x + WALK_DISTANCE;
/** The robot's centre may be at most this far to either side of the lane's middle. */
export const WALK_LANE_HALF = 0.75;
/**
 * The robot has fallen over when its body's centre drops below this share
 * of the height it started at (a standing humanoid's hips falling to the
 * floor; a wheeled robot never gets near it on flat ground).
 */
export const FALL_FRACTION = 0.5;

const GOAL = `Get to the finish line, ${WALK_DISTANCE} m ahead, without falling over or leaving the walkway.`;

const LANE_COLOUR = "0.55 0.6 0.68 1";
const FINISH_COLOUR = "0.95 0.6 0.15 1";

/** Lane edges (from just behind the start to past the finish) and the finish line across. */
const world =
  floorLine("walk_left", [[WALK_START.x - 0.5, WALK_LANE_HALF], [WALK_FINISH_X + 0.5, WALK_LANE_HALF]], 0.03, false, LANE_COLOUR) +
  floorLine("walk_right", [[WALK_START.x - 0.5, -WALK_LANE_HALF], [WALK_FINISH_X + 0.5, -WALK_LANE_HALF]], 0.03, false, LANE_COLOUR) +
  floorLine("walk_finish", [[WALK_FINISH_X, -WALK_LANE_HALF], [WALK_FINISH_X, WALK_LANE_HALF]], 0.05, false, FINISH_COLOUR) +
  // Low posts at the finish's ends, so it reads as a finish from any camera angle.
  [-1, 1]
    .map((side) => `\n    <geom name="walk_finish_${side < 0 ? "right" : "left"}" type="box" size="0.02 0.02 0.04" pos="${f(WALK_FINISH_X)} ${f(side * (WALK_LANE_HALF + 0.06))} 0.04" rgba="${FINISH_COLOUR}" ${VISUAL}/>`)
    .join("");

/** Whether a robot at sideways position `y` is off the lane (arithmetic only; the claim watcher uses this too). */
export function offWalkway(y: number): boolean {
  const d = y - WALK_START.y;
  return d > WALK_LANE_HALF || -d > WALK_LANE_HALF;
}

/** Whether a body at height `z` has fallen, for one that started at `startZ`. */
export function fallen(z: number, startZ: number): boolean {
  return z < startZ * FALL_FRACTION;
}

export const WALKWAY: Environment = {
  id: "walk",
  name: "Walkway",
  goal: GOAL,
  timeLimit: 30,
  start: WALK_START,
  world,
  needs: [],
  suggestedTemplate: "scout",
  createGoal: () => {
    // The height it falls from: at the first step, as the claim watcher measures it (score.ts).
    let startZ: number | null = null;
    const running: GoalStatus = { state: "running", message: GOAL };
    return {
      beforeStart(view: EnvView) {
        startZ ??= view.body(ROBOT_BODY)[2];
      },
      update(view: EnvView): GoalStatus {
        const [x, y, z] = view.body(ROBOT_BODY);
        startZ ??= z;
        if (fallen(z, startZ)) return { state: "fail", message: "It fell over! Press Reset to try again." };
        if (offWalkway(y)) return { state: "fail", message: "Off the walkway! Press Reset to try again." };
        if (x >= WALK_FINISH_X) return { state: "success", message: "Over the finish line!" };
        return running;
      },
    };
  },
};
