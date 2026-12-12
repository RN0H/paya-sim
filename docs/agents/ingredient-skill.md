---
name: paya-ingredient
description: Make a part (an "ingredient") for the Paya Sim robot simulator as one JSON file, and check it on the person's own computer with the paya-ingredient checker before handing it over.
---

# Making a Paya Sim ingredient: a guide for AI agents

You are an AI agent working for one person. They want a new **ingredient**
(a part: a wheel, a bracket, a sensor mount, a body shell) to use in
Paya Sim, a robot simulator that runs in a web browser.
This guide teaches you the ingredient rules and how to check your work on
the person's own computer before you hand it over.

You work only for this person. Nothing you make is sent to Paya Sim: you
give the file to the person, they add it in their own browser, and it stays
there, private, until they decide to share it.

## The short version

1. Get the checker (see "Get the checker").
2. Make the part's shape: an STL mesh, or an MJCF fragment.
3. Write its card: name, material, where it attaches, how it moves, its
   collision shape and license. `node paya-ingredient.mjs card` prints a
   starter card.
4. Pack and check it: `node paya-ingredient.mjs pack wheel.stl --card card.json`.
5. If it's refused, fix every reason it prints and run it again. **Never hand
   over a file the checker refused.**
6. Hand the `.ingredient.json` file to the person and tell them: "Open Paya
   Sim, tap **Open file** (or drop the file on the page). It shows up under
   **My ingredients** in **Build**."

## Working with the person

- Ask what the part is for, roughly how big it is, what it's made of, and
  which license they want (if they don't know, suggest `CC-BY-4.0`: anyone
  may use it if they credit the maker).
- Use plain words with them. Say "attachment point", not "site frame";
  "how it moves", not "joint type".
- Don't upload the part anywhere, and don't add anything to the file beyond
  the fields below: the checker refuses unknown fields.
- The checker's messages are written for you. When you tell the person
  what happened, use your own plain words: what was wrong and what you
  changed to fix it.

## Get the checker

