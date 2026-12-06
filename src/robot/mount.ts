/**
 * Fitting the user's own ingredients (A9) to a robot.
 *
 * `mountParts(spec, lookup)` turns `spec.ingredients` into the MJCF that
 * `compile()` places inside the robot's root body. Each ingredient is put
 * so that its chosen attachment point sits on the chosen spot of the
 * chassis (top, front or back), with the point's axis pointing into the
 * chassis. Its card's joint decides how it moves there: "none" holds it
 * still, "hinge" lets it turn freely around that axis, "slide" lets it slide
 * a little along it. Ingredients never touch the robot's own wheels.
 *
 * Pure string building (no MuJoCo at run time, no DOM). `lookup` must only
 * return ingredients that passed the gate (`validateIngredient`).
 *
 * Angles: ingredients write them in radians, but the robot's model keeps
 * MuJoCo's default (degrees), which the environments rely on. So an MJCF
 * part's angles (`euler`, `axisangle`, and a hinge or ball joint's `range`
 * and `springref`) are converted to degrees here.
 */
import { findPart } from "./parts";
import { spotWords, type IngredientMount, type MountSpot, type RobotSpec } from "./spec";
import { ingredientMjcf, type Checked, type MjcfElement, type PreparedIngredient } from "./ingredient";
import type { MountedParts } from "./compile";

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];

/** How far a hinge or slide joint resists motion (keeps loose parts calm). */
const JOINT_DAMPING = 0.002;
const JOINT_ARMATURE = 0.0005;
/** How far a "slide" part can move out from the chassis (m). Its axis points into the chassis, so it moves between -this and 0. */
const SLIDE_RANGE = 0.01;
/** How close to the ground (m, at rest) a fitted part may come. */
export const GROUND_CLEARANCE = 0.003;
/** The colour ingredients are drawn in (as in the card editor). */
const PART_RGBA = "0.85 0.6 0.3 1";
/** The simpler shape a mesh part collides as, drawn see-through over the mesh (as in the card editor's preview). */
const FITTED_RGBA = "0.25 0.55 0.9 0.3";

const fmt = (n: number): string => {
  const v = Number(n.toFixed(6));
  return Object.is(v, -0) ? "0" : String(v);
};
const vec = (...xs: number[]) => xs.map(fmt).join(" ");

const degrees = (text: string, which: (i: number) => boolean): string =>
  text
    .trim()
    .split(/\s+/)
    .map((t, i) => (which(i) ? String((Number(t) * 180) / Math.PI) : t))
    .join(" ");

/** An MJCF fragment written in radians, rewritten for a model that reads degrees. */
export function fragmentInDegrees(els: readonly MjcfElement[]): MjcfElement[] {
  return els.map((e) => {
    const type = e.attrs.find(([k]) => k === "type")?.[1] ?? "hinge";
    const angular = e.tag === "joint" && type !== "slide";
    const attrs = e.attrs.map(([k, v]): [string, string] => {
      if (k === "euler") return [k, degrees(v, () => true)];
      if (k === "axisangle") return [k, degrees(v, (i) => i === 3)];
      if (angular && (k === "range" || k === "springref")) return [k, degrees(v, () => true)];
      return [k, v];
    });
    return { tag: e.tag, attrs, children: fragmentInDegrees(e.children) };
  });
}

/** The point on the chassis for each spot, and its outward direction, in the robot's frame. */
export function spotFrame(spec: RobotSpec, spot: MountSpot): { pos: Vec3; normal: Vec3 } {
  const [hx, , hz] = findPart("chassis", spec.chassis)!.halfSize;
  switch (spot) {
    case "top":
      return { pos: [0, 0, hz], normal: [0, 0, 1] };
    case "front":
      return { pos: [hx, 0, 0], normal: [1, 0, 0] };
    case "back":
      return { pos: [-hx, 0, 0], normal: [-1, 0, 0] };
  }
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const n = Math.sqrt(dot(a, a));
  return n > 1e-12 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 1];
};

