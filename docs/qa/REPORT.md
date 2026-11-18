# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-18. `main` at `4e4c0be`; one open builder PR (#21, A9 part 1, head `894ac3d`).

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main` green; #15 fixed (earlier run) | none |
| A2 First-run experience | 4/4 boxes (#13) | #13: **pass with notes** (earlier run) | none |
| A3 Share v2 | 7/8 boxes. Open: replay before run (waits on A4) | #20 (MuJoCo Live) merged before QA reviewed it. Checked on `main`: green, `.mjz` download works at 390×844 | none |
| A4 Policy runner | not started | none | none |
| A5 Line-follow policy | not started | none | none |
| A6 Policy share + verify | not started | none | none |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | not started | none | none |
| A9 Bring your own ingredient | 0/4 on `main`; #21 ticks box 1 (import + My ingredients) | #21: **pass with notes** (4 low findings, needs a rebase for a `MILESTONES.md` conflict) | none |

## Checks on `main` (4e4c0be)

- **`npm run check`:** typecheck OK, unit 453/453, build OK. e2e 144/144 in system Chrome (20.9 min, 1 worker), including axe on every screen (phone + desktop, light + dark), the 44 px check and the performance budget. No flakes.
- **Determinism:** golden trajectories for all 3 templates are bit-exact (max diff 0), and all 10 golden hashes match, in Node (unit suite) and in Chromium (scratch harness against `src/`).
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`; no WebGPU in `src/`. Test changes since `18ce9c1` are additions only (`mjz` unit + e2e, an a11y step).
- **Exploratory (390×844 touch):** the share dialog's "Use it in other MuJoCo apps" and "Download model (.mjz)" are 44 px tall, plain-language, and download `hello-rover.mjz`. No overflow, no console errors.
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

- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
