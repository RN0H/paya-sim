// #89: the editor's starting point isn't a program anyone shared, and a brain leads the Remix bar.
import { describe, expect, it } from "vitest";
import { blocksToCode, BLOCK_EXAMPLES, STARTER_BLOCKS } from "../../src/control/blocks";
import { EXAMPLES } from "../../src/control/examples";
import { countStacks, isStarterProgram, STARTER_BLOCKS_CODE, STARTER_CODE, STARTER_PYTHON } from "../../src/control/starters";
import { stripBlockIds } from "../../src/share/link";
import { remixActions, runLabel, RUN_INSTEAD_LABEL, RUN_LABEL } from "../../src/ui/remixActions";

describe("isStarterProgram", () => {
  it("knows the starter code in each language", () => {
    expect(isStarterProgram({ language: "javascript", code: STARTER_CODE })).toBe(true);
    expect(isStarterProgram({ language: "python", code: STARTER_PYTHON })).toBe(true);
    // Line endings and blank space at the ends don't make it someone's program.
    expect(isStarterProgram({ language: "javascript", code: `\n${STARTER_CODE.replace(/\n/g, "\r\n")}  \n` })).toBe(true);
  });

  it("the blocks starter's code is what blocks.ts generates for it", () => {
    expect(blocksToCode(STARTER_BLOCKS)).toBe(STARTER_BLOCKS_CODE);
    expect(countStacks(STARTER_BLOCKS)).toBe(1);
    expect(isStarterProgram({ language: "javascript", code: STARTER_BLOCKS_CODE, blocks: STARTER_BLOCKS })).toBe(true);
    expect(isStarterProgram({ language: "javascript", code: STARTER_BLOCKS_CODE, blocks: stripBlockIds(STARTER_BLOCKS) })).toBe(true);
    // Blocks → back to Code without editing: the editor holds the blocks' code, with no blocks.
    expect(isStarterProgram({ language: "javascript", code: STARTER_BLOCKS_CODE })).toBe(true);
    expect(isStarterProgram({ language: "python", code: STARTER_BLOCKS_CODE })).toBe(false);
  });

  it("any change makes it the sharer's program", () => {
    expect(isStarterProgram({ language: "javascript", code: STARTER_CODE.replace("0.5, 0.5", "0.5, 0.4") })).toBe(false);
    expect(isStarterProgram({ language: "javascript", code: STARTER_CODE + "// mine\n" })).toBe(false);
    expect(isStarterProgram({ language: "javascript", code: "function loop() { robot.setWheels(0.5, 0.5); }\n" })).toBe(false);
    expect(isStarterProgram({ language: "javascript", code: "" })).toBe(false);
    // The right text in the wrong language isn't the starter either.
    expect(isStarterProgram({ language: "python", code: STARTER_CODE })).toBe(false);
    expect(isStarterProgram({ language: "javascript", code: STARTER_PYTHON })).toBe(false);
  });

  it("blocks with extra loose blocks lying around are the sharer's work", () => {
    const ws = structuredClone(STARTER_BLOCKS) as { blocks: { blocks: unknown[] } };
    ws.blocks.blocks.push({ type: "math_number", x: 200, y: 200, fields: { NUM: 3 } });
    expect(countStacks(ws)).toBe(2);
    // Loose blocks don't run, so the code is still the starter's.
    expect(blocksToCode(ws)).toBe(STARTER_BLOCKS_CODE);
    expect(isStarterProgram({ language: "javascript", code: STARTER_BLOCKS_CODE, blocks: ws })).toBe(false);
  });

  it("no example program counts as the starter", () => {
    for (const ex of EXAMPLES) {
      expect(isStarterProgram({ language: "javascript", code: ex.code }), ex.id).toBe(false);
      const blocks = BLOCK_EXAMPLES[ex.id];
      if (blocks) expect(isStarterProgram({ language: "javascript", code: blocksToCode(blocks), blocks }), ex.id).toBe(false);
    }
  });
});

describe("remixActions", () => {
  const order = (has: { run: boolean; watch: boolean; check: boolean }) => remixActions(has).map((b) => (b.primary ? `*${b.action}` : b.action));

  it("a brain leads: Check when there's a claim, else Watch; the program follows", () => {
    expect(order({ run: true, watch: true, check: true })).toEqual(["*check", "watch", "run"]);
    expect(order({ run: true, watch: true, check: false })).toEqual(["*watch", "run"]);
    expect(order({ run: false, watch: true, check: true })).toEqual(["*check", "watch"]);
    expect(order({ run: false, watch: true, check: false })).toEqual(["*watch"]);
  });

  it("without a brain the program leads, as before", () => {
    expect(order({ run: true, watch: false, check: false })).toEqual(["*run"]);
    expect(order({ run: false, watch: false, check: false })).toEqual([]);
  });

  it("exactly one action leads whenever there are any", () => {
    for (const run of [false, true])
      for (const watch of [false, true])
        for (const check of [false, true]) {
          const bs = remixActions({ run, watch, check });
          expect(bs.filter((b) => b.primary).length).toBe(bs.length ? 1 : 0);
          expect(bs[0]?.primary ?? true).toBe(true);
        }
  });

  it("the program is offered as an alternative beside a brain", () => {
    expect(runLabel(false)).toBe(RUN_LABEL);
    expect(runLabel(true)).toBe(RUN_INSTEAD_LABEL);
    expect(RUN_INSTEAD_LABEL.startsWith(RUN_LABEL)).toBe(true);
  });
});
