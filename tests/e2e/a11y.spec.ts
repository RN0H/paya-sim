/**
 * A1 browser checks: accessibility and the design system.
 *
 * axe-core checks every screen (the sim, "Find my robot" (#25), the start screen, Offerings (A8) and the tour (A2;
 * every tour step is also checked in firstRun.spec.ts), the builder (and its My ingredients and card editor, A9), the code panel in both
 * views, the share dialog, an environment's goal, the remix bar, a load
 * error, a toast, a shared recipe's Details, A6's check verdict, a claim that can't be checked (#104) and A6's "Give it a brain", with its lap time, and A7's humanoid recipe) on desktop and on a 390×844 touch phone, in light and
 * dark mode: zero serious or critical violations. A recipe opened from Offerings (#79) has its own test, and so does a 360×640 phone (#109). Each state is
 * screenshotted for a by-eye check. Separate checks: light/dark follow the
 * device setting (page and 3D sky), and reduced motion stops animations and
 * camera gliding.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settle";
import { expect, test, type Page } from "@playwright/test";
import { encodeShare, type ShareState } from "../../src/share/link";
import { hashHumanoidSpec, hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { G1_MJLAB_IO } from "../../src/robot/humanoid";
import { templateSpec } from "../../src/robot/templates";
import { writeSafetensors } from "../../src/policy/safetensors";

const SHOTS = "test-results/screenshots";
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const ingredient = (name: string) => fileURLToPath(new URL(`../fixtures/ingredients/${name}`, import.meta.url));
/** The wheel fixture's mesh as a plain .stl file (for the card editor). */
function wheelStlFile(): { name: string; mimeType: string; buffer: Buffer } {
  const pkg = JSON.parse(readFileSync(ingredient("wheel-stl.json"), "utf8")) as { shape: { data: string } };
  return { name: "wheel.stl", mimeType: "model/stl", buffer: Buffer.from(pkg.shape.data, "base64") };
}
const policyFile = (name: string) => fileURLToPath(new URL(`../fixtures/policies/line-follower/${name}`, import.meta.url));
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("dialog", (d) => void d.accept());
  return errors;
}

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.__paiSim?.ready || window.__paiSim?.error, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__paiSim.error), "simulator failed to load").toBeNull();
}

/** Run axe on the page as it is now; fail on serious or critical violations. */
async function audit(page: Page, name: string): Promise<void> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const bad = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => n.target.join(" ")).join("\n    ")}`);
  expect(bad, `${name}: serious or critical accessibility violations`).toEqual([]);
  // "Incomplete" = axe couldn't decide (e.g. text over the 3D canvas): listed in the report for a human to check.
  const unsure = results.incomplete.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id} ×${v.nodes.length}`);
  if (unsure.length) test.info().annotations.push({ type: "axe incomplete", description: `${name}: ${unsure.join(", ")}` });
}

