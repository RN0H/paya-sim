/**
 * Critic #41 in the browser: a recipe whose claim was made on another
 * generation of Paya Sim's parts and worlds opens and runs, and Details says
 * which generation it was made on, with the plain "newer version" note (not
 * "it ran differently"). Phone first (390×844 touch), then desktop. No network.
 */
import { expect, test, type Page } from "@playwright/test";
import { encodeShare, type ShareState } from "../../src/share/link";
import { sha256Hex } from "../../src/share/hash";
import { templateSpec } from "../../src/robot/templates";
import { findExample } from "../../src/control/examples";

const SHOTS = "test-results/screenshots";

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

for (const device of ["phone", "desktop"] as const) {
  test.describe(device, () => {
    if (device === "phone")
      test.use({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });

    test("a claim made on a newer generation of parts and worlds says so under Details", async ({
      page,
    }) => {
      const errors = watchErrors(page);
      const s: ShareState = {
        v: 2,
        robot: templateSpec("sensor-bot"),
        env: "line",
        program: { language: "javascript", code: findExample("follow")!.code },
        result: {
          score: 12.25975,
          traceHash: sha256Hex("made on retuned wheels"),
          seeds: [0, 1, 2],
          engine: {
            mujoco: "3.17.0",
            runner: "paya-mlp/1",
            world: "paya-world/2",
          },
        },
      };
      await page.goto(`./#s=${await encodeShare(s)}`);
      await page.waitForFunction(
        () => window.__paiSim?.ready || window.__paiSim?.error,
        null,
        { timeout: 30_000 },
      );
      expect(
        await page.evaluate(() => window.__paiSim.error),
        "simulator failed to load",
      ).toBeNull();

      const bar = page.getByRole("region", { name: "Remix" });
      await expect(bar).toContainText("Remixed from “Sensor bot”");
      const summary = bar.getByText("Details", { exact: true });
      await expect(
        bar.getByText("parts and worlds version 2", { exact: false }),
      ).toBeHidden(); // behind Details, never on the first screen
      if (device === "phone") await summary.tap();
      else await summary.click();
      await expect(bar).toContainText(
        "MuJoCo 3.17.0, runner paya-mlp/1, parts and worlds version 2",
      );
      await expect(bar).toContainText(
        "Made with a newer version of Paya Sim, so results may differ.",
      );
      await expect(bar).not.toContainText("ran differently");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      const note = bar.getByText("Made with a newer version of Paya Sim", {
        exact: false,
      });
      await note.scrollIntoViewIfNeeded();
      await expect(note).toBeInViewport();
      await page.screenshot({
        path: `${SHOTS}/world-generation-${device}-details.png`,
      });
      expect(errors).toEqual([]);
    });
  });
}
