/**
 * A3: MuJoCo Live interop.
 *
 * - The zip writer/reader (`src/share/zip.ts`): round trips, reads deflated
 *   archives like MuJoCo's own encoder writes, and refuses hostile archives
 *   (paths that escape, zip bombs, bad checksums, passwords, too many files).
 * - Recipe → `.mjz` (`src/share/mjz.ts`): MuJoCo 3.17.0's own archive reader
 *   opens our archive, and the model inside behaves exactly like the recipe's
 *   sim (bit-identical state after 1 s).
 * - Model sources (`src/robot/modelSource.ts`): https and github: links,
 *   `.xml` / `.mjz` / `.stl` model files become ingredients through the same
 *   gate (`validateIngredient`), and `.mjb` files are refused in plain words.
 */
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { TEMPLATES } from "../../src/robot/templates";
import { ENVIRONMENTS } from "../../src/envs";
import { SCENES } from "../../src/scenes";
import { crc32, readZip, safeEntryName, writeZip, type ZipEntry } from "../../src/share/zip";
import { MJZ_ROOT, mjzFileName, recipeModelXml, recipeMjz } from "../../src/share/mjz";
import { kindFromName, looksLikeMjb, parseModelSource, readModelFile, shapeFromModelXml, validateModelFile } from "../../src/robot/modelSource";
import { fromBase64, type IngredientCard, type IngredientPackage } from "../../src/robot/ingredient";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

const enc = new TextEncoder();
const reasons = (r: { ok: boolean; reasons?: string[] }) => (r.ok ? "" : r.reasons!.join(" | "));

/** A zip like other tools write: deflated entries, optional folder entries, arbitrary names. */
function deflatedZip(files: { name: string; data: Uint8Array; method?: 0 | 8; flags?: number; badCrc?: boolean; size?: number }[]): Uint8Array {
  const parts: Buffer[] = [];
  const cd: Buffer[] = [];
  let off = 0;
  for (const f of files) {
    const name = Buffer.from(f.name);
    const method = f.method ?? 8;
    const comp = method === 8 ? deflateRawSync(f.data) : Buffer.from(f.data);
    const crc = f.badCrc ? (crc32(f.data) ^ 1) >>> 0 : crc32(f.data);
    const size = f.size ?? f.data.length;
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(f.flags ?? 0, 6);
    h.writeUInt16LE(method, 8);
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(comp.length, 18);
    h.writeUInt32LE(size, 22);
    h.writeUInt16LE(name.length, 26);
    parts.push(h, name, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(f.flags ?? 0, 8);
    c.writeUInt16LE(method, 10);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(comp.length, 20);
    c.writeUInt32LE(size, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(off, 42);
    cd.push(c, name);
    off += 30 + name.length + comp.length;
  }
  const cdb = Buffer.concat(cd);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(files.length, 8);
  e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(cdb.length, 12);
  e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cdb, e]));
}

/** Load the model inside a `.mjz` with MuJoCo's own archive reader (path "<archive>/model.xml"). */
function loadWithMujoco(bytes: Uint8Array, root = MJZ_ROOT) {
  const vfs = new mj.MjVFS();
  try {
    vfs.addBuffer("recipe.mjz", bytes);
    return mj.MjModel.from_xml_path(`recipe.mjz/${root}`, vfs);
  } finally {
    vfs.delete();
  }
}

