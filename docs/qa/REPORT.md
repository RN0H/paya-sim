# QA report

Living report from the QA agent (see "QA" in `MILESTONES.md`). Newest run first.

**Last run:** 2026-12-13 (midday). `main` is `8c4c9dd` (#261 merged). Its code is identical to #261's head `1a33e56`, which passed last run. **No builder PRs are open.**
- **`main` is fully green:** `npm run check` with system Chrome on 2 CPUs: unit 1282/1282; e2e 385 passed, 4 skipped (WebKit), 0 failed, 30.3 min. The three program real-time gates that flaked (#257) all passed under full-suite load. #257 is closed by the merge; the evidence is on the issue.
- No `sev:high` issues are open. New critic issues since the last report: #263 and #265 (medium, core), #266 (low, ux). The critic re-measured #80 on `8c4c9dd` and it no longer reproduces on a 4-core host (RTF 1.00 at 4× throttle).
- **For the owner:** #80 can likely be closed now that the throttled real-time gates are green under load (see the critic's comment). Every open alpha box still waits on you: "on open" vs "on tap", the Hugging Face upload, and a walking brain for A7.

## Milestones

| Milestone | Built on `main` | QA verdict | Open `qa` issues |
|---|---|---|---|
| A1 Identity + design system | 6/6 boxes | `main`: axe passes on every screen | #58 (low); critic #150, #151, #153 (medium, a11y), #182 and #193 (low, a11y); #221 (medium, a11y: no progress shown while loading. The download is now 3 MB, since #225) |
| A2 First-run experience | 4/4 boxes (#13) | **pass with notes** (earlier run). The tour is green on `main`. | critic #212 (medium: the tour's demo drive starts the Playground's clock), #214 (medium, a11y, new: the goal tip covers the builder's Close after a link) |
| A3 Share v2 | 8/8 boxes | `main` green. #70 is closed by #200. #30 is fixed by #254 (confirmed on `main`). | critic #152 (medium, pasting a link), #161 (medium, the phone's Back gesture leaves the app) |
| A4 Policy runner | 7/7 boxes | `main` green. The goldens and claim traces reproduce in Node and Chromium. No claim or hash changed. | #185 (low) |
| A5 Line-follow policy | 4/4 boxes (#36) | The claim reproduces in Node and Chromium. The Hugging Face upload is an **(owner)** step. | critic #160 (medium, dark mode: the line is nearly invisible); #230 (low) |
| A6 Policy share + verify | 5/6 boxes. Left: box 2, the owner's "on open" vs "on tap" decision. | `main` green. Critic #205 is fixed by #249 and confirmed on `main` (real redirecting server). | #92, #163, #189, #223 and #251 (low); critic #263 (medium, new: "Verified" stays after the body changes), #61 (low) |
| A7 Humanoid showcase | 0/4 boxes. Parts 1–5 and #149 are merged. | `main` green. Every box waits on a walking brain **(owner)**. | #117 (low), #155 (low); critic #75 (medium) |
| A8 Offerings | 2/4 boxes. The rover entry waits for the owner's upload; the humanoid entry waits for A7. | `offerings.spec` green on `main` | none |
| A9 Bring your own ingredient | 4/4 boxes (#56) | `main` green. A link's part names are filtered (#215). | #50, #58 and #217 (low); critic #144 (medium), #139 (medium), #140 (low) |

Outside the milestones:
- Program sandbox:
  - JavaScript: memory is capped (#192), and the log cap and `import()` hold.
  - Python: #174 (medium) and #175 (low) are still open. Both wait on the owner's call on Python's `js` module.
- Blocks on a phone: critic #183 (low) and #171 (medium).
- The drive pad on a phone: #207 (low, new: a long toast hides it) and critic #201 (medium).
- A first visit on mobile data: #27 is fixed by #225 (11.2 MB → 3.0 MB over the LAN). What the person sees while it loads is still critic #221 (medium, a11y).
- Left from #225, by its own note: `npm run dev` still serves raw files, and `dist/tools/` isn't compressed. Neither is on a phone's path.
- Hosting on the LAN: #233 is fixed by #241. The dev server still serves the source with `--host` (now warned about); making preview the only documented way is the owner's call. #234 is fixed by #245 (merged); `compressed.test.ts` holds on `main`.
- Blocks in a link: critic #259 (medium, security, new: a 4 KB Blocks link freezes the tab for about 6 minutes).
- Opening files yourself: critic #248 (low, security: texture and height-field sizes aren't checked before compiling).
- Test flakes: #213 (medium), `memoryPlain.spec:82`, didn't flake in the last two full runs. #257 is fixed by #261 and confirmed on `main` `8c4c9dd`.
- Programs: critic #265 (medium, new: a lap a program wins isn't carried by its link), #266 (low, new: only the Line track has a winning Code example), #255 (low), #170 (medium, a11y) and #172 (low). Critic #80 (low, the throttled real-time HUD) no longer reproduces after #261.

## Checks on `main` (full run on `8c4c9dd`)

- A full `npm run check` with system Chrome on 2 CPUs:
  - Typecheck and build are OK.
  - Unit tests are 1282/1282, including the golden traces, the hashes and the claim traces, all in Node.
  - e2e: 385 passed, 4 skipped (WebKit), 0 failed, in 30.3 minutes. The axe checks and the performance test passed. The real-time gates `blocks.spec:128`, `code.spec:113` and `python.spec:109` passed under full-suite load.
- **Determinism:** the goldens reproduce in Node and Chromium. No golden, hash or claim changed.
- **Ground rules:** `@mujoco/mujoco` is exactly `3.17.0`. There's no WebGPU, and the network is mocked.
  - Since `4390ca8`, `tests/` only gained `unit/loop-message-delay.test.ts`, with no lines removed.
- **WebKit is still unavailable.** `npx playwright install webkit` is blocked (the Playwright CDN isn't reachable from this sandbox), so every WebKit check is an **(owner)** check.

## Alpha exit test progress

Unchanged since 12-04 (the exit-test path is green in the full e2e run on `main` `8c4c9dd`). The rover runs in Chromium at 390×844 touch, standing in for WebKit, with the Hugging Face fetch mocked from the fixture. A humanoid link runs the same open, check, run and share flow, and waits for a brain.

1. **Open a shared recipe with a policy and a claim: works.**
2. **Weights download and the hash checks out: works, with the network mocked.**
3. **Policy runs, the score matches, "verified on this device": works.**
4. **Remix and share their own link: works.**

Still blocking, all **(owner)** steps:
- the real Hugging Face upload of the A5 brain;
- A6 box 2, a decision;
- the same flow on the owner's iPhone, in Safari.

Related: critic #152 (a pasted link with a trailing period is refused) affects how a stranger *receives* step 1. Since #188, steps 1–4 also work for a recipe whose robot carries its own part. Since #220, a link whose claim can't be checked is never downloaded. Since #249, a brain address that redirects can't be put in a link (#251 covers the case without CORS headers).

## Open `qa` and `critic` issues

- **High:** none.
- **Medium:**
  - qa: #213 (core: a flaky test); #174 (core; the JavaScript half is fixed, Python is the owner's call); #165 (ux).
  - critic: #263 and #265 (core, new: "Verified" survives a body change; a program's lap isn't carried by its link); #259 (ux, security: a 4 KB Blocks link freezes the tab); #229 (ux: a link greets its receiver with version-control words); #221 (ux, a11y); #214 (ux, a11y); #212 (ux); #201 (ux, a11y: a quarter-second press on the pad turns the robot about 85°); #170 and #171 (ux; #170 is a11y); #160 and #161 (ux; #160 is a11y); #150, #151, #152 and #153 (ux; #150, #151 and #153 are a11y); #144 (ux, security); #139 (ux); #75 (core).
- **Low:**
  - qa: #251 (core, new: a redirect without CORS headers says "Check your connection"); #223 (core); #217 (ux); #207 (ux); #189, #185 and #175 (core; #175 is fixed for JavaScript but still open from Python); #166 (ux); #163, #155, #117 and #92 (core); #118, #119, #58 and #50 (ux).
  - critic: #266 (ux, new: only the Line track has a winning Code example); #255 (core: text passed to `setWheels` is reported as numbers); #248 (ux, security: a 0.3 KB model file makes the tab hold 1.5 GB); #238 (ux, a11y: welcome card buttons drop focus); #230 (ux); #202 (ux); #196 (core); #193 (ux, a11y); #182 (ux, a11y) and #183 (ux); #172 (ux); #140 and #123 (ux); #80 and #61 (core); and #46, #35, #34 and #26.
- **Closed since the last run:** #257 (fixed by #261, confirmed on `main`).

## Log

- 2026-12-13 (midday):
  - No open builder PRs. `main` `8c4c9dd` (#261 merged, same code as its tested head): unit 1282/1282; e2e 385 passed + 4 WebKit skips, with no failures. The three real-time gates passed under load; #257 confirmed fixed (evidence on the issue). No new qa issues. WebKit is still unavailable.
- 2026-12-12 (evening):
  - PR #261 (fix #257): **pass with notes**. Unit 1282/1282; e2e 385 passed + 4 WebKit skips, with no failures. The real-time gates passed 9/9 when repeated. #257's repro at 1280×720 is gone: RTF about 0.55 on `main` vs about 1.0 on the PR. 3 low notes: `loop.ts` is outside the lanes; drawing can fall to 4 fps where messages are badly starved (re-measure with #80); the PR's one-off a11y flake didn't recur.
  - `main` `2918700` has report changes only since `4390ca8`, so it wasn't re-run. No new qa issues. WebKit is still unavailable.
- 2026-12-12:
  - No open builder PRs. `main` `4390ca8` (#254 merged): unit 1271/1271; e2e 383 passed + 4 WebKit skips + 2 real-time gates failed under load (`blocks.spec:128`, `python.spec:109`), both passed 2/2 alone.
  - #254 reviewed on `main`: pass with notes. #30 confirmed fixed with 8 broken parts at 390×844 and in the headless checker (evidence on #30).
  - Filed #257 (medium): the program real-time gates flake under full-suite load (second separate run for `python.spec:109`).
- 2026-12-11 (late):
  - No open builder PRs. `main` `c7b02c7` (#245 and #249 merged): unit 1253/1253; e2e 382 passed + 4 WebKit skips, with no failures or retries.
  - #249 reviewed on `main`: pass with notes. #205 was confirmed fixed against a real HTTPS redirecting server (301, 302, 307 and 308 at Add brain; Watch and Check on a link).
  - Filed #251 (low): a redirect without CORS headers still says "Check your connection".
- 2026-12-11:
  - PR #245 (fix #234): **pass**. Unit 1239/1239; e2e 372 passed + 4 WebKit skips + 2 real-time gates failed under load (`code.spec:113`, `python.spec:109`), both passed alone. #234's repro over HTTP: 11.4 s → 23 ms. `main` `dd38369` is docs only since `c52964f`, so it wasn't re-run. No new qa issues.
- 2026-12-10 (late):
  - No open builder PRs. `main` `c52964f` (#241 merged, dev server only): unit 1205/1205; 109 e2e passed + 1 WebKit skip (compressed, python, sandbox, brainWork, a11y, smoke/perf, exit-test path). #241 reviewed on `main`: pass. #233 confirmed fixed. No new qa issues.
- 2026-12-10:
  - No open builder PRs. `main` `845f7f4` (#237 merged, lockfile only): `npm audit` 0; unit 1172/1172; 107 e2e passed + 1 WebKit skip (python, sandbox, brainWork, a11y, smoke/perf, exit-test path). #237 reviewed on `main`: pass. #159 confirmed fixed. No new qa issues.
- 2026-12-09 (evening):
  - No open builder PRs. `main` `a8edd87` (#228 merged) spot-checked: unit 1169/1169; 93 e2e passed + 1 WebKit skip (brainWork, a11y, smoke/perf, exit-test path). #158 confirmed fixed. No new qa issues.
- 2026-12-09:
  - PR #228 (fix #158): **pass with notes**. Unit 1169/1169; e2e 374 passed + 4 WebKit skips, with no retries.
  - #158's repro was refused on the rover and the G1. The cost boundary at 500 Hz holds (169 wide runs, 170 wide is refused), and an mjlab G1 brain still runs. 3 low notes.
  - `main` `f1590ab` is docs-only since `2b3659b`, so it wasn't re-run. No new issues.
- 2026-12-08 (evening):
  - No open builder PRs. On `main` `2b3659b` (#225 merged): unit 1158/1158; e2e 371 passed + 4 WebKit skips, with no retries.
  - #27 confirmed fixed by #225: 2.99 MB first visit over the LAN, gzip copies byte-identical, hostile requests fall through safely (evidence on the issue). No new issues.
- 2026-12-08:
  - No open builder PRs. On `main` `b1ec6b6` (#220 merged): unit 1107/1107; e2e 368 passed + 4 WebKit skips + 1 flake (`memoryPlain.spec:82`, which passed 3/3 when rerun; evidence on #213).
  - #104 confirmed fixed by #220: 11 hostile and control claim links at 390×844 (evidence on the issue).
  - Filed #223 (low): a tiny or huge positive lap is still headlined and downloaded, and one Details row disagrees with the headline.
- 2026-12-07 (evening):
  - No open builder PRs. `main` `8eaf8b6` (#211 and #215 merged) is fully green. Unit 1094/1094; e2e 363 passed + 4 WebKit skips, with no retries.
  - #187 confirmed fixed by #215: 13 hostile part names and point names at 390×844, and none reached the page (evidence on the issue).
  - Filed #217 (low: "Your own parts" above a part from a link).
- 2026-12-07:
  - PR #211 (fix #209): **pass with notes**. Unit 1090/1090; e2e 361 passed + 4 WebKit skips + 1 flake (`memoryPlain.spec:82`, which passed 3/3 on rerun).
  - 19 hostile links at 390×844: each names the right part or keeps its old message, and none quotes the link. 2 low notes: the sender's fallback wording is reachable from the app, and "reloading may help" is offered for a bad version.
  - Filed #213 (medium: `memoryPlain.spec:82` flaked in a second separate run).
  - `main` `1110905` (the same code as #204's head) wasn't re-run separately.
- 2026-12-06 (evening):
  - PR #204 (fix #203): **pass with notes**. Unit 1061/1061; e2e 359 passed + 4 WebKit skips, with no retries.
  - The hostile brain files and labels all quote nothing. 1 low note: NaN weights lose our own message, and "couldn't run here" reads as a device problem.
  - Filed #207 (low: a long toast hides the drive pad on a phone).
  - `main` `ff349f5` (the same code as #200's head) wasn't re-run separately.