/** The rotation (w, x, y, z) that turns unit vector `from` into unit vector `to`. */
export function quatBetween(from: Vec3, to: Vec3): Quat {
  const d = dot(from, to);
  if (d < -0.999999) {
    // Opposite directions: half a turn around any axis at right angles to `from`.
    const side = Math.abs(from[0]) < 0.9 ? cross(from, [1, 0, 0]) : cross(from, [0, 1, 0]);
    const [x, y, z] = unit(side);
    return [0, x, y, z];
  }
  const c = cross(from, to);
  const q: Quat = [1 + d, c[0], c[1], c[2]];
  const n = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/** Rotate `v` by unit quaternion `q`. */
export function rotate(q: Quat, v: Vec3): Vec3 {
  const [w, x, y, z] = q;
  const u: Vec3 = [x, y, z];
  const t = cross(u, v).map((k) => 2 * k) as Vec3;
  const ut = cross(u, t);
  return [v[0] + w * t[0] + ut[0], v[1] + w * t[1] + ut[1], v[2] + w * t[2] + ut[2]];
}

const qmul = (a: Quat, b: Quat): Quat => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
const axisAngle = (axis: Vec3, angle: number): Quat => {
  const [x, y, z] = unit(axis);
  const s = Math.sin(angle / 2);
  return [Math.cos(angle / 2), x * s, y * s, z * s];
};
const numsOf = (e: MjcfElement, key: string): number[] | undefined => {
  const v = e.attrs.find(([k]) => k === key)?.[1];
  return v === undefined ? undefined : v.split(" ").map(Number);
};

/**
 * An element's own frame (relative to its parent), as MuJoCo reads it with
 * `angle="radian"` and the default `eulerseq="xyz"` (each turn about the
 * already-turned axes).
 */
function localFrame(e: MjcfElement): { pos: Vec3; quat: Quat } {
  const p = numsOf(e, "pos") ?? [0, 0, 0];
  const pos: Vec3 = [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0];
  const q = numsOf(e, "quat");
  const eu = numsOf(e, "euler");
  const aa = numsOf(e, "axisangle");
  let quat: Quat = [1, 0, 0, 0];
  if (q && q.length >= 4) {
    const n = Math.hypot(q[0]!, q[1]!, q[2]!, q[3]!);
    if (n > 1e-12) quat = [q[0]! / n, q[1]! / n, q[2]! / n, q[3]! / n];
  } else if (eu && eu.length >= 3) {
    quat = qmul(qmul(axisAngle([1, 0, 0], eu[0]!), axisAngle([0, 1, 0], eu[1]!)), axisAngle([0, 0, 1], eu[2]!));
  } else if (aa && aa.length >= 4) {
    quat = axisAngle([aa[0]!, aa[1]!, aa[2]!], aa[3]!);
  }
  return { pos, quat };
}

/** MuJoCo's turn from +z to `dir` (mju_quatZ2Vec), used for geoms given by `fromto`. */
function z2vec(dir: Vec3): Quat {
  const v = unit(dir);
  const c = cross([0, 0, 1], v);
  const s = Math.sqrt(dot(c, c));
  if (s < 1e-15) return v[2] < 0 ? [0, 1, 0, 0] : [1, 0, 0, 0];
  return axisAngle(c, Math.atan2(s, v[2]));
}

/** How far a geom reaches below its centre, given its type, sizes and orientation. */
function geomDepth(type: string, size: number[], quat: Quat): number {
  // The z component of each of the geom's own axes, in the robot's frame.
  return depthBelowCentre(type, size, [rotate(quat, [1, 0, 0])[2], rotate(quat, [0, 1, 0])[2], rotate(quat, [0, 0, 1])[2]]);
}

/**
 * How far a primitive geom (sphere, capsule, cylinder, ellipsoid, box)
 * reaches below its centre. `az`: the up (z) component of each of the
 * geom's own x, y and z axes.
 */
export function depthBelowCentre(type: string, size: readonly number[], az: Vec3): number {
  const s = (i: number) => Math.abs(size[i] ?? 0);
  switch (type) {
    case "sphere":
      return s(0);
    case "capsule":
      return Math.abs(az[2]) * s(1) + s(0);
    case "cylinder":
      return Math.abs(az[2]) * s(1) + s(0) * Math.sqrt(Math.max(0, 1 - az[2] * az[2]));
    case "ellipsoid":
      return Math.hypot(az[0] * s(0), az[1] * s(1), az[2] * s(2));
    case "box":
    default:
      return Math.abs(az[0]) * s(0) + Math.abs(az[1]) * s(1) + Math.abs(az[2]) * s(2);
  }
}

/**
 * The lowest point (z, in the robot's frame) of an MJCF part's geoms, with
 * the part's body at `at`. `els` is the fragment as written (radians).
 * Sites only mark places and never touch anything, so they don't count.
 */
export function fragmentLowestZ(els: readonly MjcfElement[], at: { pos: Vec3; quat: Quat }): number {
  let low = Infinity;
  for (const e of els) {
    if (e.tag === "body") {
      const f = localFrame(e);
      const r = rotate(at.quat, f.pos);
      low = Math.min(low, fragmentLowestZ(e.children, { pos: [at.pos[0] + r[0], at.pos[1] + r[1], at.pos[2] + r[2]], quat: qmul(at.quat, f.quat) }));
    } else if (e.tag === "geom") {
      const type = e.attrs.find(([k]) => k === "type")?.[1] ?? "sphere";
      const size = numsOf(e, "size") ?? [];
      const ft = numsOf(e, "fromto");
      let f: { pos: Vec3; quat: Quat };
      let sz = size;
      if (ft && ft.length >= 6 && type !== "sphere") {
        const a: Vec3 = [ft[0]!, ft[1]!, ft[2]!];
        const b: Vec3 = [ft[3]!, ft[4]!, ft[5]!];
        // MuJoCo points the geom's z axis from "to" back to "from".
        const d: Vec3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        const half = Math.sqrt(dot(d, d)) / 2;
        f = { pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], quat: z2vec(d) };
        // MuJoCo uses the first size for both cross-section half-sizes of a box or ellipsoid given by `fromto`.
        sz = type === "box" || type === "ellipsoid" ? [size[0] ?? 0, size[0] ?? 0, half] : [size[0] ?? 0, half];
      } else f = localFrame(e);
      const quat = qmul(at.quat, f.quat);
      const c = rotate(at.quat, f.pos);
      low = Math.min(low, at.pos[2] + c[2] - geomDepth(type, sz, quat));
    }
  }
  return low;
}