/** A v2 recipe with every Details row: a policy, a claimed result and an ingredient. */
function v2Recipe(): ShareState {
  const robot = templateSpec("sensor-bot");
  const hf = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
  return {
    v: 2,
    robot,
    env: "line",
    policy: {
      weights: { sha256: sha256Hex("weights"), url: `${hf}/policy.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io: { observation: [{ source: "sensor:line_left", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 },
      license: "MIT",
      deterministic: true,
    },
    result: { score: 0.875, traceHash: sha256Hex("trace"), seeds: [1, 2, 3], engine: { mujoco: "3.3.7", runner: "paya-mlp/1" } },
    ingredients: [{ sha256: sha256Hex("part"), url: "https://huggingface.co/someone/parts/resolve/main/bracket.json", format: "paya-ingredient", license: "CC0-1.0" }],
  };
}

const panel = (page: Page, name: string) => page.getByRole("complementary", { name });
const header = (page: Page) => page.getByRole("banner");

/** Walk every screen, checking and screenshotting each. */
async function everyScreen(page: Page, tag: string): Promise<void> {
  const shot = (screen: string) => page.screenshot({ path: `${SHOTS}/a11y-${screen}-${tag}.png` });

  await open(page, "./");
  await expect(page.locator("#status")).toBeHidden();
  await audit(page, "the sim");
  await shot("home");

  // #45: "Describe the scene", shown while focused, and what it says.
  await page.locator("#describe").focus();
  await expect(page.getByRole("button", { name: "Describe the scene" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("#scene-live")).toContainText("starting spot");
  await audit(page, "Describe the scene");
  await shot("describe");
  await page.locator("#describe").blur();

  // #25: "Find my robot", shown after panning away from the rover (Shift + drag pans).
  const canvas = (await page.locator("#viewport canvas").boundingBox())!;
  await page.keyboard.down("Shift");
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width / 4, canvas.y + canvas.height / 3, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  const findRobot = page.getByRole("button", { name: "Find my robot" });
  await expect(findRobot).toBeVisible();
  const findBox = (await findRobot.boundingBox())!;
  if (tag.startsWith("phone")) expect(findBox.height).toBeGreaterThanOrEqual(44 - 0.5);
  await audit(page, "Find my robot");
  await shot("find-robot");
  await findRobot.click();
  await expect(findRobot).toBeHidden();

  // A2: the start screen (a returning visitor opens it from the Paya Sim name),
  // its pasted-link form with an error, and the tour's first step.
  await header(page).getByRole("button", { name: /Paya Sim/ }).click();
  const welcome = page.getByRole("dialog", { name: "What do you want to try?" });
  await expect(welcome).toBeVisible();
  await audit(page, "the start screen");
  await shot("welcome");
  await welcome.getByRole("button", { name: /^Open something shared/ }).click();
  await welcome.getByRole("textbox", { name: "Shared link" }).fill("nope");
  await welcome.getByRole("button", { name: "Open", exact: true }).click();
  await expect(welcome.getByRole("alert")).not.toBeEmpty();
  await audit(page, "the start screen's link form");
  // A8: Offerings, from the start screen; closing it goes back there.
  await welcome.getByRole("link", { name: /^Offerings/ }).click();
  const offerings = page.getByRole("dialog", { name: "Offerings" });
  await expect(offerings.getByRole("link").first()).toBeVisible();
  await audit(page, "Offerings");
  await shot("offerings");
  await offerings.getByRole("button", { name: "Close Offerings" }).click();
  await expect(welcome).toBeVisible();
  await welcome.getByRole("button", { name: /^Drive a robot/ }).click();
  const guide = page.locator("#guide");
  await expect(guide.getByRole("heading", { name: "Pick a robot" })).toBeVisible();
  await audit(page, "the tour");
  await shot("tour");
  await guide.getByRole("button", { name: "Skip the tour" }).click();
  await expect(guide).toBeHidden();
  // Skipping shows a toast; let it go so a half-faded toast isn't audited with the next screen.
  await expect(page.locator(".ui-toast")).toHaveCount(0, { timeout: 8_000 });

  // Builder.
  await header(page).getByRole("button", { name: "Build", exact: true }).click();
  const builder = panel(page, "Build your robot");
  await expect(builder).toBeVisible();
  await audit(page, "the builder");
  await shot("builder");
  // A9: My ingredients, with a refused file, then with a part in the list.
  const mine = builder.getByRole("region", { name: "My ingredients" });
  await mine.locator('input[type="file"]').setInputFiles(ingredient("blows-up.json"));
  await expect(mine.getByRole("alert")).toContainText("blew up");
  await mine.scrollIntoViewIfNeeded();
  await audit(page, "My ingredients with a refused file");
  await mine.locator('input[type="file"]').setInputFiles(ingredient("wheel-stl.json"));
  await expect(mine.getByRole("listitem")).toHaveCount(1);
  await expect(page.locator(".ui-toast")).toHaveCount(0, { timeout: 8_000 });
  await audit(page, "My ingredients with a part");
  await shot("my-ingredients");
  // A9: the card editor for a 3D file, then its Details, then a refusal.
  await mine.locator('input[type="file"]').setInputFiles(wheelStlFile());
  const editor = page.getByRole("dialog", { name: "Make an ingredient" });
  await expect(editor).toBeVisible();
  await expect(editor.getByText(/Weighs about/)).toBeVisible();
  await audit(page, "the card editor");
  await shot("card-editor");
  await editor.locator("summary", { hasText: "Details" }).click();
  await editor.getByLabel("The file's units").selectOption("m");
  await editor.getByRole("button", { name: "Add to My ingredients" }).click();
  await expect(editor.getByRole("alert")).toContainText("too big");
  await audit(page, "the card editor with Details and a refusal");
  await shot("card-editor-refused");
  // #49: a part too heavy for the gate is flagged next to its weight, and refused right above Add.
  await editor.getByLabel("The file's units").selectOption("cm");
  await editor.getByLabel("Made of").selectOption("steel");
  await expect(editor.locator("#ce-mass")).toContainText("too heavy");
  await editor.getByRole("button", { name: "Add to My ingredients" }).click();
  await expect(editor.getByRole("alert")).toContainText("too heavy");
  await shot("card-editor-too-heavy");
  await page.locator("#card-editor").evaluate((x) => x.scrollTo(0, x.scrollHeight)); // nothing half under the sticky footer
  await audit(page, "the card editor with a part that's too heavy");
  await editor.getByRole("button", { name: "Cancel" }).click();
  await expect(editor).toBeHidden();
  // A9: the part on the robot ("On your robot"), then taken off again so the recipe can be shared below.
  await mine.getByRole("button", { name: /^Put on robot: / }).click();
  const onRobot = builder.getByRole("region", { name: "On your robot" });
  await expect(onRobot.getByRole("listitem")).toHaveCount(1);
  await onRobot.scrollIntoViewIfNeeded();
  await audit(page, "a part on the robot");
  await shot("on-your-robot");
  await onRobot.getByRole("button", { name: /^Take off: / }).click();
  await expect(onRobot).toBeHidden();
  // A9: "Share" a part: the dialog, then a refused link.
  await mine.getByRole("button", { name: /^Share / }).first().click();
  const shareIngredient = page.getByRole("dialog", { name: /^Share “/ });
  await expect(shareIngredient).toBeVisible();
  await audit(page, "share an ingredient");
  await shot("share-ingredient");
  await shareIngredient.getByRole("textbox", { name: "Paste the file's link" }).fill("not a link");
  await shareIngredient.getByRole("button", { name: "Check and share" }).click();
  await expect(shareIngredient.getByRole("alert")).toContainText("https://");
  await audit(page, "share an ingredient, refused");
  await shareIngredient.getByRole("button", { name: "Cancel" }).click();
  await expect(shareIngredient).toBeHidden();
  await builder.getByRole("button", { name: "Close the builder" }).click();

  // Code panel: the code view, then the blocks view.
  await header(page).getByRole("button", { name: "Code", exact: true }).click();
  const code = panel(page, "Program your robot");
  await expect(code).toBeVisible();
  await code.getByRole("button", { name: "Code", exact: true }).click();
  await expect(code.getByRole("textbox", { name: "Program" })).toBeVisible();
  await audit(page, "the code panel");
  await shot("code");
  await code.getByRole("button", { name: "Blocks", exact: true }).click();
  await expect(code.locator(".blocklySvg").first()).toBeVisible({ timeout: 20_000 });
  await audit(page, "the blocks editor");
  await shot("blocks");
  // #100: "How blocks work", opened.
  await code.getByText("How blocks work").click();
  await expect(code.getByText("run 50 times a second")).toBeVisible();
  await audit(page, "the blocks editor's help");
  await code.getByRole("button", { name: "Close the code panel" }).click();

  // Share dialog.
  await header(page).getByRole("button", { name: "Share recipe", exact: true }).click();
  const share = page.getByRole("dialog", { name: "Share recipe" });
  await expect(share.getByRole("textbox", { name: "Link" })).toHaveValue(/#s=/);
  const link = await share.getByRole("textbox", { name: "Link" }).inputValue();
  await audit(page, "the share dialog");
  await shot("share");
  // A3: "Use it in other MuJoCo apps" (the .mjz download), opened.
  await share.getByText("Use it in other MuJoCo apps").click();
  await expect(share.getByRole("button", { name: "Download model (.mjz)" })).toBeVisible();
  await audit(page, "the share dialog's model download");
  await shot("share-mjz");
  await share.getByRole("button", { name: "Close sharing" }).click();

  // An environment's goal banner.
  await open(page, "./?env=line");
  await expect(page.locator("#goal")).toBeVisible();
  await audit(page, "the goal banner");
  await shot("goal");
  // A7: the walkway world.
  await open(page, "./?env=walk");
  await expect(page.locator("#goal")).toContainText("finish line");
  await audit(page, "the walkway");
  await shot("walkway");
  // A7: a humanoid recipe, standing on the walkway, with its remix bar and Details.
  await open(page, `./#s=${await encodeShare({ v: 2, humanoid: { kind: "humanoid", version: 1, body: "g1", name: "Walker" }, env: "walk" })}`);
  await expect(page.getByRole("region", { name: "Remix" })).toContainText("Walker");
  await page.getByRole("region", { name: "Remix" }).getByText("Details", { exact: true }).click();
  await expect(page.getByRole("region", { name: "Remix" })).toContainText("BSD-3-Clause");
  await audit(page, "a humanoid recipe");
  await shot("humanoid-recipe");
  // #147: a humanoid recipe with a brain, standing still until it's watched (nothing is fetched before the tap).
  const g1 = { kind: "humanoid", version: 1, body: "g1", name: "Walker" } as const;
  await open(page, `./#s=${await encodeShare({ v: 2, humanoid: g1, env: "walk", policy: { weights: { sha256: "a".repeat(64), url: "https://huggingface.co/someone/g1/resolve/0123456789abcdef0123456789abcdef01234567/model.safetensors", format: "safetensors" }, robot: hashHumanoidSpec(g1), io: G1_MJLAB_IO, license: "Apache-2.0", deterministic: true } })}`);
  await expect(page.locator("#hint")).toContainText("“Watch it drive itself” to see its brain walk it");
  await audit(page, "a humanoid recipe waiting for its brain");
  await shot("humanoid-recipe-waiting");

  // A page opened from a link: the remix bar.
  await open(page, link.replace(/^https?:\/\/[^/]+\/pai-sim\//, "./"));
  await expect(page.getByRole("region", { name: "Remix" })).toBeVisible();
  await audit(page, "the remix bar");
  await shot("remix");

  // A file that isn't a model: the load error.
  await page.locator("#file-input").setInputFiles(fixture("invalid.xml"));
  await expect(page.locator("#load-error")).toBeVisible();
  await audit(page, "the load error");
  await shot("load-error");
  await page.getByRole("button", { name: "Dismiss error" }).click();

  // A model that opens: a toast says so.
  await page.locator("#file-input").setInputFiles(fixture("pendulum.xml"));
  await expect(page.locator(".ui-toast")).toHaveText(/Opened "pendulum.xml"/);
  await audit(page, "the toast");
  await shot("toast");

  // A3: a recipe with a policy and a claimed result: its Details, opened.
  await open(page, `./#s=${await encodeShare(v2Recipe())}`);
  const details = page.getByRole("region", { name: "Remix" }).getByText("Details", { exact: true });
  await audit(page, "the remix bar with Details closed");
  await details.click();
  await expect(page.getByRole("region", { name: "Remix" })).toContainText("Claimed score");
  await audit(page, "the remix bar's Details");
  await shot("remix-details");
  // #129: Hide folds the bar to one line (the claim and "Show").
  await page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Hide" }).click();
  await expect(page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Show" })).toBeVisible();
  await audit(page, "the remix bar, hidden to one line");
  await shot("remix-hidden");
  await page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Show" }).click();

  // A3/A4: the shared line follower's brain driving the robot ("Watch it drive itself"),
  // its file served from the checked-in fixture at a Hugging Face-style address.
  const weights = readFileSync(new URL("../fixtures/policies/line-follower/model.safetensors", import.meta.url));
  const lineIo = JSON.parse(readFileSync(new URL("../fixtures/policies/line-follower/io.json", import.meta.url), "utf8"));
  const brainUrl = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567/model.safetensors";
  await page.route(brainUrl, (route) => route.fulfill({ status: 200, body: weights, headers: { "access-control-allow-origin": "*" } }));
  const watchable = v2Recipe();
  watchable.policy = { ...watchable.policy!, io: lineIo, weights: { sha256: sha256Hex(new Uint8Array(weights)), url: brainUrl, format: "safetensors" } };
  delete watchable.ingredients;
  await open(page, `./#s=${await encodeShare(watchable)}`);
  await page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Watch it drive itself" }).click();
  await expect(page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Stop watching" })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".ui-toast")).toContainText("Its brain is driving");
  await audit(page, "a shared brain driving");
  await shot("watch-policy");
  await page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Stop watching" }).click();
  // A6: "Check it on this device": its verdict, and Details with the "Checked on this device" group.
  await page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Check it on this device" }).click();
  await expect.poll(async () => (await page.evaluate(() => window.__paiSim.check())).verdict, { timeout: 90_000 }).not.toBeNull();
  await audit(page, "the check's verdict");
  await page.getByRole("region", { name: "Remix" }).getByText("Details", { exact: true }).click();
  await expect(page.getByRole("region", { name: "Remix" }).getByRole("heading", { name: "Checked on this device" })).toBeVisible();
  await audit(page, "Details after a check");
  await shot("check-details");
  // A6 box 4: a remix whose body changed keeps its brain, marked "made for a different body".
  const otherBody = { ...watchable, robot: { ...watchable.robot!, chassis: "chassis_large" as const }, parent: { ...watchable } };
  delete otherBody.result;
  await open(page, `./#s=${await encodeShare(otherBody)}`);
  await expect(page.getByRole("region", { name: "Remix" }).locator(".remix-fit")).toContainText("made for a different body");
  await audit(page, "a brain made for a different body");
  await shot("policy-other-body");
  // …and the same mark when the person changes the body of a robot whose brain fitted it.
  await open(page, `./#s=${await encodeShare(watchable)}`);
  await header(page).getByRole("button", { name: "Build", exact: true }).click();
  await panel(page, "Build your robot").getByRole("radio", { name: /Large chassis/ }).check();
  await expect(page.getByRole("region", { name: "Remix" }).locator(".remix-fit")).toContainText("made for the body you opened");
  await audit(page, "a brain marked after the body changed");
  await shot("policy-body-changed");
  await page.getByRole("button", { name: "Close the builder" }).click();
  // The reaching arm: its own hint, the Lift slider, and the tag beside the target.
  await open(page, "./?scene=reach");
  await expect(page.locator("#hint")).toContainText("arm's hand");
  await expect(page.locator("#hint")).toBeVisible(); // phones too (#65)
  const lift = page.getByRole("slider", { name: "Lift" });
  await expect(lift).toBeVisible();
  await lift.fill("20");
  await expect(page.locator("#reach-tag")).toHaveText("20 cm up");
  await audit(page, "the reaching arm");
  await shot("reach");

  // A6 box 1: "Give it a brain" in the builder: the form, a refusal, then a brain from files on this device.
  await open(page, "./?env=line");
  await header(page).getByRole("button", { name: "Build", exact: true }).click();
  const brain = panel(page, "Build your robot").locator(".brain-panel");
  await brain.getByText("Give it a brain (trained policy)").click();
  const address = brain.getByRole("textbox", { name: "Brain file address" });
  await expect(address).toBeVisible();
  await audit(page, "give it a brain");
  await address.fill("not an address");
  await brain.getByRole("button", { name: "Add brain" }).click();
  await expect(brain.getByRole("alert")).toContainText("https://");
  await audit(page, "give it a brain, refused");
  await brain.locator(".brain-file-input").setInputFiles([policyFile("model.safetensors"), policyFile("io.json")]);
  await expect(brain.locator(".brain-name")).toContainText("(from this device)");
  await audit(page, "a brain from this device");
  await shot("brain-attached");
}

/**
 * A6 box 5: "Time its laps" for a brain given by its address (its own test,
 * so the long every-screen walk keeps its time budget): attached, timing,
 * and its lap time. "Stop timing" is in ownClaim.spec.ts.
 */
async function timingScreens(page: Page, tag: string): Promise<void> {
  const hub = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567";
  await page.route(`${hub}/model.safetensors`, (route) =>
    route.fulfill({ status: 200, body: readFileSync(policyFile("model.safetensors")), headers: { "access-control-allow-origin": "*" } }),
  );
  await page.route(`${hub}/io.json`, (route) =>
    route.fulfill({ status: 200, body: readFileSync(policyFile("io.json")), headers: { "access-control-allow-origin": "*" } }),
  );
  await open(page, "./?env=line");
  await header(page).getByRole("button", { name: "Build", exact: true }).click();
  const brain = panel(page, "Build your robot").locator(".brain-panel");
  await brain.getByText("Give it a brain (trained policy)").click();
  await brain.getByRole("textbox", { name: "Brain file address" }).fill(`${hub}/model.safetensors`);
  await brain.getByRole("button", { name: "Add brain" }).click();
  const time = brain.getByRole("button", { name: "Time its laps" });
  await expect(time).toBeVisible();
  await audit(page, "a brain that can be timed");
  await time.click();
  // Usually still timing here; on a fast machine it may already have finished.
  await expect(brain.locator(".brain-timed")).toContainText(/Timing it here|measured on this device/);
  await audit(page, "a brain's laps being timed");
  await expect(brain.locator(".brain-timed")).toContainText("measured on this device", { timeout: 120_000 });
  await audit(page, "a brain's lap time");
  await page.screenshot({ path: `${SHOTS}/a11y-brain-timed-${tag}.png` });
}

/**
 * A7 part 1: a shared brain that reads a steering command is driving, and
 * the drive pad (and its hint) stay up to steer it. Its own test, like
 * timing, so the every-screen walk keeps its time budget.
 */
async function steerScreens(page: Page, tag: string): Promise<void> {
  const hub = "https://huggingface.co/paya/steer-rover/resolve/0123456789abcdef0123456789abcdef01234567";
  const weights = Buffer.from(
    writeSafetensors({ layers: [{ inSize: 5, outSize: 2, weight: Float64Array.from([8, 0, -3, 0, 0, 8, 0, 3, 0, 0]), bias: new Float64Array(2), activation: "linear" }] }),
  );
  await page.route(`${hub}/model.safetensors`, (route) => route.fulfill({ status: 200, body: weights, headers: { "access-control-allow-origin": "*" } }));
  const robot = templateSpec("sensor-bot");
  const state: ShareState = {
    v: 2,
    robot,
    env: "playground",
    policy: {
      weights: { sha256: sha256Hex(new Uint8Array(weights)), url: `${hub}/model.safetensors`, format: "safetensors" },
      robot: hashRobotSpec(robot),
      io: {
        observation: [
          { source: "command", size: 3 },
          { source: "phase:0.8", size: 2 },
        ],
        action: { actuators: ["left", "right"], scale: [1, 1] },
        controlHz: 50,
      },
      license: "MIT",
      deterministic: true,
    },
  };
  await open(page, `./#s=${await encodeShare(state)}`);
  await page.getByRole("region", { name: "Remix" }).getByRole("button", { name: "Watch it drive itself" }).click();
  await expect.poll(async () => (await page.evaluate(() => window.__paiSim.policy())).state, { timeout: 30_000 }).toBe("running");
  await expect(page.locator("#drive-pad")).toBeVisible();
  await audit(page, "a steerable brain driving, with the pad");
  await page.screenshot({ path: `${SHOTS}/a11y-brain-steer-${tag}.png` });
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test(`desktop: every screen passes the accessibility check (${scheme})`, async ({ page }) => {
      test.setTimeout(180_000);
      const errors = watchErrors(page);
      await everyScreen(page, `desktop-${scheme}`);
      expect(errors).toEqual([]);
    });

    test(`desktop: timing a brain's laps passes the accessibility check (${scheme})`, async ({ page }) => {
      test.setTimeout(180_000);
      const errors = watchErrors(page);
      await timingScreens(page, `desktop-${scheme}`);
      expect(errors).toEqual([]);
    });

    test(`desktop: steering a brain passes the accessibility check (${scheme})`, async ({ page }) => {
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      await steerScreens(page, `desktop-${scheme}`);
      expect(errors).toEqual([]);
    });

    test.describe("on a phone", () => {
      test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

      test(`phone: every screen passes the accessibility check (${scheme})`, async ({ page }) => {
        test.setTimeout(180_000);
        const errors = watchErrors(page);
        await everyScreen(page, `phone-${scheme}`);
        expect(errors).toEqual([]);
      });

      test(`phone: timing a brain's laps passes the accessibility check (${scheme})`, async ({ page }) => {
        test.setTimeout(180_000);
        const errors = watchErrors(page);
        await timingScreens(page, `phone-${scheme}`);
        expect(errors).toEqual([]);
      });

      test(`phone: steering a brain passes the accessibility check (${scheme})`, async ({ page }) => {
        test.setTimeout(120_000);
        const errors = watchErrors(page);
        await steerScreens(page, `phone-${scheme}`);
        expect(errors).toEqual([]);
      });
    });
  });
}

// #79: a recipe opened from Offerings names what was picked; its bar, with its program running.
for (const scheme of ["light", "dark"] as const) {
  for (const [size, device] of [["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ["desktop", {}]] as const) {
    test.describe(`an opened Offering, ${size}, ${scheme}`, () => {
      test.use({ ...device, colorScheme: scheme });
      test(`an Offering's bar passes the accessibility check (${size}, ${scheme})`, async ({ page }) => {
        const errors = watchErrors(page);
        const offerings = JSON.parse(readFileSync(new URL("../../src/ui/offerings.json", import.meta.url), "utf8")) as { entries: { id: string; link: string; title: string }[] };
        const e = offerings.entries.find((x) => x.id === "line-program")!;
        await open(page, `./?offering=${e.id}${e.link}`);
        const bar = page.getByRole("region", { name: "Remix" });
        await expect(bar).toContainText(e.title);
        await audit(page, "an opened Offering");
        await page.screenshot({ path: `${SHOTS}/a11y-offering-opened-${size}-${scheme}.png` });
        await bar.getByRole("button", { name: "Run its program" }).click();
        await expect(bar.getByRole("button", { name: "Stop the program" })).toBeVisible();
        await audit(page, "an opened Offering, its program running");
        await bar.getByRole("button", { name: "Stop the program" }).click();
        await expect(bar.getByRole("button", { name: "Run its program" })).toBeVisible();
        expect(errors).toEqual([]);
      });
    });
  }
}

// #54: a part refused because it would touch the ground, in the builder's alert.
const RULER = JSON.stringify({
  format: "paya-ingredient",
  version: 1,
  card: {
    name: "Ruler",
    material: "plastic",
    attachments: [
      { name: "end", pos: [-0.15, 0, 0], axis: [-1, 0, 0] },
      { name: "base", pos: [0, 0, -0.003], axis: [0, 0, -1] },
    ],
    joint: "none",
    collision: "box",
    license: "MIT",
  },
  shape: { kind: "mjcf", xml: '<geom name="bar" type="box" size="0.15 0.015 0.003"/>' },
});
for (const scheme of ["light", "dark"] as const) {
  for (const [size, device] of [["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ["desktop", {}]] as const) {
    test.describe(`a part refused at the ground, ${size}, ${scheme}`, () => {
      test.use({ ...device, colorScheme: scheme });
      test(`a part that would touch the ground passes the accessibility check (${size}, ${scheme})`, async ({ page }) => {
        const errors = watchErrors(page);
        await open(page, "./?env=playground");
        await header(page).getByRole("button", { name: "Build", exact: true }).click();
        const builder = panel(page, "Build your robot");
        await builder.getByRole("region", { name: "My ingredients" }).locator('input[type="file"]').setInputFiles({ name: "ruler.json", mimeType: "application/json", buffer: Buffer.from(RULER) });
        await builder.getByRole("button", { name: "Put on robot: Ruler" }).click();
        const row = builder.getByRole("region", { name: "On your robot" }).getByRole("listitem");
        await row.getByRole("combobox", { name: "Where Ruler goes" }).selectOption("front");
        await expect.poll(async () => (await page.evaluate(() => window.__paiSim.builderSpec())).ingredients?.[0]?.spot).toBe("front");
        await row.getByRole("combobox", { name: "Touches at: which point of Ruler touches the robot" }).selectOption({ label: "base" });
        const alert = builder.getByRole("alert").filter({ hasText: "would touch the ground" });
        await expect(alert).toBeVisible();
        await alert.scrollIntoViewIfNeeded();
        await audit(page, "a part refused because it would touch the ground");
        await page.screenshot({ path: `${SHOTS}/a11y-ground-refused-${size}-${scheme}.png` });
        expect(errors).toEqual([]);
      });
    });
  }
}

// #133: a part refused because it would kick the robot (its joint jumps into the floor), in the builder's alert.
const JACK = JSON.stringify({
  format: "paya-ingredient",
  version: 1,
  card: { name: "Jack", material: "plastic", attachments: [{ name: "b", pos: [0, 0, 0], axis: [0, 0, -1] }], joint: "none", collision: "box", license: "MIT" },
  shape: {
    kind: "mjcf",
    xml: '<geom type="box" size="0.01 0.01 0.01"/><body pos="0 0 0.01"><joint type="slide" axis="0 0 1" limited="true" range="-0.5 -0.4"/><geom type="box" size="0.03 0.03 0.03" mass="5"/></body>',
  },
});
for (const scheme of ["light", "dark"] as const) {
  for (const [size, device] of [["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ["desktop", {}]] as const) {
    test.describe(`a part refused for kicking the robot, ${size}, ${scheme}`, () => {
      test.use({ ...device, colorScheme: scheme });
      test(`a part that would kick the robot passes the accessibility check (${size}, ${scheme})`, async ({ page }) => {
        const errors = watchErrors(page);
        await open(page, "./?env=playground");
        await header(page).getByRole("button", { name: "Build", exact: true }).click();
        const builder = panel(page, "Build your robot");
        await builder.getByRole("region", { name: "My ingredients" }).locator('input[type="file"]').setInputFiles({ name: "jack.json", mimeType: "application/json", buffer: Buffer.from(JACK) });
        await builder.getByRole("button", { name: "Put on robot: Jack" }).click();
        const alert = builder.getByRole("alert").filter({ hasText: "would jump and kick the robot" });
        await expect(alert).toBeVisible();
        await alert.scrollIntoViewIfNeeded();
        await audit(page, "a part refused because it would kick the robot");
        await page.screenshot({ path: `${SHOTS}/a11y-kick-refused-${size}-${scheme}.png` });
        expect(errors).toEqual([]);
      });
    });
  }
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("every visible control is at least 44×44 px", async ({ page }) => {
    const tooSmall = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("button, select, .file-button, input:not([type=radio]):not([type=checkbox]), .b-choice")]
          .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest(".visually-hidden, .blocklyToolboxDiv"))
          .map((e) => ({ what: e.id || e.getAttribute("aria-label") || e.textContent?.trim().slice(0, 30), box: e.getBoundingClientRect() }))
          .filter(({ box }) => box.width < 44 - 0.5 || box.height < 44 - 0.5)
          .map(({ what, box }) => `${what}: ${Math.round(box.width)}×${Math.round(box.height)}`),
      );
    await open(page, "./?env=line");
    await header(page).getByRole("button", { name: "Build", exact: true }).click();
    expect(await tooSmall(), "builder").toEqual([]);
    await page.getByRole("button", { name: "Close the builder" }).click();
    await header(page).getByRole("button", { name: "Code", exact: true }).click();
    await panel(page, "Program your robot").getByRole("button", { name: "Code", exact: true }).click();
    expect(await tooSmall(), "code panel").toEqual([]);
    await page.getByRole("button", { name: "Close the code panel" }).click();
    await header(page).getByRole("button", { name: "Share recipe", exact: true }).click();
    const share = page.getByRole("dialog", { name: "Share recipe" });
    await expect(share.getByRole("textbox", { name: "Link" })).toHaveValue(/#s=/);
    const link = await share.getByRole("textbox", { name: "Link" }).inputValue();
    expect(await tooSmall(), "share dialog").toEqual([]);
    await open(page, link.replace(/^https?:\/\/[^/]+\/pai-sim\//, "./"));
    await expect(page.getByRole("region", { name: "Remix" })).toBeVisible();
    await page.locator("#file-input").setInputFiles(fixture("invalid.xml"));
    await expect(page.locator("#load-error")).toBeVisible();
    expect(await tooSmall(), "remix bar and load error").toEqual([]);
  });
});

// #109: a small phone (360×640). Build open, Blocks running, and a shared recipe just
// opened each pass axe in light and dark, with every visible control still 44×44 px.
for (const scheme of ["light", "dark"] as const) {
  test.describe(`a 360×640 phone, ${scheme}`, () => {
    test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, colorScheme: scheme });

    test(`small phone: Build, Blocks running and a recipe pass the accessibility check (${scheme})`, async ({ page }) => {
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      const tooSmall = () =>
        page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>("button, select, .file-button, input:not([type=radio]):not([type=checkbox]), .b-choice")]
            .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest(".visually-hidden, .blocklyToolboxDiv"))
            .map((e) => ({ what: e.id || e.getAttribute("aria-label") || e.textContent?.trim().slice(0, 30), box: e.getBoundingClientRect() }))
            .filter(({ box }) => box.width < 44 - 0.5 || box.height < 44 - 0.5)
            .map(({ what, box }) => `${what}: ${Math.round(box.width)}×${Math.round(box.height)}`),
        );
      await open(page, "./?env=line");
      expect(await tooSmall(), "the sim").toEqual([]);
      await header(page).getByRole("button", { name: "Build", exact: true }).tap();
      await expect(panel(page, "Build your robot")).toBeVisible();
      await audit(page, "small phone, Build open");
      expect(await tooSmall(), "builder").toEqual([]);
      await page.screenshot({ path: `${SHOTS}/a11y-small-phone-build-${scheme}.png` });
      await page.getByRole("button", { name: "Close the builder" }).tap();
      await header(page).getByRole("button", { name: "Code", exact: true }).tap();
      const code = panel(page, "Program your robot");
      await code.getByRole("button", { name: "Blocks", exact: true }).tap();
      await expect(code.locator(".c-blocks .blocklySvg").first()).toBeVisible({ timeout: 30_000 });
      await code.getByLabel("Examples").selectOption({ label: "Follow a line" });
      await code.getByRole("button", { name: "Run" }).tap();
      await expect(code.getByRole("button", { name: "Stop" })).toBeVisible();
      await audit(page, "small phone, Blocks running");
      expect(await tooSmall(), "code panel").toEqual([]);
      await page.screenshot({ path: `${SHOTS}/a11y-small-phone-blocks-${scheme}.png` });
      const offerings = JSON.parse(readFileSync(new URL("../../src/ui/offerings.json", import.meta.url), "utf8")) as { entries: { id: string; link: string }[] };
      await open(page, `./${offerings.entries.find((x) => x.id === "line-program")!.link}`);
      await expect(page.getByRole("region", { name: "Remix" })).toBeVisible();
      await audit(page, "small phone, a recipe just opened");
      expect(await tooSmall(), "remix bar").toEqual([]);
      await page.screenshot({ path: `${SHOTS}/a11y-small-phone-recipe-${scheme}.png` });
      expect(errors).toEqual([]);
    });
  });
}

test.describe("follows the device's colour scheme", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`${scheme}: page and 3D sky use the ${scheme} tokens`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, "./");
      const colors = await page.evaluate(() => {
        const v = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
        return { bg: v("--color-bg"), scene: v("--color-scene"), floor: v("--color-floor"), sky: window.__paiSim.sceneColor() };
      });
      expect(colors.bg).toBe(scheme === "light" ? "#fbf4e8" : "#1c1512");
      expect(colors.sky).toBe(colors.scene);
      expect(await page.evaluate(() => window.__paiSim.floorColor())).toBe(colors.floor);
    });
  }

  test("switching light/dark while open updates the 3D sky", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, "./");
    const light = await page.evaluate(() => window.__paiSim.sceneColor());
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => page.evaluate(() => window.__paiSim.sceneColor())).not.toBe(light);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no animations and no camera gliding", async ({ page }) => {
    await open(page, "./");
    expect(await page.evaluate(() => window.__paiSim.cameraDamping())).toBe(false);
    await page.locator("#file-input").setInputFiles(fixture("pendulum.xml"));
    const toastEl = page.locator(".ui-toast");
    await expect(toastEl).toBeVisible();
    const seconds = await toastEl.evaluate((e) => parseFloat(getComputedStyle(e).animationDuration));
    expect(seconds).toBeLessThan(0.01);
  });

  test("without the setting the camera glides as before", async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: "http://localhost:4173/pai-sim/", reducedMotion: "no-preference" });
    const page = await ctx.newPage();
    await open(page, "./");
    expect(await page.evaluate(() => window.__paiSim.cameraDamping())).toBe(true);
    await ctx.close();
  });
});

