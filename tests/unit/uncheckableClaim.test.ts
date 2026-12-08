/**
 * #104: a claim that no check could ever match is decided from the link
 * alone, before anything is fetched or run. A world with no claim score
 * (maze, playground, sumo…) and an impossible score (a lap time of -1 s)
 * are never headlined as a number, never offered "Check it on this device",
 * and a check that is started anyway (the page's test hook, an old tab)
 * says the real reason instead of blaming the brain.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENVIRONMENTS } from "../../src/envs";
import { CLAIM_SCORES, claimProblem } from "../../src/policy/score";
import { checkOutcome, IMPOSSIBLE_SCORE, NO_SCORE, uncheckableClaim } from "../../src/policy/verify";
import { templateSpec } from "../../src/robot/templates";
import { claimHeadline, claimSummary, IMPOSSIBLE_SCORE_HEADLINE, NO_SCORE_HEADLINE, NOT_STANDARD_HEADLINE, shareDetails } from "../../src/share/details";
import { sha256Hex } from "../../src/share/hash";
import type { ClaimedResult, ShareState } from "../../src/share/link";
import { currentEngine } from "../../src/share/version";

const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const a5 = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const STANDARD = [0, 1, 2, 3, 4, 5, 6, 7];
const OLDER = { mujoco: "3.3.7", runner: "paya-mlp/1" };
const claimOver = (seeds: number[], over: Partial<ClaimedResult> = {}): ClaimedResult => ({ score: 3.2, traceHash: sha256Hex("t"), seeds, engine: currentEngine(), ...over });
const recipe = (env: string | undefined, result: ClaimedResult): ShareState => ({ v: 2, robot: templateSpec("sensor-bot"), ...(env ? { env } : {}), result });
const row = (s: ShareState, term: string) => shareDetails(s).find((r) => r.term === term);

/** Every world that has no claim score today. */
const UNSCORED = ENVIRONMENTS.map((e) => e.id).filter((id) => !Object.prototype.hasOwnProperty.call(CLAIM_SCORES, id));

