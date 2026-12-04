/**
 * The world fingerprint (critic #41): one SHA-256 over the physics of every
 * built-in part and world, as MuJoCo compiles them.
 *
 * A claimed result is only reproducible on the same physics. Recipes store
 * robots as part ids and worlds as ids, so retuning a part (a wheel's grip),
 * the compiler or a track changes every old recipe's physics. Claims record
 * that as `engine.world` (`WORLD_GENERATION` in `src/share/version.ts`), and a
 * unit test pins this fingerprint to the generation, so a physics change
 * can't land without a generation bump.
 *
 * What counts: each built-in world with each starting robot, with every part
 * in the catalogue swapped in once, and every bundled humanoid in its worlds;
 * for each, every numeric field of the compiled model and its solver options,
 * except the visual ones (`scenePhysics`). Colours (other than full
 * transparency, which sensors see), names and how the MJCF text is written
 * don't count, so a cosmetic change keeps old claims on the same generation.
 * Plus each scored world's scoring data (`scoringRules`). Not covered: the
 * lap and goal code, and how home-made parts are mounted (claims on robots
 * with them wait on #69): bump the generation by hand when those change.
 *
 * Each scene is fingerprinted on its own, so adding a part or a world adds
 * scenes without touching old ones (no bump needed); a change to an existing
 * scene is what needs a new generation.
 *
 * Pure plus the physics engine: no DOM, no Three.js. Runs in Node.
 */
import { Sim, type Mujoco } from "../physics/engine";
import { CASTERS, CHASSIS, MOTORS, SENSORS, WHEELS } from "../robot/parts";
import { TEMPLATES, templateSpec } from "../robot/templates";
import {
  defaultHumanoid,
  HUMANOID_ENVS,
  type AnyRobotSpec,
} from "../robot/humanoidSpec";
import type { RobotSpec } from "../robot/spec";
import { hashJson } from "../share/hash";
import { CLAIM_SCORES, offLineTrack } from "../policy/score";
import { fallen, offWalkway, WALK_FINISH_X } from "./walk";
import { bodyScene, ENVIRONMENTS } from "./index";

/**
 * Model fields left out: names, colours and materials (except whether a ray
 * can see a geom, kept below), textures, cameras, lights, skins, rendering
 * settings, and the raw buffer and sizes that change with them. Everything
 * else MuJoCo exposes counts, so a field added by a future MuJoCo build is
 * covered by default (a deny-list, not an allow-list).
 */
const LEFT_OUT =
  /^(name_|names|nnames|npaths|paths|text|ntext|cam_|ncam|light_|nlight|mat_|nmat|tex|ntex|skin_|nskin|buffer|nbuffer|signature|vis|stat|geom_rgba|geom_matid|site_rgba|site_matid|tendon_rgba|tendon_matid|flex_rgba|flex_matid|flex_texcoord|nflextexcoord|mesh_texcoord|nmeshtexcoord)/;

type Numbers = number[] | number;

/** A number, number list or flag in a stable form; null for things that aren't (methods, structs). */
function numbers(x: unknown): Numbers | null {
  if (typeof x === "number") return x;
  if (typeof x === "boolean") return x ? 1 : 0;
  if (ArrayBuffer.isView(x) && !(x instanceof DataView))
    return Array.from(x as unknown as ArrayLike<number | bigint>, Number);
  return null;
}

/** Every numeric property of an Embind object (its getters live on the prototype). */
function fields(
  obj: object,
  prefix: string,
  out: Record<string, Numbers>,
  skip?: RegExp,
): void {
  const names = new Set<string>([
    ...Object.getOwnPropertyNames(Object.getPrototypeOf(obj)),
    ...Object.keys(obj),
  ]);
  for (const f of [...names].sort()) {
    if (f === "constructor" || skip?.test(f)) continue;
    const v = numbers((obj as Record<string, unknown>)[f]);
    if (v !== null) out[prefix + f] = v;
  }
}

/**
 * The physics of one compiled scene, as plain data: every numeric model and
 * solver field except the visual ones, plus whether each geom is visible to
 * the distance and line sensors (MuJoCo's rays skip a geom whose colour, or
 * its material's, is fully transparent).
 */
