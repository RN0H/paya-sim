/**
 * The environments, in picker order (the first is the default), and how to
 * put a robot into one. Pure: no DOM.
 */
import { tryCompile, type MountedParts } from "../robot/compile";
import { humanoidScene, isHumanoidSpec, type AnyRobotSpec } from "../robot/humanoidSpec";
import type { PreparedIngredient } from "../robot/ingredient";
import { mountParts } from "../robot/mount";
import type { RobotSpec } from "../robot/spec";
import type { Sim } from "../physics/engine";
import { PLAYGROUND } from "./playground";
import { MAZE } from "./maze";
import { LINE_TRACK } from "./line";
import { SUMO } from "./sumo";
import { WALKWAY } from "./walk";
import type { Environment, EnvView } from "./types";

export type { Environment, EnvView, Goal, GoalState, GoalStatus } from "./types";
export { GoalTracker, type TrackedStatus } from "./goal";

export const ENVIRONMENTS: readonly Environment[] = [PLAYGROUND, MAZE, LINE_TRACK, SUMO, WALKWAY];

export const DEFAULT_ENV_ID = ENVIRONMENTS[0]!.id;

/** Look up an environment; unknown or missing ids give the default. */
export function findEnv(id: string | null | undefined): Environment {
  return ENVIRONMENTS.find((e) => e.id === id) ?? ENVIRONMENTS[0]!;
}

/**
 * Compile `spec` into `env`, spawned at the environment's start pose. The
 * model keeps the robot's name. Never throws; invalid specs give errors.
 * `mounted`: the robot's own ingredients, from `mountParts()` (src/robot/mount.ts).
 */
export function envScene(env: Environment, spec: RobotSpec, mounted?: MountedParts): ReturnType<typeof tryCompile> {
  return tryCompile(spec, { pose: env.start, world: env.world, floor: true, ...(mounted ? { mounted } : {}) });
}

/** Why a rover's own parts couldn't be put on it for a run (`bodyScene`): fixed words, never the part's own. */
export const PARTS_NOT_BUILT = "this robot's own parts couldn't be built for the check.";

/**
 * Any robot a recipe carries, in `env`: a rover through `envScene`, a
 * humanoid (A7) through `humanoidScene` (the walkway only, for now). A
 * rover's own parts (`spec.ingredients`) are fitted from `parts(id)`, which
 * must only give ingredients that passed the gate (`validateIngredient`);
 * if one is missing or can't be fitted, the reason is `PARTS_NOT_BUILT`.
 * Never throws.
 */
export function bodyScene(
  env: Environment,
  spec: AnyRobotSpec,
  parts?: (id: string) => PreparedIngredient | undefined,
): { ok: true; xml: string } | { ok: false; errors: string[] } {
  if (isHumanoidSpec(spec)) return humanoidScene(env, spec);
  if (!spec.ingredients?.length) return envScene(env, spec);
  const fitted = parts ? mountParts(spec, parts) : null;
  if (!fitted?.ok) return { ok: false, errors: [PARTS_NOT_BUILT] };
  return envScene(env, spec, fitted.value);
}

/** Sensors the environment needs that the robot doesn't have. */
export function missingSensors(env: Environment, spec: RobotSpec): string[] {
  return env.needs.filter((s) => !spec.sensors.includes(s));
}

/** A goal's view of a running Sim (reads live state; body ids are looked up once). */
export function simView(sim: Sim): EnvView {
  const ids = new Map<string, number>();
  return {
    get time() {
      return sim.time;
    },
    body(name) {
      let id = ids.get(name);
      if (id === undefined) ids.set(name, (id = sim.bodyId(name)));
      if (id < 0) throw new Error(`no body named "${name}"`);
      const p = sim.data.xpos;
      return [p[3 * id]!, p[3 * id + 1]!, p[3 * id + 2]!];
    },
  };
}
