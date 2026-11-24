/**
 * What the code editor starts with, and how to tell a program nobody wrote
 * apart from a real one (#89): a share link shouldn't offer "Run its
 * program" for placeholder code the sharer never touched.
 *
 * Pure logic: no Blockly, no DOM (the blocks starter's generated code is a
 * constant here; tests/unit/starters.test.ts checks it against blocks.ts).
 */

/** What the code editor starts with. */
export const STARTER_CODE = `// Your robot's program. Pick an example above, or write your own.
// Top-level code runs once; loop() runs 50 times a second.

function loop() {
  robot.setWheels(0.5, 0.5); // both wheels half speed forward
}
`;

/** What the code editor starts with in Python. */
export const STARTER_PYTHON = `# Your robot's program in Python. Pick an example above, or write your own.
# Top-level code runs once; loop() runs 50 times a second.

def loop():
    robot.set_wheels(0.5, 0.5)  # both wheels half speed forward
`;

/** The code the Blocks view generates from its starter blocks (`blocksToCode(STARTER_BLOCKS)`). */
export const STARTER_BLOCKS_CODE =
  "// Made from your blocks. You can edit it here,\n// but the blocks won't change to match.\nfunction loop() {\n  robot.setWheels(0.5, 0.5);\n}\n";

/** A program as the code panel and share links hold it (structural, so this file needn't import share/). */
export interface ProgramLike {
  language: string;
  code: string;
  blocks?: unknown;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * Stacks of blocks lying on a saved workspace (`blocks.blocks` in Blockly's
 * JSON): hats and loose blocks. The starter has one, its "every tick" hat.
 * Counting stacks, not blocks, keeps this independent of how Blockly saves
 * number inputs (as shadows or as blocks).
 */
export function countStacks(json: unknown): number {
  const blocks = isObject(json) && isObject(json.blocks) ? json.blocks.blocks : undefined;
  return Array.isArray(blocks) ? blocks.length : 0;
}

/** Same text, ignoring line-ending style and blank space at the ends (editors and copies change those). */
const same = (a: string, b: string): boolean => a.replace(/\r\n?/g, "\n").trim() === b.replace(/\r\n?/g, "\n").trim();

/**
 * Whether a program is just the editor's starting point: the starter code in
 * JavaScript or Python, or the untouched starter blocks. Blocks count as the
 * starter only when they make the starter's code and nothing else lies
 * on the workspace (an unfinished workspace is still the sharer's work).
 */
export function isStarterProgram(p: ProgramLike): boolean {
  if (p.blocks !== undefined) return same(p.code, STARTER_BLOCKS_CODE) && countStacks(p.blocks) === 1;
  if (p.language === "python") return same(p.code, STARTER_PYTHON);
  // Opening Blocks and going back to Code leaves the starter blocks' code in the editor.
  return same(p.code, STARTER_CODE) || same(p.code, STARTER_BLOCKS_CODE);
}