export function scenePhysics(sim: Sim): Record<string, Numbers> {
  const out: Record<string, Numbers> = {};
  fields(sim.model.opt, "opt.", out);
  fields(sim.model, "", out, LEFT_OUT);
  const m = sim.model;
  const seen: number[] = [];
  for (let g = 0; g < m.ngeom; g++) {
    const mat = m.geom_matid[g]!;
    const alpha = mat >= 0 ? m.mat_rgba[4 * mat + 3]! : m.geom_rgba[4 * g + 3]!;
    seen.push(alpha === 0 ? 0 : 1);
  }
  out["geom_seen_by_rays"] = seen;
  if (
    !("opt.timestep" in out) ||
    !("body_mass" in out) ||
    !("geom_friction" in out)
  ) {
    throw new Error(
      "World fingerprint: MuJoCo's JS bindings changed (no timestep, body masses or frictions found)",
    );
  }
  return out;
}

/**
 * What a claimed score means in each world that has one: its standard starts,
 * its steering, its unit and which way is better, plus the rules' answers on a
 * fixed grid (off the line track? off the walkway? fallen?), so retuning a
 * boundary shows up too. The lap-counting code itself (`src/policy/score.ts`)
 * isn't sampled: bump the generation by hand when it changes.
 */
export function scoringRules(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [env, k] of Object.entries(CLAIM_SCORES))
    out[env] = {
      seeds: [...k.seeds],
      command: k.command ?? null,
      unit: k.unit,
      better: k.better,
    };
  const grid = (from: number, to: number, n: number) =>
    Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  const offLine: number[] = [];
  for (const x of grid(-2, 2, 40))
    for (const y of grid(-1.5, 1.5, 30))
      offLine.push(offLineTrack(x, y) ? 1 : 0);
  out["rules"] = {
    offLineTrack: offLine,
    offWalkway: grid(-2, 2, 400).map((y) => (offWalkway(y) ? 1 : 0)),
    fallen: grid(0, 1, 100).map((z) => (fallen(z, 0.75) ? 1 : 0)),
    walkFinishX: WALK_FINISH_X,
  };
  return out;
}

/** Every robot the fingerprint compiles: each starting robot, then the sensor bot with each catalogue part swapped in. */
export function fingerprintRobots(): { label: string; spec: RobotSpec }[] {
  const robots = TEMPLATES.map((t) => ({
    label: `template:${t.id}`,
    spec: templateSpec(t.id),
  }));
  const base = (): RobotSpec => ({
    ...templateSpec("sensor-bot"),
    sensors: SENSORS.map((s) => s.id),
  });
  for (const p of CHASSIS)
    robots.push({
      label: `chassis:${p.id}`,
      spec: { ...base(), chassis: p.id },
    });
  for (const p of WHEELS)
    robots.push({ label: `wheels:${p.id}`, spec: { ...base(), wheels: p.id } });
  for (const p of MOTORS)
    robots.push({ label: `motor:${p.id}`, spec: { ...base(), motor: p.id } });
  for (const p of CASTERS)
    robots.push({ label: `caster:${p.id}`, spec: { ...base(), caster: p.id } });
  for (const p of SENSORS)
    robots.push({
      label: `sensor:${p.id}`,
      spec: { ...base(), sensors: [p.id] },
    });
  return robots;
}

/**
 * Fingerprint of every built-in world with every built-in body. Same physics
 * gives the same fingerprint on any machine; frees every MuJoCo handle it makes.
 */
export function worldFingerprint(mj: Mujoco): {
  hash: string;
  scenes: Record<string, string>;
} {
  const scenes: Record<string, string> = {};
  const add = (label: string, spec: AnyRobotSpec, envId: string): void => {
    const env = ENVIRONMENTS.find((e) => e.id === envId)!;
    const built = bodyScene(env, spec);
    if (!built.ok)
      throw new Error(
        `World fingerprint: ${label} in ${envId} doesn't build: ${built.errors.join(" ")}`,
      );
    const sim = new Sim(mj, built.xml);
    try {
      scenes[`${envId}/${label}`] = hashJson(scenePhysics(sim));
    } finally {
      sim.dispose();
    }
  };
  for (const env of ENVIRONMENTS) {
    for (const r of fingerprintRobots()) add(r.label, r.spec, env.id);
  }
  for (const envId of HUMANOID_ENVS)
    add(`humanoid:${defaultHumanoid().body}`, defaultHumanoid(), envId);
  scenes["scoring"] = hashJson(scoringRules());
  return { hash: hashJson(scenes), scenes };
}
