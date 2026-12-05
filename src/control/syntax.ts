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
