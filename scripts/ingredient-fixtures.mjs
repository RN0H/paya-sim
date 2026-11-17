#!/usr/bin/env node
/**
 * Writes the ingredient fixture packages in tests/fixtures/ingredients/
 * (A3's validator tests; A9 reuses them). Plain Node, no dependencies:
 *
 *   node scripts/ingredient-fixtures.mjs
 *
 * The fixtures are protected test data: regenerate only when the package
 * format changes on purpose, and say so in the PR.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "tests", "fixtures", "ingredients");

/** Binary STL from triangles ([[x,y,z]×3] …). */
function binaryStl(tris) {
  const buf = Buffer.alloc(84 + 50 * tris.length);
  buf.write("paya fixture", 0, "latin1");
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    const at = 84 + i * 50;
    const [a, b, c] = t;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n) || 1;
    [...n.map((x) => x / len), ...a, ...b, ...c].forEach((x, k) => buf.writeFloatLE(x, at + k * 4));
  });
  return buf;
}

/** A closed cylinder along y (a wheel), in millimetres. */
function cylinder(radius, width, segments) {
  const tris = [];
  const h = width / 2;
  for (let i = 0; i < segments; i++) {
    const a0 = (2 * Math.PI * i) / segments;
    const a1 = (2 * Math.PI * (i + 1)) / segments;
    const p = (a, y) => [radius * Math.cos(a), y, radius * Math.sin(a)];
    tris.push([p(a0, -h), p(a1, -h), p(a1, h)], [p(a0, -h), p(a1, h), p(a0, h)]);
    tris.push([[0, -h, 0], p(a1, -h), p(a0, -h)], [[0, h, 0], p(a0, h), p(a1, h)]);
  }
  return tris;
}

/** An icosphere with 20 × 4^level triangles. */
function icosphere(level, radius) {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (v) => {
    const l = Math.hypot(...v);
    return v.map((x) => (x / l) * radius);
  };
  verts = verts.map(norm);
  for (let k = 0; k < level; k++) {
    const next = [];
    const cache = new Map();
    const mid = (a, b) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!cache.has(key)) {
        cache.set(key, verts.length);
        verts.push(norm(verts[a].map((x, i) => (x + verts[b][i]) / 2)));
      }
      return cache.get(key);
    };
    for (const [a, b, c] of faces) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  return faces.map((f) => f.map((i) => verts[i]));
}

const pkg = (card, shape) => ({ format: "paya-ingredient", version: 1, card, shape });
const stl = (tris) => ({ kind: "stl", data: binaryStl(tris).toString("base64") });

const wheelCard = {
  name: "Chunky wheel",
  material: "rubber",
  attachments: [{ name: "axle", pos: [0, 0, 0], axis: [0, 1, 0] }],
  joint: "hinge",
  collision: "cylinder",
  license: "CC0-1.0",
  scale: 0.001,
};
const bracketXml = `<!-- An L-shaped bracket: a base plate and an upright. -->
<geom name="base" type="box" size="0.03 0.02 0.003" pos="0 0 0.003"/>
<geom name="upright" type="box" size="0.003 0.02 0.025" pos="-0.027 0 0.031"/>
<site name="mount" pos="0 0 0" size="0.004"/>`;
const bracketCard = {
  name: "L bracket",
  material: "aluminium",
  attachments: [
    { name: "base", pos: [0, 0, 0], axis: [0, 0, -1] },
    { name: "face", pos: [-0.03, 0, 0.031], axis: [-1, 0, 0] },
  ],
  joint: "none",
  collision: "box",
  license: "MIT",
};
const { license: _license, ...bracketNoLicense } = bracketCard;

const FIXTURES = {
  "wheel-stl.json": pkg(wheelCard, stl(cylinder(30, 20, 32))),
  "bracket-mjcf.json": pkg(bracketCard, { kind: "mjcf", xml: bracketXml }),
  // 20 × 4^5 = 20,480 triangles: over the 20,000 limit.
  "oversized-mesh.json": pkg({ ...wheelCard, name: "Too detailed ball", collision: "sphere" }, stl(icosphere(5, 25))),
  "missing-license.json": pkg(bracketNoLicense, { kind: "mjcf", xml: bracketXml }),
  // A tiny flap on an absurdly stiff spring: unstable at any sensible timestep.
  "blows-up.json": pkg(
    { ...bracketCard, name: "Twitchy flap" },
    {
      kind: "mjcf",
      xml: `<geom name="base" type="box" size="0.03 0.02 0.003"/>
<body name="flap" pos="0.03 0 0">
  <joint name="hinge" type="hinge" axis="0 1 0" stiffness="1e6" springref="1"/>
  <inertial pos="0 0 0" mass="0.00001" diaginertia="1e-12 1e-12 1e-12"/>
  <geom name="flap" type="box" size="0.01 0.01 0.001" pos="0.01 0 0" mass="0"/>
</body>`,
    },
  ),
};

mkdirSync(OUT, { recursive: true });
for (const [name, data] of Object.entries(FIXTURES)) {
  writeFileSync(join(OUT, name), JSON.stringify(data, null, 2) + "\n");
  console.log(`wrote tests/fixtures/ingredients/${name}`);
}