test("the accessibility check catches real problems (so a pass means something)", async ({ page }) => {
  await open(page, "./");
  await page.evaluate(() => {
    const b = document.createElement("button");
    b.className = "ui-btn";
    document.querySelector(".actions")!.append(b); // a button with no name
    const p = document.createElement("p");
    p.textContent = "faint text";
    p.style.cssText = "color:#ccc;background:#fff;position:absolute;top:60px;left:10px";
    document.body.append(p);
  });
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const ids = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);
  expect(ids).toContain("button-name");
  expect(ids).toContain("color-contrast");
});

// #60: "Check it on this device" for a brain on a website the link chose, after the person said No to downloading from it.
for (const scheme of ["light", "dark"] as const) {
  for (const [size, device] of [["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ["desktop", {}]] as const) {
    test.describe(`a brain download declined, ${size}, ${scheme}`, () => {
      test.use({ ...device, colorScheme: scheme });
      test(`declining a brain from another website passes the accessibility check (${size}, ${scheme})`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
        page.on("dialog", (d) => void d.dismiss());
        const fetched: string[] = [];
        await page.route(/^https?:\/\/(?!localhost)/, (route) => {
          fetched.push(route.request().url());
          return route.fulfill({ status: 404, body: "" });
        });
        const recipe = v2Recipe();
        recipe.policy = { ...recipe.policy!, weights: { ...recipe.policy!.weights, url: "https://brains.example/line/policy.safetensors" } };
        recipe.result = JSON.parse(readFileSync(policyFile("claim.json"), "utf8"));
        delete recipe.ingredients;
        await open(page, `./#s=${await encodeShare(recipe)}`);
        const remix = page.getByRole("region", { name: "Remix" });
        await remix.getByRole("button", { name: "Check it on this device" }).click();
        await expect(remix.getByRole("status")).toHaveText("Didn't download the brain file, so nothing was sent to brains.example.");
        await audit(page, "a brain download declined");
        await page.screenshot({ path: `${SHOTS}/a11y-brain-host-declined-${size}-${scheme}.png` });
        expect(fetched).toEqual([]);
        expect(errors).toEqual([]);
      });
    });
  }
}

// #205: "Check it on this device" for a brain whose website redirects (not Hugging Face): refused, naming the cause.
for (const scheme of ["light", "dark"] as const) {
  for (const [size, device] of [["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ["desktop", {}]] as const) {
    test.describe(`a brain download that redirects, ${size}, ${scheme}`, () => {
      test.use({ ...device, colorScheme: scheme });
      test(`a brain website that redirects passes the accessibility check (${size}, ${scheme})`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
        page.on("dialog", (d) => void d.accept());
        const fetched: string[] = [];
        await page.route(/^https?:\/\/(?!localhost)/, (route) => {
          fetched.push(route.request().url());
          return route.fulfill({ status: 302, headers: { location: "https://cdn.brains.example/policy.safetensors", "access-control-allow-origin": "*" } });
        });
        const recipe = v2Recipe();
        recipe.policy = { ...recipe.policy!, weights: { ...recipe.policy!.weights, url: "https://brains.example/line/policy.safetensors" } };
        recipe.result = JSON.parse(readFileSync(policyFile("claim.json"), "utf8"));
        delete recipe.ingredients;
        await open(page, `./#s=${await encodeShare(recipe)}`);
        const remix = page.getByRole("region", { name: "Remix" });
        const check = remix.getByRole("button", { name: "Check it on this device" });
        if (size === "phone") await check.tap();
        else await check.click();
        await expect(remix.getByRole("status")).toContainText("tried to send us to a different address", { timeout: 60_000 });
        await audit(page, "a brain download that redirects");
        await page.screenshot({ path: `${SHOTS}/a11y-brain-redirect-${size}-${scheme}.png` });
        expect(fetched.every((u) => u === "https://brains.example/line/policy.safetensors")).toBe(true);
        expect(errors).toEqual([]);
      });
    });
  }
}

// #104: a recipe whose claim no check could match (its world has no score), with Details open.
for (const scheme of ["light", "dark"] as const) {
  for (const [size, device] of [["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ["desktop", {}]] as const) {
    test.describe(`a claim that can't be checked, ${size}, ${scheme}`, () => {
      test.use({ ...device, colorScheme: scheme });
      test(`a claim in a world with no score passes the accessibility check (${size}, ${scheme})`, async ({ page }) => {
        const errors = watchErrors(page);
        const fetched: string[] = [];
        await page.route(/^https?:\/\/(?!localhost)/, (route) => {
          fetched.push(route.request().url());
          return route.fulfill({ status: 404, body: "" });
        });
        const recipe = v2Recipe();
        recipe.env = "maze";
        recipe.result = { ...recipe.result!, seeds: [0], score: 3.2 };
        delete recipe.ingredients;
        await open(page, `./#s=${await encodeShare(recipe)}`);
        const remix = page.getByRole("region", { name: "Remix" });
        await expect(remix.getByRole("status")).toHaveText("This recipe claims a score, but this world has no score that can be checked yet.");
        await audit(page, "a claim that can't be checked");
        const details = remix.getByText("Details", { exact: true });
        if (size === "phone") await details.tap();
        else await details.click();
        await expect(remix).toContainText("no, this world has no score that can be checked yet");
        await audit(page, "a claim that can't be checked, Details open");
        await page.screenshot({ path: `${SHOTS}/a11y-uncheckable-claim-${size}-${scheme}.png` });
        expect(fetched).toEqual([]);
        expect(errors).toEqual([]);
      });
    });
  }
}
