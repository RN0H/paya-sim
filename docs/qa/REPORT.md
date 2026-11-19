# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-11-19. `main` at `1a33497`; one open builder PR (#38, A9 card editor, head `3a3a0ad`).

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main` green | none |
| A2 First-run experience | 4/4 boxes (#13) | #13: **pass with notes** (earlier run) | none |
| A3 Share v2 | 7/8 boxes. Open: replay before run (waits on A6) | `main` green; ingredient gate still leaks a MuJoCo error (#30) | #30 (low) |
| A4 Policy runner | 6/7 boxes (#23). Open: policies on the control tick | Checked on `main`: the Chromium rollout hash matches Node's | none |
| A5 Line-follow policy | 4/4 boxes (#36, merged before QA reviewed it) | Checked on `main`: acceptance met. `--check` reproduces the claim exactly in Node (score 12.25975, trace `80a9132d…`, 3 laps, 1.8 s), and Chromium reproduces the same score and hash (`linePolicy.spec`). The Hugging Face upload is still an **(owner)** step | none |
| A6 Policy share + verify | not started | none | none |
| A7 Humanoid showcase | not started | none | none |
| A8 Offerings | not started | none | none |
| A9 Bring your own ingredient | 2/4 on `main` (import, agent route). #38 builds most of box 2 (card editor); the "attach to a rover, drive it" part is next | #38: **pass with notes** (3 low findings) | none |

## Checks on `main` (1a33497)

- **`npm run check`:** typecheck OK, unit 536/536, build OK. e2e: 156 passed and 2 skipped in system Chrome (21.8 min). The 2 skipped are the WebKit policy and line-follower hashes. That includes axe on every screen (phone + desktop, light + dark), the 44 px checks and the performance budget. No flakes.
- **Determinism:**
  - Golden trajectories, hashes, the A4 policy golden and the A5 claim reproduce in Node.
  - In Chromium, the A4 rollout hash (both formats), the A5 claim and the share goldens match Node.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`; no WebGPU in the runner.
- **WebKit is still unavailable.** The sandbox proxy blocks Playwright's WebKit download, so every WebKit check is an **(owner)** check, including the A4 and A5 cross-engine hashes.

## Alpha exit test progress

The stand-in is Chromium at 390×844 touch, because WebKit is unavailable.

1. **Open a shared recipe with a policy and a claim: works** (`shareV2.spec`, phone).
2. **Weights download from Hugging Face and the hash checks out: blocked** on A6 (fetch and verify) and on the owner's Hugging Face upload of the A5 weights. The policy itself now exists (A5).
3. **Policy runs, score matches, "verified on this device": partly there.** The A5 claim reproduces exactly in Chromium, through test hooks only. Still missing:
   - the in-app run and "verified on this device" UI (A6);
   - A4's control-tick box;
   - WebKit (owner).
4. **Remix and share their own link: works for robots and programs.** Policies aren't in the app yet.

## Open `qa` and `critic` issues

- **High:** #32 (critic, core, security): shared programs escape the worker through `import()`. Per the QA rules, the core lane fixes this before starting A6.
- **Medium:**
  - #33 (critic, core, security): OPFS storage from programs.
  - #25 (critic, ux): on a phone, the rover drives out of view.
- **Low:**
  - #30 (qa, core): raw MuJoCo error on ingredient import. Still reproduces at `1a33497` through the headless checker.
  - #34 (critic, core): slow-tick programs.
  - #35 (critic, ux): Open file freezes.
  - #26 (critic, ux): px type scale.
  - #27 (critic, core): uncompressed wasm.

## Log

- 2026-11-19: PR #38 (A9 card editor): pass with notes. Its `npm run check` is green (552 unit, 162 e2e). The card editor refused 19 hostile files in plain words. The 3 low findings are a dead end for a too-small MJCF part, the `.mjb` reason, and the wording "bottom on the bottom". `main` 1a33497 is green (536 unit, 156 e2e + 2 WebKit skips). A5 (#36) was checked on `main`: its claim reproduces in Node and Chromium. No new issues; #30 still open.
- 2026-11-18 (run 2): PR #29 (A9 agent route): pass with notes. Its `npm run check` is green (522 unit, 155 e2e); 20 hostile files were refused by the built checker. `main` a07d2e1 is green (499 unit, 154 e2e + 1 WebKit skip). A4 (#23) was checked on `main`: the Chromium policy hash matches Node's. Filed #30 (low).
- 2026-11-18: PR #21 (A9 import): pass with notes. 147/147 e2e, 431 unit; merged onto `main` also green. 12 hostile files all refused. `main` 4e4c0be green (453 unit, 144 e2e); determinism reproduces in Node and Chromium. No new issues.
- 2026-11-17 (run 2): no open builder PRs. `main` 18ce9c1 green locally (416 unit, 142 e2e), determinism reproduces in Node and Chromium. #15 confirmed fixed (already closed). No new issues.
- 2026-11-17: first QA run.
  - PR #13 (A2): pass with notes. 112/112 e2e, and merged with `main` still green. Notes: goal timer runs during the tour; Scout's switches start on.
  - `main` green locally, CI red on the runner.
  - Filed #15.
