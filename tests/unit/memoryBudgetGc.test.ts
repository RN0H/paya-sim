/**
 * #84: memory a program lets go of is given back to its budget once the
 * garbage collector frees it (src/control/memoryBudget.ts), so a program
 * that makes a big array on every tick and drops it keeps running. In its
 * own file (its own process) so other tests' realms don't change when the
 * collector runs. vite.config.ts runs the unit tests with --expose-gc.
 */
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { MEMORY_MESSAGE } from "../../src/control/api";
import { installMemoryBudget } from "../../src/control/memoryBudget";

const MB = 1024 * 1024;

function realm(budget: number) {
  const ctx = createContext({});
  const meter = installMemoryBudget(runInContext("globalThis", ctx) as Record<string, unknown>, budget, MEMORY_MESSAGE);
  return { meter, run: (code: string) => runInContext(code, ctx) as unknown };
}

describe("memory budget: garbage collection", () => {
  it("memory the program drops is given back once it's collected", async () => {
    // Needs a garbage collector we can call: vite.config.ts runs the unit tests with --expose-gc.
    const gc = (globalThis as { gc?: () => void }).gc;
    expect(typeof gc).toBe("function");
    if (!gc) return;
    const { meter, run } = realm(10 * MB);
    // 50 MB made and dropped, 1 MB at a time: never over 10 MB at once. When the
    // count gets close, collect and wait for the collector to report what it freed.
    for (let i = 0; i < 50; i++) {
      for (let wait = 0; wait < 100 && meter.used + MB > 10 * MB; wait++) {
        gc();
        await new Promise((r) => setTimeout(r, 10));
      }
      run("new Float64Array(1 << 17)");
    }
    expect(meter.tripped).toBe(false);
    for (let wait = 0; wait < 100 && meter.used > 0; wait++) {
      gc();
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(meter.used).toBe(0);
  });
});
