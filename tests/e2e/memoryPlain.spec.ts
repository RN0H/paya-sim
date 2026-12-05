/**
 * #174: a JavaScript program from a link can't grow the tab with plain
 * arrays, objects or strings any more. Programs run inside QuickJS in a
 * capped memory (src/control/quickProgram.ts), so the critic's repro that
 * crashed the whole page in about 10 s now ends with the plain memory
 * message, and the page and the robot stay up. Through the UI only; test
 * hooks read state.
 */
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "test-results/screenshots";
const STOPPED = "Your program kept too much memory (more than 256 MB)";

/** A plain-format (`#s=0…`) share link for a rover on the playground running `code`. */
function link(code: string): string {
  const recipe = {
    v: 2,
    robot: { version: 1, name: "Hungry", chassis: "chassis_large", wheels: "wheel_small", motor: "motor_strong", caster: "caster_ball", sensors: [] },
    env: "playground",
    program: { language: "javascript", code },
  };
  return "#s=0" + Buffer.from(JSON.stringify(recipe), "utf8").toString("base64url");
}

async function open(page: Page, fragment: string): Promise<{ errors: string[]; crashed: () => boolean }> {
  const errors: string[] = [];
  let crashed = false;
  page.on("crash", () => {
    crashed = true;
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("dialog", (d) => void d.accept());
  await page.goto(`./${fragment}`);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
  return { errors, crashed: () => crashed };
}

const program = (page: Page) => page.evaluate(() => window.__paiSim.program());
const panel = (page: Page) => page.getByRole("complementary", { name: "Program your robot" });
const runIt = (page: Page) => page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Run its program" });

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  const repros: [string, string, string][] = [
    // The critic's repro that crashed the page in ~10 s (8 arrays of 1 MB per tick).
    ["the critic's 8 plain arrays a tick", "const keep = [];\nfunction loop() { robot.setWheels(0.5, 0.5); for (let i = 0; i < 8; i++) keep.push(new Array(1 << 17).fill(1.5)); }", "memory-plain-arrays-phone"],
    // The issue's own repro.
    ["the issue's arrays", "const keep = [];\nfunction loop() { for (let i = 0; i < 200; i++) keep.push(new Array(1000).fill(i + 0.5)); robot.setWheels(0.5, 0.5); }", ""],
    ["objects, catching the error", "const keep = [];\nfunction loop() { robot.setWheels(0.5, 0.5); try { for (let i = 0; i < 20000; i++) keep.push({ x: i, y: [i, i] }); } catch (e) {} }", ""],
    ["strings", "const keep = [];\nfunction loop() { robot.setWheels(0.5, 0.5); keep.push('x'.repeat(1 << 21) + robot.time); }", ""],
  ];
  for (const [what, code, shot] of repros) {
    test(`a link's program that keeps ${what} is stopped with the plain message; the page doesn't crash`, async ({ page }) => {
      const { errors, crashed } = await open(page, link(code));
      await runIt(page).tap();
      await expect.poll(() => program(page).then((p) => p.state), { timeout: 30_000 }).toBe("failed");
      expect(crashed()).toBe(false);
      const p = await program(page);
      expect(p.error).toContain(STOPPED);
      expect(p.wheels).toEqual({ left: 0, right: 0 });
      if (!(await panel(page).isVisible())) await page.getByRole("button", { name: "Code", exact: true }).tap();
      await expect(panel(page).getByRole("alert")).toContainText(STOPPED);
      if (shot) {
        await panel(page).getByRole("alert").scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SHOTS}/${shot}.png` });
      }
      // Physics carries on.
      const t1 = await page.evaluate(() => window.__paiSim.time());
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => window.__paiSim.time())).toBeGreaterThan(t1);
      expect(crashed()).toBe(false);
      expect(errors).toEqual([]);
    });
  }
});

test("desktop: deep recursion works in the interpreter, runaway recursion is stopped plainly, and timers run", async ({ page }) => {
  const { errors, crashed } = await open(
    page,
    link(
      [
        "function depth(n) { return n === 0 ? 0 : 1 + depth(n - 1); }",
        'setTimeout(() => console.log("timer " + depth(1000)), 100);',
        "function loop() { robot.setWheels(0.3, 0.3); if (robot.time > 1) { function f() { return f() + 1; } f(); } }",
      ].join("\n"),
    ),
  );
  await runIt(page).click();
  await expect.poll(() => program(page).then((p) => p.state), { timeout: 30_000 }).toBe("failed");
  const p = await program(page);
  expect(p.error).toContain("keeps calling itself");
  if (!(await panel(page).isVisible())) await page.getByRole("button", { name: "Code", exact: true }).click();
  await expect(panel(page).getByLabel("Program output")).toContainText("timer 1000");
  await page.screenshot({ path: `${SHOTS}/memory-plain-recursion-desktop.png` });
  expect(crashed()).toBe(false);
  expect(errors).toEqual([]);
});
