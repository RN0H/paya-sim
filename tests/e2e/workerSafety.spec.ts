/**
 * #33: a program from a share link can't touch persistent storage, or leave
 * a device ID for another link's program. It used to reach
 * `navigator.storage.getDirectory()` (the origin private file system): one
 * tap wrote hundreds of MB that outlived the tab, and link B's program read
 * the ID link A's program wrote. The worker now keeps an allow-list of
 * globals (src/control/workerSafety.ts), and `navigator` is a frozen plain
 * object. Through the UI only; test hooks read state.
 */
import { expect, test, type Page } from "@playwright/test";
import { ALLOWED_GLOBALS } from "../../src/control/workerSafety";

const SHOTS = "test-results/screenshots";
/** Loading Pyodide in software-rendered Chrome takes a few seconds; allow plenty. */
const LOAD_MS = 60_000;

/** A plain-format (`#s=0…`) share link for a rover on the playground running `code`. */
function link(code: string, language: "javascript" | "python" = "javascript"): string {
  const recipe = {
    v: 2,
    robot: { version: 1, name: "Keeper", chassis: "chassis_large", wheels: "wheel_small", motor: "motor_strong", caster: "caster_ball", sensors: [] },
    env: "playground",
    program: { language, code },
  };
  return "#s=0" + Buffer.from(JSON.stringify(recipe), "utf8").toString("base64url");
}

async function open(page: Page, fragment: string): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("dialog", (d) => void d.accept());
  await page.goto(`./${fragment}`);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
  return errors;
}

const program = (page: Page) => page.evaluate(() => window.__paiSim.program());
const panel = (page: Page) => page.getByRole("complementary", { name: "Program your robot" });
const output = (page: Page) => panel(page).getByLabel("Program output");
const runIt = (page: Page) => page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Run its program" });
/** Bytes this site keeps on the device (the page's own view, which programs no longer have). */
const usage = (page: Page) => page.evaluate(async () => (await navigator.storage.estimate()).usage ?? 0);
/** Files in the site's private file system. */
const opfsFiles = (page: Page) =>
  page.evaluate(async () => {
    const names: string[] = [];
    const dir = await navigator.storage.getDirectory();
    // `keys()` isn't in TypeScript's DOM lib yet.
    for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
    return names;
  });

/**
 * JavaScript that walks the worker's global and every prototype above it, the
 * way src/control/workerSafety.ts's `reachableGlobals` does, and prints what
 * it can reach that isn't on the allow-list (and how many names it saw).
 */
const WALK = [
  `const allowed = new Set(${JSON.stringify(ALLOWED_GLOBALS)});`,
  "const seen = new Set();",
  "for (let o = globalThis; o && Object.getPrototypeOf(o) !== null; o = Object.getPrototypeOf(o)) {",
  "  for (const n of Object.getOwnPropertyNames(o)) {",
  '    if (o !== globalThis && n === "constructor") continue;',
  "    const d = Object.getOwnPropertyDescriptor(o, n);",
  "    let v = d.value;",
  "    if (d.get) { try { v = d.get.call(globalThis); } catch (e) { v = undefined; } }",
  "    if (v !== undefined || d.set) seen.add(n);",
  "  }",
  "}",
  'console.log("extra: " + JSON.stringify([...seen].filter((n) => !allowed.has(n)).sort()));',
  'console.log("seen: " + (seen.size > 40 ? "many" : seen.size));',
  'console.log("navigator: " + JSON.stringify(Object.keys(navigator).sort()) + " " + Object.isFrozen(navigator));',
  // Through prototypes too: crypto.subtle's getter, performance's marks and resource list (#33 review).
  'const viaProto = (o, n) => { const p = Object.getPrototypeOf(o); const d = p && Object.getOwnPropertyDescriptor(p, n); return d ? typeof (d.get ? d.get.call(o) : d.value) : "undefined"; };',
  'console.log("kept: " + JSON.stringify([Object.keys(crypto).sort(), Object.keys(performance).sort(), viaProto(crypto, "subtle"), viaProto(performance, "mark"), viaProto(performance, "getEntriesByType"), typeof onmessage]));',
  "function loop() { robot.setWheels(0.5, 0.5); }",
].join("\n");

