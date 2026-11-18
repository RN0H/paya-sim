/**
 * A9 (agent route): the built site serves the ingredient checker and the
 * agent guide under tools/, as docs/agents/ingredient-skill.md tells agents.
 * (The checker itself is tested with Node in tests/unit/ingredientCli.test.ts.)
 */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("the site serves the ingredient checker, MuJoCo's wasm and the agent guide under tools/", async ({ request }) => {
  const guide = await request.get("tools/ingredient-skill.md");
  expect(guide.status()).toBe(200);
  expect(await guide.text()).toBe(readFileSync(new URL("../../docs/agents/ingredient-skill.md", import.meta.url), "utf8"));

  const tool = await request.get("tools/paya-ingredient.mjs");
  expect(tool.status()).toBe(200);
  expect(await tool.text()).toContain("paya-ingredient: check Paya Sim ingredient files");

  const wasm = await request.get("tools/mujoco.wasm");
  expect(wasm.status()).toBe(200);
  const bytes = await wasm.body();
  expect([...bytes.subarray(0, 4)]).toEqual([0x00, 0x61, 0x73, 0x6d]);
});