describe("zip", () => {
  it("crc32 matches the standard check value", () => {
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
  });

  it("writes and reads back files byte for byte, and the same files give the same bytes", async () => {
    const files: ZipEntry[] = [
      { name: "model.xml", data: enc.encode("<mujoco/>") },
      { name: "meshes/wheel.stl", data: Uint8Array.from({ length: 300 }, (_, i) => (i * 7) & 255) },
      { name: "ünïcode.txt", data: enc.encode("ok") },
    ];
    const a = writeZip(files);
    expect(Buffer.from(writeZip(files)).equals(Buffer.from(a))).toBe(true);
    const read = await readZip(a);
    expect(read.ok, reasons(read)).toBe(true);
    if (!read.ok) return;
    expect(read.value.map((e) => e.name)).toEqual(files.map((f) => f.name));
    read.value.forEach((e, i) => expect(Buffer.from(e.data).equals(Buffer.from(files[i]!.data))).toBe(true));
  });

  it("reads deflated archives and skips folder entries", async () => {
    const xml = enc.encode("<mujoco model='m'/>".repeat(50));
    const read = await readZip(deflatedZip([{ name: "assets/", data: new Uint8Array(), method: 0 }, { name: "model.xml", data: xml }]));
    expect(read.ok, reasons(read)).toBe(true);
    if (read.ok) expect(read.value.map((e) => e.name)).toEqual(["model.xml"]);
  });

  it.each([
    ["../evil.xml", /outside the archive/],
    ["/etc/passwd", /outside the archive/],
    ["a\\b.xml", /outside the archive/],
    ["C:/x.xml", /outside the archive/],
    ["a/./b.xml", /outside the archive/],
  ])("refuses the entry name %s", async (name, why) => {
    const read = await readZip(deflatedZip([{ name, data: enc.encode("x") }]));
    expect(read.ok).toBe(false);
    expect(reasons(read)).toMatch(why);
  });

  it("refuses a zip bomb before inflating it, and one that lies about its size", async () => {
    const big = new Uint8Array(3_000_000); // zeros: deflates to a few KB
    const bomb = await readZip(deflatedZip([{ name: "model.xml", data: big }]));
    expect(reasons(bomb)).toMatch(/too big once unpacked/);
    const liar = await readZip(deflatedZip([{ name: "model.xml", data: new Uint8Array(500_000), size: 10 }]));
    expect(reasons(liar)).toMatch(/doesn't unpack to its stated size/);
  });

  it("refuses bad checksums, passwords, too many files, duplicates and non-zips; never throws", async () => {
    expect(reasons(await readZip(deflatedZip([{ name: "a", data: enc.encode("x"), badCrc: true }])))).toMatch(/checksum/);
    expect(reasons(await readZip(deflatedZip([{ name: "a", data: enc.encode("x"), flags: 1 }])))).toMatch(/password/);
    const many = Array.from({ length: 65 }, (_, i) => ({ name: `f${i}`, data: enc.encode("x") }));
    expect(reasons(await readZip(deflatedZip(many)))).toMatch(/too many files/);
    expect(reasons(await readZip(deflatedZip([{ name: "a", data: enc.encode("1") }, { name: "a", data: enc.encode("2") }])))).toMatch(/twice/);
    expect(reasons(await readZip(enc.encode("not a zip")))).toMatch(/isn't a zip/);
    const good = writeZip([{ name: "model.xml", data: enc.encode("<mujoco/>") }]);
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 16) & 255;
    for (let i = 0; i < 300; i++) {
      const bytes = Uint8Array.from(good);
      for (let k = 0; k < 4; k++) bytes[4 + (rand() * 7919 + i) % (bytes.length - 4)] = rand();
      const cut = i % 5 === 0 ? bytes.subarray(0, rand() % bytes.length) : bytes;
      const r = await readZip(cut);
      expect(typeof r.ok).toBe("boolean");
    }
  });

  it("safe names keep ordinary paths", () => {
    expect(safeEntryName("meshes/wheel.stl")).toBe("meshes/wheel.stl");
    expect(safeEntryName("")).toBeNull();
  });
});

describe("recipe → .mjz", () => {
  it("every template in every environment opens with MuJoCo's own .mjz reader and runs identically", () => {
    for (const template of TEMPLATES) {
      for (const env of ENVIRONMENTS) {
        const mjz = recipeMjz({ robot: template.spec, env: env.id });
        expect(mjz.ok).toBe(true);
        if (!mjz.ok) continue;
        const original = recipeModelXml({ robot: template.spec, env: env.id });
        if (!original.ok) throw new Error("no model");
        const a = new Sim(mj, original.xml);
        const model = loadWithMujoco(mjz.bytes);
        const data = new mj.MjData(model);
        try {
          expect(model.nbody).toBe(a.model.nbody);
          expect(model.nu).toBe(a.model.nu);
          const nu = a.model.nu;
          for (let i = 0; i < nu; i++) {
            a.data.ctrl[i] = 5;
            data.ctrl[i] = 5;
          }
          a.advance(1);
          const steps = Math.round(1 / model.opt.timestep);
          for (let s = 0; s < steps; s++) mj.mj_step(model, data);
          expect(Array.from(data.qpos)).toEqual(Array.from(a.data.qpos));
          expect(a.instabilityCount()).toBe(0);
        } finally {
          data.delete();
          model.delete();
          a.dispose();
        }
      }
    }
  });

  it("bundled scenes export too; the archive is deterministic and holds only model.xml", async () => {
    for (const scene of SCENES) {
      const mjz = recipeMjz({ scene: scene.id });
      expect(mjz.ok).toBe(true);
      if (!mjz.ok) continue;
      const model = loadWithMujoco(mjz.bytes);
      expect(model.nbody).toBeGreaterThan(1);
      model.delete();
      const again = recipeMjz({ scene: scene.id });
      expect(again.ok && Buffer.from(again.bytes).equals(Buffer.from(mjz.bytes))).toBe(true);
      const read = await readZip(mjz.bytes);
      expect(read.ok && read.value.map((e) => e.name)).toEqual([MJZ_ROOT]);
      expect(mjz.xml).toContain("Made with Paya Sim");
    }
  });

  it("names files readably and refuses what it can't export", () => {
    expect(mjzFileName("Sensor bot")).toBe("sensor-bot.mjz");
    expect(mjzFileName("Crème brûlée!!")).toBe("creme-brulee.mjz");
    expect(mjzFileName("🤖")).toBe("paya-robot.mjz");
    expect(mjzFileName("x".repeat(100))).toBe(`${"x".repeat(40)}.mjz`);
    const bad = recipeMjz({ scene: "nope" });
    expect(bad.ok).toBe(false);
  });
});

const card: IngredientCard = { name: "Part", material: "plastic", attachments: [{ name: "base", pos: [0, 0, 0] }], joint: "none", collision: "box", license: "MIT" };
const bracketPkg = JSON.parse(readFileSync(new URL("../fixtures/ingredients/bracket-mjcf.json", import.meta.url), "utf8")) as IngredientPackage;
const wheelPkg = JSON.parse(readFileSync(new URL("../fixtures/ingredients/wheel-stl.json", import.meta.url), "utf8")) as IngredientPackage;
const wheelStl = fromBase64((wheelPkg.shape as { data: string }).data)!;

const partModel = (body: string, head = "") => `<?xml version="1.0"?>
<!-- a part, as MuJoCo Live would load it -->
<mujoco model="part">${head}
  <worldbody>
    <light pos="0 0 3"/>
    <geom name="floor" type="plane" size="1 1 0.1"/>
    <body name="part" pos="0 0 0.2">
      <freejoint/>
      ${body}
    </body>
  </worldbody>
</mujoco>`;

describe("model sources", () => {
  it("resolves github: shorthand and https links; refuses http, passwords and other schemes", () => {
    const gh = parseModelSource("github:google-deepmind/mujoco/main/model/humanoid/humanoid.xml");
    expect(gh).toEqual({ ok: true, value: { url: "https://raw.githubusercontent.com/google-deepmind/mujoco/main/model/humanoid/humanoid.xml", kind: "xml", name: "humanoid.xml" } });
    const pinned = parseModelSource("github:me/parts/0123456789abcdef0123456789abcdef01234567/wheel.mjz");
    expect(pinned.ok && pinned.value.kind).toBe("mjz");
    expect(parseModelSource(" https://huggingface.co/me/parts/resolve/abc/wheel.stl ")).toMatchObject({ ok: true, value: { kind: "stl", name: "wheel.stl" } });
    expect(reasons(parseModelSource("http://example.com/a.xml"))).toMatch(/isn't secure/);
    expect(reasons(parseModelSource("https://me:pw@example.com/a.xml"))).toMatch(/password/);
    expect(reasons(parseModelSource("javascript:alert(1)//a.xml"))).toMatch(/Only https/);
    expect(reasons(parseModelSource("github:me/repo/main"))).toMatch(/missing a part/);
    expect(reasons(parseModelSource("github:me/repo/main/../../x.xml"))).toMatch(/isn't valid/);
    expect(reasons(parseModelSource("github:-bad-/repo/main/x.xml"))).toMatch(/isn't valid/);
    expect(reasons(parseModelSource(""))).toMatch(/Paste a model link/);
  });

  it("refuses .mjb files by name and by content, in plain words", async () => {
    expect(reasons(parseModelSource("https://example.com/robot.mjb"))).toMatch(/compiled model that only works with one exact version of MuJoCo/);
    expect(reasons(kindFromName("robot.MJB"))).toMatch(/\.mjb/);
    expect(reasons(kindFromName("brain.pt"))).toMatch(/pickle/);
    // A real .mjb, made by this engine, renamed to .xml: refused by its content.
    const model = mj.MjModel.from_xml_string(partModel('<geom type="box" size="0.05 0.05 0.05"/>'));
    mj.mj_saveModel(model, "/tmp-test.mjb", null);
    model.delete();
    const mjb = Uint8Array.from(mj.FS.readFile("/tmp-test.mjb") as Uint8Array);
    mj.FS.unlink("/tmp-test.mjb");
    expect(looksLikeMjb(mjb)).toBe(true);
    expect(reasons(await readModelFile("robot.xml", mjb))).toMatch(/\.mjb/);
    expect(reasons(await readModelFile("robot.mjz", writeZip([{ name: "model.xml", data: enc.encode("<mujoco/>") }, { name: "m.mjb", data: mjb }])))).toMatch(/compiled \.mjb/);
  });

  it("a whole-model .xml with one body becomes an MJCF ingredient that passes the gate (degrees → radians)", async () => {
    const xml = partModel('<geom name="plate" type="box" size="0.03 0.02 0.003" euler="0 0 90"/><body name="arm" pos="0 0 0.01"><joint name="j" type="hinge" axis="0 1 0" range="-90 45"/><geom type="capsule" size="0.005" fromto="0 0 0 0 0 0.05"/></body>');
    const shape = shapeFromModelXml(xml, "part.xml", new Map());
    expect(shape.ok, reasons(shape)).toBe(true);
    if (!shape.ok || shape.value.shape.kind !== "mjcf") return;
    expect(shape.value.shape.xml).not.toContain("freejoint");
    expect(shape.value.shape.xml).toContain(`euler="0 0 ${Math.PI / 2}"`);
    expect(shape.value.shape.xml).toContain(`range="${-Math.PI / 2} ${Math.PI / 4}"`);
    const spring = shapeFromModelXml(partModel('<geom type="box" size=".05 .05 .05"/><body><joint type="hinge" springref="90" stiffness="1"/><geom type="sphere" size=".01"/></body><body><joint type="slide" range="0 0.1" springref="0.05"/><geom type="sphere" size=".01"/></body>'), "p.xml", new Map());
    expect(spring.ok && spring.value.shape.kind === "mjcf" && spring.value.shape.xml).toContain(`springref="${Math.PI / 2}"`);
    // Slide joints are in metres: untouched.
    expect(spring.ok && spring.value.shape.kind === "mjcf" && spring.value.shape.xml).toContain('range="0 0.1" springref="0.05"');
    const valid = await validateModelFile(mj, "part.xml", enc.encode(xml), card);
    expect(valid.ok, reasons(valid)).toBe(true);
    // With angle="radian", values pass through unchanged.
    const rad = shapeFromModelXml(partModel('<geom type="box" size="0.03 0.02 0.003" euler="0 0 1.5"/>', '\n  <compiler angle="radian"/>'), "p.xml", new Map());
    expect(rad.ok && rad.value.shape.kind === "mjcf" && rad.value.shape.xml).toContain('euler="0 0 1.5"');
  });

  it("the bracket fixture, packed in a deflated .mjz, gives the same ingredient as its package", async () => {
    const xml = partModel((bracketPkg.shape as { xml: string }).xml, '\n  <compiler angle="radian"/>');
    const mjz = deflatedZip([{ name: "model.xml", data: enc.encode(xml) }]);
    const valid = await validateModelFile(mj, "bracket.mjz", mjz, bracketPkg.card);
    expect(valid.ok, reasons(valid)).toBe(true);
    if (!valid.ok) return;
    const direct = await import("../../src/robot/ingredient").then((m) => m.validateIngredient(mj, JSON.stringify(bracketPkg)));
    expect(direct.ok).toBe(true);
    if (direct.ok) expect(valid.value.drop.mass).toBe(direct.value.drop.mass);
  });

  it("a .mjz whose body is one STL mesh gives an STL ingredient with the mesh's scale; the same archive opens in MuJoCo", async () => {
    const xml = partModel('<geom type="mesh" mesh="wheel"/>', '\n  <compiler meshdir="meshes"/>\n  <asset><mesh name="wheel" file="wheel.stl" scale="0.001 0.001 0.001"/></asset>');
    const mjz = writeZip([{ name: "model.xml", data: enc.encode(xml) }, { name: "meshes/wheel.stl", data: wheelStl }]);
    const model = loadWithMujoco(mjz);
    expect(model.nmesh).toBe(1);
    model.delete();
    const shape = await readModelFile("wheel.mjz", mjz);
    expect(shape.ok, reasons(shape)).toBe(true);
    if (!shape.ok) return;
    expect(shape.value.scale).toBe(0.001);
    expect(shape.value.from).toBe("meshes/wheel.stl");
    const valid = await validateModelFile(mj, "wheel.mjz", mjz, { ...wheelPkg.card, scale: undefined });
    expect(valid.ok, reasons(valid)).toBe(true);
    // An STL uploaded on its own goes through the same gate.
    expect((await validateModelFile(mj, "wheel.stl", wheelStl, wheelPkg.card)).ok).toBe(true);
  });

  it.each([
    ["two top-level bodies", partModel('<geom type="box" size=".05 .05 .05"/></body><body name="b2"><geom type="box" size=".05 .05 .05"/>'), /2 separate parts/],
    ["no body", `<mujoco><worldbody><geom type="plane" size="1 1 .1"/></worldbody></mujoco>`, /no <body>/],
    ["an include", `<mujoco><include file="other.xml"/><worldbody><body><geom type="box" size=".05 .05 .05"/></body></worldbody></mujoco>`, /includes other model files/],
    ["default classes", partModel('<geom class="x" size=".05 .05 .05"/>', '\n  <default><geom type="box"/></default>'), /shared settings/],
    ["a mesh file that isn't there", partModel('<geom type="mesh" mesh="m"/>', '<asset><mesh name="m" file="m.stl"/></asset>'), /isn't included/],
    ["an OBJ mesh", partModel('<geom type="mesh" mesh="m"/>', '<asset><mesh name="m" file="m.obj"/></asset>'), /isn't an STL/],
    ["a plugin", partModel('<geom type="box" size=".05 .05 .05"/>', '<extension><plugin plugin="x"/></extension>'), /plugins/],
    ["a doctype", `<!DOCTYPE x [<!ENTITY a "b">]><mujoco/>`, /doctype/],
    ["not MuJoCo", `<robot name="r"><link name="a"/></robot>`, /isn't a MuJoCo model/],
    ["a hinge on the top body", partModel('<joint type="hinge"/><geom type="box" size=".05 .05 .05"/>'), /joint/],
    ["broken XML", "<mujoco><worldbody>", /never closed/],
    ["a custom euler order", partModel('<geom type="box" size=".05 .05 .05"/>', '<compiler eulerseq="zyx"/>'), /Euler angle order/],
    ["extrinsic XYZ euler order", partModel('<geom type="box" size=".05 .05 .05"/>', '<compiler eulerseq="XYZ"/>'), /Euler angle order/],
    ["two compiler settings", partModel('<geom type="box" size=".05 .05 .05"/>', '<compiler angle="radian"/><compiler angle="degree"/>'), /more than one <compiler>/],
    ["a mesh moved inside the part", partModel('<geom type="mesh" mesh="m" pos="0 0 0.1"/>', '<asset><mesh name="m" file="m.stl"/></asset>'), /moved or turned/],
    ["a mesh plus a site", partModel('<geom type="mesh" mesh="m"/><site name="s"/>', '<asset><mesh name="m" file="m.stl"/></asset>'), /mesh plus other/],
    ["a re-centred mesh", partModel('<geom type="mesh" mesh="m"/>', '<asset><mesh name="m" file="m.stl" refpos="0 0 1"/></asset>'), /re-centred/],
  ])("refuses a model with %s, in plain words", async (_label, xml, why) => {
    const r = await readModelFile("part.xml", enc.encode(xml));
    expect(r.ok).toBe(false);
    expect(reasons(r)).toMatch(why);
  });

  it("refuses archives without a clear model file, programs, and fake .mjz files", async () => {
    const two = writeZip([{ name: "a.xml", data: enc.encode("<mujoco/>") }, { name: "b.xml", data: enc.encode("<mujoco/>") }]);
    expect(reasons(await readModelFile("x.mjz", two))).toMatch(/several model files/);
    expect(reasons(await readModelFile("x.mjz", writeZip([{ name: "readme.txt", data: enc.encode("hi") }])))).toMatch(/no model file/);
    const elf = Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 1, 2, 3]);
    expect(reasons(await readModelFile("x.mjz", writeZip([{ name: "model.xml", data: enc.encode("<mujoco/>") }, { name: "run", data: elf }])))).toMatch(/Linux program/);
    expect(reasons(await readModelFile("x.mjz", enc.encode("<mujoco/>")))).toMatch(/isn't a zip archive/);
    expect(reasons(await readModelFile("x.stl", elf))).toMatch(/Linux program/);
    expect(reasons(await readModelFile("big.stl", new Uint8Array(1_500_000)))).toMatch(/mesh "big.stl" is too big/);
  });
});