/** What the walk prints about the objects it keeps: plain, with nothing behind them. */
const KEPT = 'kept: [["getRandomValues","randomUUID"],["now","timeOrigin"],"undefined","undefined","undefined","undefined"]';

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a link's program can't write to the device's storage: the issue's repro writes nothing, and the robot still drives", async ({ page }) => {
    // The issue's repro (40 × 10 MB into the private file system), plus a note of how it went.
    const code = [
      'let said = "pending";',
      "try {",
      "  navigator.storage.getDirectory().then(async d=>{for(let i=0;i<40;i++){const f=await d.getFileHandle(\"blob\"+i,{create:true});const w=await f.createWritable();await w.write(new Uint8Array(10<<20));await w.close();}}).then(() => { said = \"wrote\"; }, () => { said = \"refused\"; });",
      '} catch (e) { said = "no storage"; }',
      'let told = "";',
      "function loop() { robot.setWheels(0.6, 0.6); if (said !== told) { told = said; console.log(\"storage: \" + said); } }",
    ].join("\n");
    const errors = await open(page, link(code));
    const before = await usage(page);
    await runIt(page).tap();
    await expect.poll(async () => (await program(page)).time, { timeout: 15_000 }).toBeGreaterThan(2);
    const p = await program(page);
    expect(p.state).toBe("running");
    expect(p.wheels).toEqual({ left: 0.6, right: 0.6 });
    await page.getByRole("button", { name: "Code", exact: true }).tap();
    await expect(output(page)).toContainText("storage: no storage");
    await page.screenshot({ path: `${SHOTS}/worker-storage-refused-phone.png` });
    expect(await opfsFiles(page)).toEqual([]);
    // Less than 1 MB of growth (the repro wrote 419 MB in 15 s).
    expect((await usage(page)) - before).toBeLessThan(1 << 20);
    expect(errors).toEqual([]);
  });

  test("one link's program can't leave an ID that another link's program reads", async ({ page, context }) => {
    // Link A tries every way to keep an ID: the private file system, locks and IndexedDB.
    const writer = [
      'let said = [];',
      "const note = (s) => said.push(s);",
      'try { navigator.storage.getDirectory().then(async (d) => { const f = await d.getFileHandle("visitor-id", { create: true }); const w = await f.createWritable(); await w.write("id-123"); await w.close(); note("opfs wrote"); }, () => note("opfs refused")); } catch (e) { note("opfs gone"); }',
      'try { navigator.locks.request("visitor-id-123", () => new Promise(() => {})); note("locks held"); } catch (e) { note("locks gone"); }',
      'try { indexedDB.open("visitor"); note("idb opened"); } catch (e) { note("idb gone"); }',
      'let told = 0;',
      "function loop() { robot.setWheels(0.4, 0.4); if (said.length !== told) { told = said.length; console.log(said.join(\", \")); } }",
    ].join("\n");
    const errors = await open(page, link(writer));
    await runIt(page).tap();
    await page.getByRole("button", { name: "Code", exact: true }).tap();
    await expect(output(page)).toContainText("opfs gone, locks gone, idb gone");
    expect(await opfsFiles(page)).toEqual([]);
    expect(errors).toEqual([]);

    // Link B, a different robot, opened afterwards in a new tab, looks for the ID.
    const reader = [
      'let found = "pending";',
      'try { navigator.storage.getDirectory().then(async (d) => { const f = await d.getFileHandle("visitor-id"); found = await (await f.getFile()).text(); }, () => { found = "none"; }); } catch (e) { found = "no storage"; }',
      'let told = "";',
      "function loop() { robot.setWheels(0.3, 0.3); if (found !== told) { told = found; console.log(\"reads id \" + found); } }",
    ].join("\n");
    const pageB = await context.newPage();
    const errorsB = await open(pageB, link(reader).replace("Keeper", "Reader"));
    await runIt(pageB).tap();
    await pageB.getByRole("button", { name: "Code", exact: true }).tap();
    await expect(output(pageB)).toContainText("reads id no storage");
    expect(errorsB).toEqual([]);
  });

  test("a JavaScript program reaches only the allow-listed globals, and navigator is a frozen plain object", async ({ page }) => {
    const errors = await open(page, link(WALK));
    await runIt(page).tap();
    await page.getByRole("button", { name: "Code", exact: true }).tap();
    await expect(output(page)).toContainText("extra: []");
    await expect(output(page)).toContainText("seen: many");
    await expect(output(page)).toContainText(KEPT);
    await expect(output(page)).toContainText('navigator: ["language","languages","userAgent"] true');
    await expect.poll(async () => (await program(page)).time, { timeout: 15_000 }).toBeGreaterThan(0.5);
    expect((await program(page)).state).toBe("running");
    expect(errors).toEqual([]);
  });

  test("a Python program reaches only the allow-listed globals too, and can still run", async ({ page }) => {
    test.setTimeout(150_000);
    const code = [
      "import js",
      `js.eval(${JSON.stringify(WALK.split("\n").filter((l) => !l.startsWith("function loop")).join("\n").replaceAll("console.log(", "globalThis.said = (globalThis.said || []).concat("))})`,
      "for line in js.said:",
      "    print(line)",
      'print("storage:", getattr(js.navigator, "storage", None), "locks:", getattr(js.navigator, "locks", None), "idb:", js.indexedDB)',
      "def loop():",
      "    robot.set_wheels(0.5, 0.5)",
    ].join("\n");
    const errors = await open(page, link(code, "python"));
    await runIt(page).tap();
    await page.getByRole("button", { name: "Code", exact: true }).tap();
    await expect(output(page)).toContainText("extra: []", { timeout: LOAD_MS });
    await expect(output(page)).toContainText("seen: many");
    await expect(output(page)).toContainText(KEPT);
    await expect(output(page)).toContainText("storage: None locks: None idb: None");
    await expect.poll(async () => (await program(page)).time, { timeout: 15_000 }).toBeGreaterThan(0.5);
    const p = await program(page);
    expect(p.state).toBe("running");
    expect(p.wheels).toEqual({ left: 0.5, right: 0.5 });
    await output(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/worker-allowlist-python-phone.png` });
    expect(errors).toEqual([]);
  });
});
