/**
 * Find where a syntax error is. `new Function` throws a SyntaxError without
 * a line number in most browsers, so the worker re-parses failing code with
 * acorn to point beginners at the right line. Only the worker imports this.
 */
import { parse } from "acorn";

export function locateSyntaxError(code: string): { line: number; message: string } | null {
  try {
    // Same line numbering as the program wrapper: "use strict" on line 1, no newline.
    parse('"use strict";' + code, { ecmaVersion: "latest", sourceType: "script" });
    return null;
  } catch (err) {
    const loc = (err as { loc?: { line?: unknown } }).loc;
    if (!(err instanceof SyntaxError) || typeof loc?.line !== "number") return null;
    return { line: loc.line, message: err.message.replace(/\s*\(\d+:\d+\)$/, "") };
  }
}

/**
 * Check that `code` reads as a strict function body (a program's whole
 * text), so the QuickJS runner's wrapper can't be stepped out of
 * (./quickProgram.ts). The line is the user's own.
 */
export function checkProgramBody(code: string): { line: number; message: string } | null {
  try {
    parse('"use strict";' + code, { ecmaVersion: "latest", sourceType: "script", allowReturnOutsideFunction: true });
    return null;
  } catch (err) {
    const loc = (err as { loc?: { line?: unknown } }).loc;
    const message = err instanceof Error ? err.message.replace(/\s*\(\d+:\d+\)$/, "") : String(err);
    return { line: typeof loc?.line === "number" ? loc.line : 1, message };
  }
}

interface AstNode {
  type: string;
  start: number;
  end: number;
  callee?: AstNode;
  [key: string]: unknown;
}

/**
 * The source text of the function called at `line`:`column` (1-based, the
 * position of its opening bracket, as QuickJS reports a "not a function"
 * error), so the message can say which name was wrong. Null if there's no
 * call there, or it's long.
 */
export function calleeAt(code: string, line: number, column: number): string | null {
  const lines = code.split("\n");
  if (line < 1 || line > lines.length || column < 1) return null;
  let offset = column - 1;
  for (let i = 0; i < line - 1; i++) offset += lines[i]!.length + 1;
  let ast: AstNode;
  try {
    ast = parse(code, { ecmaVersion: "latest", sourceType: "script", allowReturnOutsideFunction: true }) as unknown as AstNode;
  } catch {
    return null;
  }
  let found: AstNode | null = null;
  const visit = (node: AstNode): void => {
    if (found || node.start > offset || node.end <= offset) return;
    if ((node.type === "CallExpression" || node.type === "NewExpression") && node.callee) {
      const between = code.slice(node.callee.end, offset + 1);
      if (/^\s*(\?\.)?\s*\($/.test(between)) found = node.callee;
    }
    for (const value of Object.values(node)) {
      const kids = Array.isArray(value) ? value : [value];
      for (const kid of kids) if (kid && typeof kid === "object" && typeof (kid as AstNode).type === "string") visit(kid as AstNode);
    }
  };
  visit(ast);
  const node = found as AstNode | null;
  if (!node) return null;
  const text = code.slice(node.start, node.end).replace(/\s+/g, " ");
  return text.length <= 60 ? text : null;
}
