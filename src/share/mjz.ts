/**
 * Export a recipe as a `.mjz` archive: MuJoCo's zip container, which opens in
 * MuJoCo Live (live.mujoco.org) and any MuJoCo 3.14+ app. It holds the robot
 * and its environment as one `model.xml` at the archive root (the name
 * MuJoCo's own encoder uses). Programs and policies stay Paya-only: the
 * archive is the model, the link is the whole recipe.
 *
 * Pure: no DOM, no Three.js. The same recipe always gives the same bytes.
 */
import { envScene, findEnv } from "../envs";
import { humanoidScene } from "../robot/humanoidSpec";
import { SCENES } from "../scenes";
import { writeZip } from "./zip";
import type { ShareCore } from "./link";

/** The model's file name inside every archive we write. */
export const MJZ_ROOT = "model.xml";

export type MjzResult = { ok: true; fileName: string; bytes: Uint8Array; xml: string } | { ok: false; reason: string };

/** The MJCF a recipe's sim loads (robot in its environment, or a bundled scene), or why there is none. */
export function recipeModelXml(core: Pick<ShareCore, "robot" | "humanoid" | "env" | "scene">): { ok: true; xml: string; name: string } | { ok: false; reason: string } {
  if (core.humanoid) {
    const built = humanoidScene(findEnv(core.env), core.humanoid);
    if (!built.ok) return { ok: false, reason: `This humanoid can't be exported: ${built.errors[0] ?? "it isn't valid."}` };
    return { ok: true, xml: built.xml, name: core.humanoid.name };
  }
  if (core.robot) {
    const built = envScene(findEnv(core.env), core.robot);
    if (!built.ok) return { ok: false, reason: `This robot can't be exported: ${built.errors[0] ?? "it isn't valid."}` };
    return { ok: true, xml: built.xml, name: built.spec.name };
  }
  const scene = SCENES.find((s) => s.id === core.scene);
  if (!scene) return { ok: false, reason: "Only “My robot” and the bundled scenes can be exported." };
  return { ok: true, xml: scene.xml, name: scene.name };
}

/** A safe, readable file name: "Sensor bot" → "sensor-bot.mjz". */
export function mjzFileName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return `${slug || "paya-robot"}.mjz`;
}

const NOTE =
  "<!-- Made with Paya Sim. This file is the robot and its environment only: its program or trained policy stays in the Paya Sim recipe link. -->\n";

/** Build the `.mjz` for a recipe. */
export function recipeMjz(core: Pick<ShareCore, "robot" | "humanoid" | "env" | "scene">): MjzResult {
  const model = recipeModelXml(core);
  if (!model.ok) return model;
  const decl = /^\s*<\?xml[^>]*\?>\s*/.exec(model.xml);
  const xml = decl ? decl[0] + NOTE + model.xml.slice(decl[0].length) : NOTE + model.xml;
  const bytes = writeZip([{ name: MJZ_ROOT, data: new TextEncoder().encode(xml) }]);
  return { ok: true, fileName: mjzFileName(model.name), bytes, xml };
}
