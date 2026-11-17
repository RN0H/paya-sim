# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-17. `main` at `be1fc74`; open PR #13 at `add2bca`.

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 4/6 boxes. Open: component set, kitchen words | Merged before QA started. `main` suite green locally | #15 (medium) |
| A2 First-run experience | PR #13 open | #13: **pass with notes** | none |
| A3 Share v2 | 5/8 boxes. Open: replay, engine-version wording, MuJoCo Live | Merged before QA started. Golden hashes reproduce in Node and Chromium | none |
| A4 Policy runner | not started | none | none |
| A5 Line-follow policy | not started | none | none |
| A6 Policy share + verify | not started | none | none |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | not started | none | none |
| A9 Bring your own ingredient | Validator only (done in A3) | none | none |

## Checks on `main` (be1fc74)

- **`npm run check`:** typecheck OK, unit tests 373/373, build OK, e2e 110/110 (system Chrome 153). That includes axe on every screen and the performance budget.
- **Determinism:** golden trajectories (3 templates) are bit-exact, and all 10 golden hashes match, in Node and in Chromium.
- **WebKit not available:** the QA sandbox's proxy blocks the Playwright browser download (cdn.playwright.dev). Every WebKit check is an **owner** check for now.
- **CI is red on `main` for the last 2 pushes (8be93e6, be1fc74).** The failures are real-time checks (envs picker, scenes, smoke perf) and `share.spec` "a remix links back…" timing out on its 4th page. They differ from run to run, and runs take 15–21 minutes against 12 for A1. They don't reproduce locally. This looks like a slow or contended GitHub runner rather than a code regression, but CI can't currently be trusted as merge evidence. No issue filed: it hasn't flaked in a QA run.

## Alpha exit test progress

The stand-in is Chromium at 390×844 touch, because WebKit is unavailable.

1. **Open a shared recipe with a policy and a claim: works.** The recipe opens, the remix bar shows the lineage, Details shows the claimed score, and a pickle brain file is refused in plain words (`shareV2.spec`, phone).
2. **Weights download from Hugging Face and hash check: blocked.** This needs A4 (runner), A5 (a policy to share) and A6 (fetch and verify).
3. **Policy runs and its score matches, giving "verified on this device": blocked.** Needs A4 and A6.
4. **Remix and share their own link: works for robots and programs.** The policy and claim are carried in the format (A3), but there's nothing to run yet.

## Open `qa` issues

- High: none
- Medium: #15 landscape phone header hides Pause and Reset (lane:ux)
- Low: none

## Log

- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