The checker runs the same checks Paya Sim runs before it accepts a part
(the same code, and the same MuJoCo physics engine, version 3.17.0). It
needs [Node.js](https://nodejs.org) 20 or newer and works offline.

**From the Paya Sim site** (no account, nothing to install but Node).
Wherever the person opens Paya Sim, the checker sits beside it under
`tools/`. If the page is at `http://192.168.1.20:4173/pai-sim/`, download
these two files into one folder:

```sh
curl -fO http://192.168.1.20:4173/pai-sim/tools/paya-ingredient.mjs
curl -fO http://192.168.1.20:4173/pai-sim/tools/mujoco.wasm
node paya-ingredient.mjs help
```

If `curl` reports a 404, the site hasn't been built with the checker yet:
ask the person to run `npm run build` where Paya Sim lives (or serve it
with `npm run build && npm run preview -- --host`). If `node` says
`SyntaxError: Unexpected token '<'`, what you downloaded is a web page, not
the checker: check the address.

**In a copy of the Paya Sim repository:** `npm ci`, then
`npm run ingredient -- help` (everything after `--` goes to the checker;
file names are read from the folder you run it in).

### Commands

| Command | What it does |
|---|---|
| `check <file.json>...` | Checks one or more ingredient files. |
| `pack <model> --card <card.json> [--out <file>] [--force]` | Turns an `.stl`, `.xml` (a whole MuJoCo model with one top-level body; `.mjcf` works too) or `.mjz` (`.zip`) file plus a card into one ingredient file, checks it, and writes it only if it passes. The default name is `<model name>.ingredient.json` next to the model; an existing file is only replaced with `--force`. |
| `card [--mjcf]` | Prints a starter card for an STL part (or an MJCF part with `--mjcf`). |

Add `--json` to `check` or `pack` to get one JSON object on standard
output, whatever happens:
`{ "ok": true|false, "results": [{ "file", "ok", "reasons": [...], "details": [...], "name", "massKg", "triangles", "notes" }] }`,
or `{ "ok": false, "error": "..." }` for a usage or file problem.
`details` appears only when the physics engine itself refused the part: it
holds the engine's own words behind the plain reason (the checker also
prints them as "The physics engine said: …"), in case they help you find
the value to fix. Names in them start with `ing_` (the checker's own prefix),
and they never give a line number, since the engine checks the part inside
a test scene, not your file as written.

Exit codes: **0** accepted, **1** refused (the reasons are printed, one per
line, in plain language), **2** a usage or file problem (a typo in the
command, a missing file, an output file that already exists), **3**
something broke inside the checker.

## The ingredient file

One JSON file (UTF-8, at most 2 MB):

```json
{
  "format": "paya-ingredient",
  "version": 1,
  "card": { "...": "see The card" },
  "shape": { "kind": "stl", "data": "<the STL file, base64>" }
}
```

`shape` is either `{ "kind": "stl", "data": "<base64>" }` (binary or ASCII
STL; line-wrapped base64 is fine) or `{ "kind": "mjcf", "xml": "<the
fragment>" }`. Nothing else may be in the file.

**Units:** metres, kilograms, and angles in **radians**, also in the
package's MJCF fragment (where MuJoCo would normally read degrees). A whole
MuJoCo model you `pack` is different: it's read the way MuJoCo reads it
(degrees unless it has `<compiler angle="radian"/>`), and its angles are
converted to radians in the package. `pack` prints a note saying so. Up is +z. Positions are in the part's
own frame: its origin is the point that sits on the robot.

## The card

| Field | Required | What it is |
|---|---|---|
| `name` | yes | Shown to people. At most 40 ordinary characters. |
| `material` | yes for MJCF; this or `mass` for STL | One of `foam`, `wood`, `rubber`, `plastic`, `aluminium`, `steel`. Mass and inertia are computed from the shape and the material's density. |
| `mass` | STL only, optional | Total mass in kg (0.001 to 50). Wins over the material. |
| `attachments` | yes | 1 to 16 points where the part connects to a robot: `{ "name": "mount", "pos": [x, y, z], "axis": [x, y, z] }`. Names use letters, digits, `-` and `_`. each number in `pos` is between -2 and 2 m. `axis` (optional, default +z) is the direction of the joint or the mounting face, any non-zero length. |
| `joint` | yes | How the part moves relative to what it's attached to: `none` (fixed), `hinge` (turns, like a wheel), `slide` (moves in a line). |
| `collision` | yes | The simple shape used for bumping into things: `box`, `sphere`, `cylinder`, `capsule`, or `convex` (the mesh's convex hull; STL only). MJCF parts collide with their own geoms: pick the closest primitive. |
| `license` | yes | How others may use the part, like `CC-BY-4.0`, `CC0-1.0` or `MIT`. At most 64 plain characters. |
| `scale` | STL only, optional | STL units to metres: `0.001` for a mesh in millimetres. Above 0, at most 10. |

An example card for a wheel modelled in millimetres:

<!-- example:card-stl -->
```json
{
  "name": "Chunky wheel",
  "material": "rubber",
  "attachments": [{ "name": "axle", "pos": [0, 0, 0], "axis": [0, 1, 0] }],
  "joint": "hinge",
  "collision": "cylinder",
  "license": "CC-BY-4.0",
  "scale": 0.001
}
```

## Limits

| Limit | Value |
|---|---|
| Ingredient file | 2 MB |
| STL mesh | 1.4 MB, 20,000 triangles |
| STL mesh size | at most 2 m across, at least 2 mm |
| Mass | 0.001 kg to 50 kg |
| Attachment points | 16 |
| MJCF fragment | 100,000 characters, 200 elements, nested at most 12 deep |
| Name, license | 40 characters, 64 characters |

If a mesh is too detailed, simplify ("decimate") it in a 3D tool rather
than cutting parts off.

## STL parts

- The mesh should be closed and have some thickness in every direction.
- Attachment points are in the mesh's own coordinates, after `scale`.
- Most CAD tools export millimetres: set `"scale": 0.001`.

## MJCF parts

The fragment is the *contents* of the part's body, written with only these
elements and attributes (anything else is refused):

| Element | Attributes |
|---|---|
| `geom` | `name`, `type` (`sphere`, `capsule`, `ellipsoid`, `cylinder`, `box`), `pos`, `quat`, `euler`, `axisangle`, `size`, `fromto`, `mass`, `density`, `friction`, `rgba` |
| `site` | `name`, `type`, `pos`, `quat`, `euler`, `axisangle`, `size`, `rgba` |
| `body` | `name`, `pos`, `quat`, `euler`, `axisangle` (and children) |
| `joint` | `name`, `type` (`hinge`, `slide`, `ball`), `limited`, `pos`, `axis`, `range`, `damping`, `stiffness`, `armature`, `frictionloss`, `springref` |
| `inertial` | `pos`, `quat`, `mass`, `diaginertia`, `fullinertia` |

- Values are numbers, or keywords: geom and site `type` as listed for
  `geom`, joint `type` as listed, and `limited` is `true`, `false` or
  `auto`. Names use letters, digits,
  `-` and `_`. No meshes, assets, includes, plugins, `freejoint`, defaults,
  text or entities. Comments are allowed and ignored.
- A `joint` may only go inside a child `body` (it joins that body to the
  part). How the whole part moves on the robot is the card's `joint`.
- A limited joint's `range` should include 0. The part starts at 0 (as
  the file draws it); a joint that starts outside its range jumps into it
  on the first step, and if that kicks the robot, Paya Sim refuses the part
  when it's put on. The headless checker can't see this, because it checks
  the part on its own, not on a robot.
- The card needs a `material` (geoms without their own `mass` or `density`
  are made of it) and no `mass`; to set exact masses, put `mass` on geoms.
- At least one geom.
- Keep the part under 2 m across, like an STL part: the drop test refuses
  parts that are far too big.

A complete MJCF ingredient that passes the checker:

<!-- example:package -->
```json
{
  "format": "paya-ingredient",
  "version": 1,
  "card": {
    "name": "Sensor mast",
    "material": "plastic",
    "attachments": [
      { "name": "base", "pos": [0, 0, 0], "axis": [0, 0, -1] },
      { "name": "top", "pos": [0, 0, 0.12], "axis": [0, 0, 1] }
    ],
    "joint": "none",
    "collision": "cylinder",
    "license": "CC-BY-4.0"
  },
  "shape": {
    "kind": "mjcf",
    "xml": "<geom name=\"foot\" type=\"box\" size=\"0.03 0.03 0.004\" pos=\"0 0 0.004\"/>\n<geom name=\"pole\" type=\"cylinder\" size=\"0.006 0.056\" pos=\"0 0 0.064\"/>\n<site name=\"top\" pos=\"0 0 0.12\" size=\"0.005\"/>"
  }
}
```

## What the checker does

In order: the file is an ingredient and not something else (a program, an
archive, a Python pickle); every field is known and within limits; the mesh
or MJCF is readable and uses only the allowed elements; then a **drop
test**: the part is dropped on an empty floor for 2 simulated seconds and
must stay stable, with a valid mass and inertia, without falling through the
floor or flying off. A part that fails the drop test usually has a joint
that's too stiff, a mass that's far too small for its size, or a collision
shape that doesn't match it.

## After the hand-over

The person adds the file in Paya Sim with **Open file** or by dropping it on
the page. Paya Sim checks it again (the same checks) and keeps it only in
that browser, under **My ingredients** in **Build**. Publishing an
ingredient for other people is something the person does themselves, when
they choose to; don't do it for them.
