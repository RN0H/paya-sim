/**
 * #174: JavaScript programs run inside QuickJS with a hard memory cap. The
 * same behaviour as the browser-engine runner (tests/unit/control.test.ts),
 * plus the cap: plain arrays, objects and strings can no longer grow the tab
 * without limit, and catching the error doesn't help.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { CONTROL_HZ, formatProgramError, MAX_LOG_LINES, MEMORY_MESSAGE, type Reply, type TickMessage } from "../../src/control/api";
import { memoryPages, QuickProgramRunner, RECURSION_MESSAGE, startQuickEngine, type QuickHost } from "../../src/control/quickProgram";
import { calleeAt, checkProgramBody } from "../../src/control/syntax";
import { ALLOWED_GLOBALS } from "../../src/control/workerSafety";
import { BLOCK_EXAMPLES, blocksToCode } from "../../src/control/blocks";
import { EXAMPLES } from "../../src/control/examples";
import { ProgramRunner } from "../../src/control/program";
import { runInline } from "../../src/control/controller";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { SENSORS_XML } from "../../src/scenes/sensors";

let wasm: WebAssembly.Module;
let mj: Mujoco;
const runners: QuickProgramRunner[] = [];

beforeAll(async () => {
  const require = createRequire(import.meta.url);
  mj = await loadEngine();
  wasm = await WebAssembly.compile(readFileSync(require.resolve("@jitl/quickjs-wasmfile-release-sync/wasm")));
});
afterEach(() => {
  while (runners.length) runners.pop()!.dispose();
});

const HOST: QuickHost = {
  now: () => 12.5,
  timeOrigin: 1000,
  randomBytes: (n) => new Uint8Array(n).map((_, i) => (i * 37 + 11) & 255),
  navigator: { userAgent: "test-agent", language: "en", languages: ["en", "fr"] },
};

async function runner(budget?: number): Promise<QuickProgramRunner> {
  const r = new QuickProgramRunner(await startQuickEngine(wasm, budget), HOST, { checkSyntax: checkProgramBody, calleeAt });
  runners.push(r);
  return r;
}

/** Feed a runner ticks by hand. */
async function ticker(code: string, sensors: Record<string, number> = { distance: 0.5 }, budget?: number) {
  const r = await runner(budget);
  let seq = 0;
  return (time = seq / CONTROL_HZ): Reply => {
    const msg: TickMessage = { type: "tick", seq: ++seq, time, sensors };
    if (seq === 1) msg.code = code;
    return r.handle(msg);
  };
}