describe("which claims can be checked (#104)", () => {
  it("there are worlds without a claim score to test (the maze among them)", () => {
    expect(UNSCORED).toContain("maze");
    expect(UNSCORED.length).toBeGreaterThan(1);
  });

  it("a world with no claim score: whatever the seeds, score or version", () => {
    for (const env of [...UNSCORED, undefined, null, "", "__proto__", "toString", "nowhere"]) {
      for (const c of [claimOver([0]), claimOver(STANDARD), claimOver(STANDARD, { score: -1 }), claimOver([7, 7], { engine: OLDER })]) {
        expect(claimProblem(env, c), String(env)).toBe("no-score");
      }
    }
  });

  it("an impossible score: a time at or below zero", () => {
    for (const env of ["line", "walk"]) {
      for (const score of [-1, 0, -0, -1e-9, -Number.MAX_VALUE, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(claimProblem(env, claimOver(STANDARD, { score })), `${env} ${score}`).toBe("impossible-score");
      }
      for (const score of [Number.MIN_VALUE, 0.01, 12.26, 1e6]) expect(claimProblem(env, claimOver(STANDARD, { score }))).toBeNull();
    }
  });

  it("other starts come first (their verdict also handles another version, #95)", () => {
    expect(claimProblem("line", claimOver([7, 7], { score: -1 }))).toBe("not-standard");
    expect(claimProblem("line", claimOver([0]))).toBe("not-standard");
  });

  it("the A5 claim and an honest walkway claim can be checked", () => {
    expect(claimProblem("line", a5)).toBeNull();
    expect(claimProblem("walk", claimOver(STANDARD, { score: 9.9 }))).toBeNull();
  });
});

describe("the verdict, before anything is fetched or run (#104)", () => {
  it("a world with no score says so, never blaming the brain", () => {
    const out = uncheckableClaim("maze", claimOver([0]));
    expect(out).toEqual({ kind: "couldnt-verify", reason: "no-score", message: `Couldn't verify on this device: ${NO_SCORE}` });
    // Whatever a run would have said, the check's verdict names the real reason.
    const matching = { ok: true as const, traceHash: sha256Hex("t"), score: 3.2, runs: 1 };
    expect(checkOutcome(claimOver([0]), matching, "maze")).toEqual(out);
    expect(checkOutcome(claimOver([0]), { ok: false, error: "Scores can't be claimed in Maze yet." }, "maze")).toEqual(out);
    expect(checkOutcome(claimOver([0]), null, "maze")).toEqual(out);
    // A newer version's claim in a world that gains a score later still reads honestly here ("yet").
    expect(uncheckableClaim("maze", claimOver([0], { engine: OLDER }))).toMatchObject({ reason: "no-score" });
  });

  it("an impossible score says so, whatever this device measured", () => {
    const claim = claimOver(STANDARD, { score: -1 });
    const out = { kind: "couldnt-verify", reason: "impossible-score", message: `Couldn't verify on this device: ${IMPOSSIBLE_SCORE}` };
    expect(uncheckableClaim("line", claim)).toEqual(out);
    expect(checkOutcome(claim, { ok: true, traceHash: claim.traceHash, score: -1, runs: 8 }, "line")).toEqual(out);
    expect(uncheckableClaim("walk", { ...claim, engine: OLDER })).toEqual(out);
  });

  it("checkable claims get no early verdict", () => {
    expect(uncheckableClaim("line", a5)).toBeNull();
    expect(uncheckableClaim("walk", claimOver(STANDARD))).toBeNull();
  });

  it("the words are plain and never say verified", () => {
    for (const s of [NO_SCORE, IMPOSSIBLE_SCORE, NO_SCORE_HEADLINE, IMPOSSIBLE_SCORE_HEADLINE]) {
      expect(s).not.toMatch(/verified|seed|hash|policy|deterministic/i);
    }
  });
});

describe("the remix bar's line and Details (#104)", () => {
  it("a world with no score: no number headlined, no check offered", () => {
    expect(claimHeadline(recipe("maze", claimOver([0])), "maze")).toEqual({ line: NO_SCORE_HEADLINE, checkable: false });
    // A recipe that names no world opens in the default one, which has no score.
    expect(claimHeadline(recipe(undefined, claimOver(STANDARD)), ENVIRONMENTS[0]!.id)).toEqual({ line: NO_SCORE_HEADLINE, checkable: false });
  });

  it("an impossible score: no number headlined, no check offered", () => {
    const s = recipe("line", { ...a5, score: -1 });
    expect(claimHeadline(s, "line")).toEqual({ line: IMPOSSIBLE_SCORE_HEADLINE, checkable: false });
    expect(claimHeadline(s, "line").line).not.toMatch(/-1/);
  });

  it("unchanged for the claims #95 and A6 already handle", () => {
    expect(claimHeadline(recipe("line", a5), "line")).toEqual({ line: claimSummary(recipe("line", a5)), checkable: true });
    expect(claimHeadline(recipe("line", claimOver([7, 7])), "line")).toEqual({ line: NOT_STANDARD_HEADLINE, checkable: false });
    // Other starts from another version: Check gives A6's version message (nothing is downloaded).
    const older = recipe("line", claimOver([0], { engine: OLDER }));
    expect(claimHeadline(older, "line")).toEqual({ line: claimSummary(older), checkable: true });
    expect(claimHeadline({ v: 2, env: "line" }, "line")).toEqual({ line: null, checkable: false });
    // ...but an impossible number from other starts and another version is still never headlined.
    expect(claimHeadline(recipe("line", claimOver([0], { engine: OLDER, score: -1 })), "line")).toEqual({ line: IMPOSSIBLE_SCORE_HEADLINE, checkable: false });
  });

  it("Details say it can't be checked, and why", () => {
    const maze = recipe("maze", claimOver([0]));
    expect(row(maze, "Claimed score")?.value).toBe("Score: 3.20 over 1 run (can't be checked on this device)");
    expect(row(maze, "Can this score be checked")).toMatchObject({ value: "no, this world has no score that can be checked yet", group: "sharer" });
    const negative = recipe("line", { ...a5, score: -1 });
    expect(row(negative, "Claimed score")?.value).toBe("Average lap time: -1.00 s over 8 runs (can't be checked on this device)");
    expect(row(negative, "Can this score be checked")?.value).toBe("no, this score isn't possible in this world");
    // A same-version claim from other starts (#95) can't be checked either; another version's keeps "yet".
    expect(row(recipe("line", claimOver([7, 7])), "Claimed score")?.value).toBe("Average lap time: 3.20 s over 2 runs (can't be checked on this device)");
    expect(row(recipe("line", claimOver([7, 7], { engine: OLDER })), "Claimed score")?.value).toBe("Average lap time: 3.20 s over 2 runs (not checked on this device yet)");
    // Checkable claims keep their rows as they were.
    expect(row(recipe("line", a5), "Can this score be checked")).toBeUndefined();
    expect(row(recipe("line", a5), "Claimed score")?.value).toBe("Average lap time: 12.26 s over 8 runs (not checked on this device yet)");
  });
});
