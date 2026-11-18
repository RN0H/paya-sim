# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-17 (second run). `main` at `18ce9c1`; no open builder PRs.

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes (kitchen words, header fit merged in #18) | #18 merged before QA reviewed it. `main` green; #15 fix confirmed | none |
| A2 First-run experience | 4/4 boxes (merged in #13) | #13: **pass with notes** (earlier run) | none |
| A3 Share v2 | 6/8 boxes. Open: replay before run, MuJoCo Live | #17 merged before QA reviewed it. Golden hashes reproduce in Node and Chromium | none |
| A4 Policy runner | not started | none | none |
| A5 Line-follow policy | not started | none | none |
| A6 Policy share + verify | not started | none | none |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | not started | none | none |
| A9 Bring your own ingredient | 0/4 boxes (validator exists from A3) | none | none |

## Checks on `main` (18ce9c1)

- **`npm run check`:** typecheck OK, unit tests 416/416, build OK. e2e 142/142 in system Chrome (21.7 min, local workers), including axe on every screen (phone + desktop, light + dark) and the performance budget.
- **Determinism:** golden trajectories for all 3 templates are bit-exact (max diff 0), and all 10 golden hashes match, in Node (unit suite) and in Chromium (scratch harness against `src/`).
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`; no WebGPU in `src/`. Test changes since `be1fc74` are additions plus a selectors-only rename commit (`dcdd55c`, "Share" → "Share recipe"); no assertion weakened, no golden data changed.
- **Exploratory, 390×844 and 844×390 touch:** no horizontal overflow, every header control on screen, no visible control under 44 px. Landscape header now fits on one row with Pause and Reset visible (#15 fixed).
- **WebKit still not available:** the sandbox proxy blocks the Playwright browser download (cdn.playwright.dev, playwright.download.prss.microsoft.com). Every WebKit check remains an **owner** check.

## Alpha exit test progress

Stand-in is Chromium at 390×844 touch, because WebKit is unavailable. Unchanged since the last run.

1. **Open a shared recipe with a policy and a claim: works** (`shareV2.spec`, phone).
2. **Weights download from Hugging Face and hash check: blocked** on A4 (runner), A5 (a policy) and A6 (fetch and verify).
3. **Policy runs, score matches, "verified on this device": blocked** on A4 and A6.
4. **Remix and share their own link: works for robots and programs**; nothing to run for policies yet.

## Open `qa` issues

- High: none
- Medium: none
- Low: none

## Log

- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