describe("QuickJS program runner: same behaviour as before", () => {
  it("runs top-level code once and loop() on every tick, keeping state", async () => {
    const tick = await ticker(`
      let n = 0;
      console.log("setup");
      function loop() { n++; robot.setWheels(n / 10, -n / 10); console.log("tick", n, robot.time); }
    `);
    expect(tick(0)).toMatchObject({ type: "cmd", left: 0, right: 0, logs: ["setup"] });
    expect(tick(0.02)).toMatchObject({ type: "cmd", left: 0.1, right: -0.1, logs: ["tick 1 0.02"] });
    expect(tick(0.04)).toMatchObject({ type: "cmd", left: 0.2, right: -0.2, logs: ["tick 2 0.04"] });
  });

  it("works without a loop, clamps wheels and reads sensors", async () => {
    const a = await ticker("robot.setWheels(5, -7);");
    expect(a()).toMatchObject({ left: 1, right: -1 });
    expect(a()).toMatchObject({ left: 1, right: -1 });
    const b = await ticker('function loop() { robot.setWheels(robot.read("distance"), 0); }', { distance: 0.25 });
    b();
    expect(b()).toMatchObject({ left: 0.25 });
  });

  it("explains an unknown sensor with the line number, and a robot with none", async () => {
    const tick = await ticker('let x = 1;\nfunction loop() {\n  robot.read("lidar");\n}', { distance: 1, line_left: 0, line_right: 0 });
    tick();
    const r = tick();
    expect(r).toMatchObject({ type: "error", kind: "runtime", line: 3 });
    expect(r.type === "error" && r.message).toMatch(/^There's no sensor called "lidar"\. This robot has: "distance", "line_left", "line_right"\.$/);
    const none = (await ticker('robot.read("distance")', {}))();
    expect(none.type === "error" && none.message).toMatch(/no sensors/);
  });

  it("rejects bad wheel speeds with a helpful message and line number", async () => {
    const r = (await ticker('\n\nrobot.setWheels("fast", 1);'))();
    expect(r).toMatchObject({ type: "error", kind: "runtime", line: 3 });
    expect(r.type === "error" && r.message).toBe('robot.setWheels(left, right) needs two numbers from -1 to 1, like robot.setWheels(0.5, 0.5). It got (fast, 1).');
    expect((await ticker("robot.setWheels(NaN, 0)"))().type).toBe("error");
    expect((await ticker("robot.setWheels(1)"))().type).toBe("error");
  });

  it("reports a thrown error's line inside loop(), worded as in browsers", async () => {
    const tick = await ticker("function loop() {\n  if (robot.time > 0.03) {\n    undefinedThing();\n  }\n}");
    expect(tick(0).type).toBe("cmd");
    expect(tick(0.02).type).toBe("cmd");
    const r = tick(0.04);
    expect(r).toMatchObject({ type: "error", kind: "runtime", line: 3 });
    expect(r.type === "error" && r.message).toBe("ReferenceError: undefinedThing is not defined");
  });

  it("runs in strict mode, handles runaway recursion and odd throws", async () => {
    expect((await ticker("speed = 3;"))()).toMatchObject({ type: "error", line: 1 });
    const rec = (await ticker("function f() { return f() + 1; }\nf();"))();
    expect(rec).toMatchObject({ type: "error", message: RECURSION_MESSAGE });
    const obj = (await ticker("throw { oops: 1 };"))();
    expect(obj.type === "error" && obj.message).toMatch(/threw \{"oops":1\}/);
    const plain = await ticker("function loop() { throw new Error('boom'); }");
    expect(plain().type).toBe("cmd");
    expect(plain()).toMatchObject({ type: "error", message: "boom" });
    expect(plain().type).toBe("error");
  });

  it("reports syntax errors with the line, and code can't step outside its wrapper", async () => {
    const r = (await ticker("function loop() {\n  robot.setWheels(1, 1;\n}"))();
    expect(r).toMatchObject({ type: "error", kind: "syntax", line: 2 });
    expect(r.type === "error" && formatProgramError(r)).toMatch(/^Line 2: This code can't be read: /);
    const out = (await ticker("});\nrobot.setWheels(1, 1);\n(function () {"))();
    expect(out).toMatchObject({ type: "error", kind: "syntax" });
    // A top-level return is fine, as it was with new Function.
    expect((await ticker("robot.setWheels(0.2, 0.2);\nreturn;"))()).toMatchObject({ type: "cmd", left: 0.2 });
  });

  it("caps console output, even if the program replaces String.prototype.slice (#177)", async () => {
    const r = (await ticker(`String.prototype.slice = function () { return this; };\nfor (let i = 0; i < 100; i++) console.log("x".repeat(1000), i);`))();
    expect(r.type).toBe("cmd");
    expect(r.logs).toHaveLength(MAX_LOG_LINES);
    for (const line of r.logs) expect(line.length).toBeLessThanOrEqual(200);
  });

  it("can't replace the robot API", async () => {
    expect((await ticker("robot.setWheels = () => {};"))().type).toBe("error");
  });

  it("promise callbacks run within the tick", async () => {
    const tick = await ticker('let said = "";\nPromise.resolve(1).then(() => { said = "then"; });\nfunction loop() { console.log(said); }');
    tick();
    expect(tick().logs).toEqual(["then"]);
  });

  it("the example programs and every Blocks example drive the robot as they did in the browser's engine", async () => {
    const programs = [...EXAMPLES.map((e) => [e.id, e.code]), ...Object.entries(BLOCK_EXAMPLES).map(([id, json]) => [`blocks ${id}`, blocksToCode(json)])];
    for (const [id, code] of programs) {
      const a = new Sim(mj, SENSORS_XML);
      const b = new Sim(mj, SENSORS_XML);
      try {
        const seconds = id === "avoid" ? 30 : id === "follow" ? 20 : 12;
        const before = runInline(a, code!, seconds, new ProgramRunner());
        const now = runInline(b, code!, seconds, await runner());
        expect(now.controller.error, id).toBeNull();
        expect(now.logs, id).toEqual(before.logs);
        const qa = a.snapshotQpos(), qb = b.snapshotQpos();
        for (let i = 0; i < qa.length; i++) expect(qb[i], id).toBeCloseTo(qa[i]!, 9);
      } finally {
        a.dispose();
        b.dispose();
      }
    }
  });
});

describe("QuickJS program runner: what a program can reach", () => {
  it("only allow-listed globals, and frozen plain navigator, crypto and performance", async () => {
    const code = [
      "const seen = new Set();",
      "for (let o = globalThis; o && Object.getPrototypeOf(o) !== null; o = Object.getPrototypeOf(o))",
      '  for (const n of Object.getOwnPropertyNames(o)) if (o === globalThis || n !== "constructor") seen.add(n);',
      `const allowed = new Set(${JSON.stringify(ALLOWED_GLOBALS)});`,
      'console.log(JSON.stringify([...seen].filter((n) => !allowed.has(n))));',
      'console.log(JSON.stringify([Object.keys(navigator).sort(), Object.isFrozen(navigator), Object.keys(crypto).sort(), Object.keys(performance).sort(), typeof crypto.subtle, typeof fetch, typeof importScripts, typeof postMessage, typeof WebAssembly]));',
      "const a = crypto.getRandomValues(new Uint8Array(4));",
      "console.log(a.join(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(crypto.randomUUID()), performance.now(), navigator.userAgent);",
    ].join("\n");
    const r = (await ticker(code))();
    expect(r.type, JSON.stringify(r)).toBe("cmd");
    expect(r.logs[0]).toBe("[]");
    expect(JSON.parse(r.logs[1]!)).toEqual([["language", "languages", "userAgent"], true, ["getRandomValues", "randomUUID"], ["now", "timeOrigin"], "undefined", "undefined", "undefined", "undefined", "undefined"]);
    expect(r.logs[2]).toBe("11,48,85,122 true 12.5 test-agent");
  });
});

describe("QuickJS program runner: beginner messages and the web globals programs used", () => {
  it("names a misspelled function, and words property errors as browsers do", async () => {
    const r = (await ticker("let x = 1;\n  robot.setwheels(1, 1);"))();
    expect(r).toMatchObject({ type: "error", line: 2, message: "TypeError: robot.setwheels is not a function" });
    const m = (await ticker("let m;\nlet q = 3 + m.foo;"))();
    expect(m).toMatchObject({ type: "error", line: 2, message: "TypeError: Cannot read properties of undefined (reading 'foo')" });
    const chained = (await ticker("const o = { f() { return 1; } };\no.f()();"))();
    expect(chained).toMatchObject({ type: "error", line: 2, message: "TypeError: o.f() is not a function" });
  });

  it("recursion as deep as a maze search needs still works", async () => {
    const r = (await ticker("function f(n) { return n === 0 ? 0 : 1 + f(n - 1); }\nconsole.log(f(1000));"))();
    expect(r).toMatchObject({ type: "cmd", logs: ["1000"] });
  });

  it("timers run on the program's clock, at the start of the tick they're due", async () => {
    const tick = await ticker(
      [
        "const said = [];",
        'setTimeout((w) => said.push("once " + w + " " + robot.time), 50, "hi");',
        'const id = setInterval(() => { said.push("every " + robot.time); if (robot.time >= 0.1) clearInterval(id); }, 40);',
        'setTimeout(() => said.push("never"), 30); clearTimeout(nextIsGone());',
        "function nextIsGone() { return 3; }",
        'queueMicrotask(() => said.push("micro"));',
        "function loop() { if (said.length) console.log(said.splice(0).join(\", \")); }",
      ].join("\n"),
    );
    const logs: string[] = [];
    for (let i = 0; i < 10; i++) logs.push(...(tick(i / CONTROL_HZ) as { logs: string[] }).logs);
    expect(logs).toEqual(["micro", "every 0.04", "once hi 0.06", "every 0.08", "every 0.12"]);
  });

  it("atob, btoa, TextEncoder and TextDecoder work as in a browser", async () => {
    const r = (await ticker('const e = new TextEncoder().encode("héllo €😀");\nconsole.log(Array.from(e).join(), new TextDecoder().decode(e), btoa("Robot!"), atob("Um9ib3Qh"), btoa("ab"), atob(btoa("a")));'))();
    const expected = Array.from(new TextEncoder().encode("héllo €😀")).join();
    expect(r.logs).toEqual([`${expected} héllo €😀 Um9ib3Qh Robot! YWI= a`]);
  });
});

describe("QuickJS program runner: no way to feed the page big values", () => {
  it("getters on Array.prototype and Object.prototype don't reach the logs, errors or sensors", async () => {
    const code = [
      "const big = 'y'.repeat(4e6);",
      "for (let i = 0; i < 20; i++) Object.defineProperty(Array.prototype, String(i), { get() { return big; }, set(v) {}, configurable: true });",
      "Object.defineProperty(Object.prototype, 'distance', { get() { return 99; }, set(v) {}, configurable: true });",
      "Object.prototype.toJSON = () => big;",
      "function loop() { console.log('hi', robot.read('distance')); if (robot.time > 0.03) throw new Error('x'.repeat(1e6)); }",
    ].join("\n");
    const tick = await ticker(code, { distance: 0.25 });
    tick(0);
    expect(tick(0.02)).toMatchObject({ type: "cmd", logs: ["hi 0.25"] });
    const r = tick(0.04);
    expect(r.type).toBe("error");
    if (r.type !== "error") return;
    expect(r.line).toBe(5);
    expect(r.message.length).toBeLessThanOrEqual(500);
    expect(r.logs).toEqual(["hi 0.25"]);
  });
});

describe("QuickJS program runner: no way out", () => {
  it("import() of anything is refused, and self, Blob and URL behave as in a locked-down worker", async () => {
    const tick = await ticker(
      [
        "const r = {};",
        'const tryIt = (k, p) => p.then(() => { r[k] = "loaded"; }, () => { r[k] = "blocked"; });',
        'tryIt("plain", import("https://evil.test/beacon.js"));',
        'tryIt("json", import("https://evil.test/beacon.json", { with: { type: "json" } }));',
        'tryIt("blob", import(URL.createObjectURL(new Blob([\'import "https://evil.test/inner.js";\'], { type: "text/javascript" }))));',
        "function loop() { console.log(JSON.stringify(r), self === globalThis, typeof Object.getPrototypeOf(self).postMessage, new Blob(['ab', new Uint8Array(3)]).size); }",
      ].join("\n"),
    );
    expect(tick().type).toBe("cmd");
    expect(tick().logs).toEqual(['{"plain":"blocked","json":"blocked","blob":"blocked"} true undefined 5']);
  });
});

describe("QuickJS program runner: the memory cap (#174)", () => {
  // A small budget keeps these fast; the cap works the same at 256 MB.
  const BUDGET = 32 * 1024 * 1024;

  it("the memory's hard maximum is the budget plus the allocator's step", () => {
    expect(memoryPages(256 * 1024 * 1024) * 65536).toBe(320 * 1024 * 1024);
  });

  const hungry: [string, string][] = [
    ["plain arrays (the issue's repro)", "const keep = [];\nfunction loop() { for (let i = 0; i < 200; i++) keep.push(new Array(1000).fill(i + 0.5)); robot.setWheels(0.5, 0.5); }"],
    ["Array(n).fill (the critic's repro)", "const keep = [];\nfunction loop() { for (let i = 0; i < 8; i++) keep.push(new Array(1 << 17).fill(1.5)); }"],
    ["objects", "const keep = [];\nfunction loop() { for (let i = 0; i < 20000; i++) keep.push({ x: i, y: [i] }); }"],
    ["strings", "const keep = [];\nfunction loop() { keep.push('x'.repeat(1 << 20) + robot.time); }"],
    ["typed arrays", "const keep = [];\nfunction loop() { keep.push(new Float64Array(1 << 17)); }"],
    ["caught errors", "const keep = [];\nfunction loop() { try { keep.push(new Array(1 << 17).fill(1.5)); } catch (e) {} }"],
  ];
  for (const [what, code] of hungry) {
    it(`stops a program that keeps ${what}`, async () => {
      const tick = await ticker(code, {}, BUDGET);
      let r: Reply = tick();
      for (let i = 0; i < 2000 && r.type === "cmd"; i++) r = tick();
      expect(r).toMatchObject({ type: "error", kind: "runtime", message: MEMORY_MESSAGE });
      // It stays stopped.
      expect(tick()).toMatchObject({ type: "error" });
    });
  }

  it("one huge allocation is refused, and the program is stopped", async () => {
    const r = (await ticker("try { new Array(1e8).fill(0); } catch (e) {}\nrobot.setWheels(1, 1);", {}, BUDGET))();
    expect(r).toMatchObject({ type: "error", message: MEMORY_MESSAGE });
  });

  it("a program that makes and drops big arrays keeps running, with its memory given back", async () => {
    const tick = await ticker("function loop() { const a = new Array(1 << 18).fill(robot.time); robot.setWheels(a[5] > 0 ? 0.3 : 0.1, 0.3); }", {}, BUDGET);
    let r: Reply = tick();
    for (let i = 0; i < 200; i++) r = tick();
    expect(r).toMatchObject({ type: "cmd", left: 0.3, right: 0.3 });
  });
});
