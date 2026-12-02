/**
 * #84: a program from a share link can't use unlimited memory. A program that
 * keeps 1 MB on every tick used to grow the tab ~50 MB/s with nothing on
 * screen, until a phone's OS killed it. Now the worker stops it at its budget
 * (256 MB, src/control/memoryBudget.ts) with a plain message, and the page and
 * the robot stay up. A program that makes big arrays and drops them again
 * keeps running. Through the UI only; test hooks read state.
 */
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
/** Loading Pyodide in software-rendered Chrome takes a few seconds; allow plenty. */
const LOAD_MS = 60_000;
const STOPPED = "Your program stopped: it kept too much memory (more than 256 MB)";

/** A plain-format (`#s=0…`) share link for a rover on the playground running `code`. */
function link(code: string, language: "javascript" | "python" = "javascript"): string {
  const recipe = {
    v: 2,
    robot: { version: 1, name: "Hungry", chassis: "chassis_large", wheels: "wheel_small", motor: "motor_strong", caster: "caster_ball", sensors: [] },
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
const runIt = (page: Page) => page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Run its program" });

/** The program stops with the memory message, and the page and physics carry on. */
async function expectStoppedForMemory(page: Page, timeout = 30_000, shot = "") {
  await expect.poll(() => program(page).then((p) => p.state), { timeout }).toBe("failed");
  expect((await program(page)).error).toContain(STOPPED);
  if (shot) await page.screenshot({ path: `${SHOTS}/${shot}-closed.png` });
  if (!(await panel(page).isVisible())) await page.getByRole("button", { name: "Code", exact: true }).tap();
  await expect(panel(page).getByRole("alert")).toContainText(STOPPED);
  await panel(page).getByRole("alert").scrollIntoViewIfNeeded();
  if (shot) await page.screenshot({ path: `${SHOTS}/${shot}.png` });
  const t1 = await page.evaluate(() => window.__paiSim.time());
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__paiSim.time())).toBeGreaterThan(t1);
}

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a link's program that keeps 1 MB every tick is stopped with a plain message; the page stays up", async ({ page }) => {
    // The issue's repro, exactly.
    const errors = await open(page, link("const keep = []; function loop() { robot.setWheels(0.5, 0.5); const a = new Float64Array(1 << 17); a.fill(1); keep.push(a); }"));
    await runIt(page).tap();
    await expect.poll(() => program(page).then((p) => p.state)).toBe("running");
    await expectStoppedForMemory(page, 30_000, "memory-budget-stopped-phone");
    // A fresh program runs again in a fresh worker.
    await panel(page).getByRole("textbox", { name: "Program" }).fill("function loop() { robot.setWheels(0.4, 0.4); }");
    await panel(page).getByRole("button", { name: /^(Run|Restart)$/ }).tap();
    await expect.poll(async () => (await program(page)).time, { timeout: 15_000 }).toBeGreaterThan(0.5);
    expect((await program(page)).wheels).toEqual({ left: 0.4, right: 0.4 });
    expect(errors).toEqual([]);
  });

  test("catching the error doesn't let a program keep going, and one huge allocation is refused before it's made", async ({ page }) => {
    const errors = await open(
      page,
      link(
        [
          "const keep = [];",
          "function loop() {",
          "  robot.setWheels(0.5, 0.5);",
          "  try { keep.push(new ArrayBuffer(8 * 1024 * 1024 * 1024)); } catch (e) {}",
          "  try { keep.push(new Uint8Array(1 << 20)); } catch (e) {}",
          "}",
        ].join("\n"),
      ),
    );
    await runIt(page).tap();
    await expectStoppedForMemory(page, 10_000);
    expect(errors).toEqual([]);
  });

  test("APIs that copy memory out of the budget's sight are gone from a program's worker", async ({ page }) => {
    const names = ["structuredClone", "MessageChannel", "Response", "DecompressionStream", "OffscreenCanvas", "WebAssembly"];
    const code = `console.log(JSON.stringify([${names.map((n) => `typeof ${n}`).join(", ")}, typeof crypto.subtle, typeof crypto.getRandomValues]));`;
    const errors = await open(page, link(code));
    await runIt(page).tap();
    await page.getByRole("button", { name: "Code", exact: true }).tap();
    await expect(panel(page).getByLabel("Program output")).toHaveText(JSON.stringify([...names.map(() => "undefined"), "undefined", "function"]));
    expect(errors).toEqual([]);
  });

  test("keeping only the buffer of each array is caught too", async ({ page }) => {
    const errors = await open(page, link("const keep = []; function loop() { robot.setWheels(0.5, 0.5); keep.push(new Float64Array(1 << 17).buffer); }"));
    await runIt(page).tap();
    await expectStoppedForMemory(page);
    expect(errors).toEqual([]);
  });

  test("a Python program that asks for 512 MB at once is stopped before its memory grows", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await open(page, link(["def loop():", "    robot.set_wheels(0.5, 0.5)", "    big = bytearray(512 << 20)"].join("\n"), "python"));
    await runIt(page).tap();
    await expectStoppedForMemory(page, LOAD_MS + 30_000);
    expect(errors).toEqual([]);
  });

  test("a Python program that keeps 4 MB every tick is stopped with the same message", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await open(page, link(["keep = []", "def loop():", "    robot.set_wheels(0.5, 0.5)", "    keep.append(bytearray(4 << 20))"].join("\n"), "python"));
    await runIt(page).tap();
    await expectStoppedForMemory(page, LOAD_MS + 30_000, "memory-budget-python-phone");
    expect(errors).toEqual([]);
  });
});

test("a program that makes 8 MB every tick and drops it keeps running", async ({ page }) => {
  // ~3 GB made in total over the run, but never much held at once.
  const errors = await open(
    page,
    link(
      [
        "let sum = 0;",
        "function loop() {",
        "  robot.setWheels(0.3, 0.3);",
        "  const a = new Float64Array(1 << 20);",
        "  a[0] = robot.time;",
        // The copying paths count too, and are given back the same way.
        "  const b = a.slice(0, 1 << 18).map((x) => x + 1).buffer;",
        "  sum += a[0] + new Float64Array(b)[0] + Uint8Array.from({ length: 4096 }).length;",
        "}",
      ].join("\n"),
    ),
  );
  await runIt(page).click();
  await expect.poll(async () => (await program(page)).time, { timeout: 30_000 }).toBeGreaterThan(8);
  const p = await program(page);
  expect(p.state, String(p.error)).toBe("running");
  expect(p.wheels).toEqual({ left: 0.3, right: 0.3 });
  expect(errors).toEqual([]);
});