/** Why a part can't go where it would touch the ground, and what to try instead. */
export function groundWords(name: string, spot: MountSpot): string {
  return spot === "top"
    ? `"${name}" reaches down past the robot and would touch the ground. Pick another attachment point, or use a smaller part.`
    : `"${name}" would touch the ground ${spotWords(spot)}. Try it on top, or pick another attachment point.`;
}

/** Where a fitted ingredient's body sits in the robot's frame. */
export function mountPose(spec: RobotSpec, mount: IngredientMount, prep: PreparedIngredient): { pos: Vec3; quat: Quat } | null {
  const point = prep.pkg.card.attachments[mount.point];
  if (!point) return null;
  const { pos: spot, normal } = spotFrame(spec, mount.spot);
  const quat = quatBetween(unit(point.axis ?? [0, 0, 1]), [-normal[0], -normal[1], -normal[2]]);
  const p = rotate(quat, point.pos);
  return { pos: [spot[0] - p[0], spot[1] - p[1], spot[2] - p[2]], quat };
}

/**
 * The MJCF for every ingredient on `spec`, or plain reasons why one can't
 * be fitted. `lookup(id)` gives a checked ingredient, or undefined when it
 * isn't in this browser.
 */
export function mountParts(
  spec: RobotSpec,
  lookup: (id: string) => PreparedIngredient | undefined,
  /** How a part's name is shown in a reason, given its id (a link's parts pass through `sharedName`, #70). */
  shown: (name: string, id: string) => string = (name) => name,
): Checked<MountedParts> {
  const mounts = spec.ingredients ?? [];
  const wheel = findPart("wheel", spec.wheels);
  const reasons: string[] = [];
  let asset = "";
  let bodies = "";
  let contact = "";
  mounts.forEach((m, i) => {
    const prep = lookup(m.id);
    if (!prep) {
      reasons.push("One of the ingredients on this robot isn't in My ingredients any more. Take it off the robot, or add it again.");
      return;
    }
    const { card } = prep.pkg;
    const pose = mountPose(spec, m, prep);
    if (!pose) {
      reasons.push(`"${shown(card.name, m.id)}" doesn't have that attachment point any more. Pick another one.`);
      return;
    }
    const prefix = `ing${i}_`;
    const made = ingredientMjcf(prep.fragment ? { ...prep, fragment: fragmentInDegrees(prep.fragment) } : prep, prefix);
    let body = made.body;
    if (prep.mesh && card.collision !== "convex") {
      // Draw the real mesh, and the simpler shape it bumps into things as see-through over it, as the card editor does.
      body = `<geom name="${prefix}look" type="mesh" mesh="${prefix}mesh" contype="0" conaffinity="0" mass="0" rgba="${PART_RGBA}"/>
${body.replace(`rgba="${PART_RGBA}"`, `rgba="${FITTED_RGBA}"`)}`;
    }
    if (wheel) {
      // Lowest point of the part at rest; the ground is one wheel radius below the robot's centre.
      let low = Infinity;
      if (prep.mesh) {
        const v = prep.mesh.vertices;
        for (let k = 0; k + 2 < v.length; k += 3) low = Math.min(low, pose.pos[2] + rotate(pose.quat, [v[k]!, v[k + 1]!, v[k + 2]!])[2]);
      } else if (prep.fragment) {
        low = fragmentLowestZ(prep.fragment, pose);
      }
      // Rounded to a nanometre first: `low` goes through Math.sin/cos/atan2, which can differ in the last bit between
      // browsers, and a part right at the limit must fit (or not) the same everywhere, since claims depend on it (#69).
      if (Number(low.toFixed(9)) < -wheel.radius + GROUND_CLEARANCE) {
        reasons.push(groundWords(shown(card.name, m.id), m.spot));
        return;
      }
    }
    const point = card.attachments[m.point]!;
    const axis = unit(point.axis ?? [0, 0, 1]);
    const joint =
      card.joint === "hinge"
        ? `\n        <joint name="${prefix}joint" type="hinge" pos="${vec(...point.pos)}" axis="${vec(...axis)}" damping="${fmt(JOINT_DAMPING)}" armature="${fmt(JOINT_ARMATURE)}"/>`
        : card.joint === "slide"
          ? `\n        <joint name="${prefix}joint" type="slide" pos="${vec(...point.pos)}" axis="${vec(...axis)}" range="${vec(-SLIDE_RANGE, 0)}" damping="${fmt(JOINT_DAMPING * 10)}" armature="${fmt(JOINT_ARMATURE)}"/>`
          : "";
    asset += made.asset ? `\n    ${made.asset}` : "";
    bodies += `
      <body name="${prefix}part" pos="${vec(...pose.pos)}" quat="${vec(...pose.quat)}">${joint}
        ${body.split("\n").join("\n        ")}
      </body>`;
    contact += `
    <exclude body1="${prefix}part" body2="wheel_left"/>
    <exclude body1="${prefix}part" body2="wheel_right"/>`;
  });
  if (reasons.length) return { ok: false, reasons };
  return { ok: true, value: { count: mounts.length, asset, bodies, contact } };
}
