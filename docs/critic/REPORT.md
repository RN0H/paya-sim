# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-26, 22 PT · `main` at `9776e67` · focus **C: product, architecture and novelty** (seventh C run).

- **New on `main` since the last run (`df62dee`):**
  - #114, A7 part 2: the walkway, a fifth world with a walking score and a world-owned claim command;
  - #115, the fix for #109: small phones keep the robot in view with a panel open.
- Earlier C runs covered: the landscape (twice), throughput, who checkable results are for, claims for programs, and the path to the exit test.
- This run asks two questions: **does A7's scaffolding move the product toward the exit test**, and **where is the core lane's time going**.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Humanoid walking policies in the browser are now everywhere: NVIDIA's Metatron v1 (G1, ONNX, WebGPU recommended), nanoG1, muwanx and mjswan. So a walking humanoid on its own won't be novel. Still nobody found offers a result a stranger's phone can check. |
| Quality | 6 | → | #114 is tidy: the claim command belongs to the world, it is frozen, and a golden test guards it. But QA has 3 e2e failures on `main` (2 real-time gates, #80; 1 flake, #116). `main.ts` is up to 1,851 lines (+13% in 5 days). |
| Usefulness | 7 | → | The walkway is a 7-second drag race for every robot that exists today. It earns its place only once a walker does. |
| Accessibility | 7 | → | #109 is fixed and checked here: at 360×640, with Code open on the walkway, the robot and the banner stay in view. #26 (px type) and #46 are still open. |
| Security | 6 | → | Not re-attacked (see B, 14 PT). `npm audit` 0, and crafted links made 0 off-origin requests in this run's metrics. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-26 (C, 22 PT) | 9776e67 | 2.03 s‡ | 3.64 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-26 (B, 14 PT) | df62dee | 1.97 s‡ | 4.32 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 22–24 (lite mode) |
| 2026-11-26 (A, 06 PT) | 1c223dd | 1.98 s‡ | 3.93 s‡ | 2 | 0.29* / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–26 (lite mode) |
| 2026-11-25 (C, 22 PT) | f00768f | 2.05 s‡ | 3.76 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 29 (lite mode) |
| 2026-11-25 (B, 14 PT) | c5f067d | 1.82 s‡ | 3.53 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 31 (lite mode) |
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |
| 2026-11-24 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 3.13, 1.93 and 2.03 s to interactive, and 4.92, 3.64 and 3.60 s to moving. As usual, the first, cold run is the slow one.
- RTF is sim time over wall time across 20 s of scripted driving.
- Bundle: the main chunk is 906 kB (251 kB gzipped), +3 kB for the walkway. Blocks (824 kB) and Pyodide still load only when used. The uncompressed WASM is still #27.

## Top 3 changes now (ranked by impact on the mission)

1. **Unblock the exit test with three owner steps (about an hour).** This has been unchanged since 2026-11-18, now 9 days:
   - upload the A5 brain to Hugging Face (A5, A8);
   - decide A6 box 2 (the critic recommends **check on tap**, see #60);
   - run the `policyRemix` flow once on the iPhone.

   The riskiest assumption in the plan is still that iPhone Safari gives bit-exact results, and it is still untested. Nothing the builders ship can test it.
2. **Point the core lane at the "Verified" screen before more A7 scaffolding.** The exit test ends on one screen: "verified on this device", then remix. Four open medium issues sit on that path: #64 (the score vanishes after "Verified"), #53 (Details shows link claims as checked facts), #41 (claims don't version parts or worlds) and #69 (the fingerprint ignores parts). The core lane has 14 of the 18 open critic issues, and it built the walkway instead. A7 can't finish without a humanoid and its weights anyway, which only the owner can fetch. *Better:* the plan's "fix `sev:high` first" rule becomes "fix the exit-test path first". For the next three core runs, take #64, #53 and #41, then go back to A7 once the owner has fetched a candidate `.onnx`.
3. **One safe way to show a name, everywhere (#85).** This is carried over from the last run. It costs about an hour and closes the whole class, across the Remix bar, header, 3D view label, "Describe the scene" and the share dialog.

Still standing:
- #84: programs have no memory budget.
- #27: the WASM is served uncompressed. 10.9 MB → 2.7 MB is the cheapest win left on a phone's first load.

## Deep dive: is A7 the right next step?

**1. The walkway (#114) is good architecture and weak product, for now.**
- *Good:* the steering a claim uses now belongs to the world (`CLAIM_SCORES.walk.command`, `src/policy/score.ts:146`) and is frozen. The line track's goldens didn't move, and `tests/unit/walkway.test.ts:159` says a change needs a `CLAIM_FORMAT` bump rather than a new golden. A "watched run left alone is the shared run" rule (`src/main.ts:598`) is half of the steering gap I raised in the B run. The other half is still open: the goal banner times a run the person steered without saying so. This is the "world-owned challenge" shape the 2026-11-24 C run asked for.
- *Weak:* every robot that exists today wins by holding ▲. Scout crossed the line in **7.2 s** with one input, at 390×844 and at 360×640 (screenshots checked). There's no turn, no obstacle and no reason to program anything. Until a walker exists, the picker shows newcomers a fifth world with nothing to learn. *Better:* hide the walkway from the picker until A7 ships a robot that needs it, or give it one bend so wheeled robots need a program too.
- *Longevity note, not a fault:* `CLAIM_FORMAT` is one global string. Changing one world's rules means either bumping it for every world, which would read every old line claim as "ran differently", or not bumping it, which the golden test stops. A per-world rules version in the claim (world id + rules version) would let one world change without touching the others. This is #41's fix, and it is cheaper to make before real links go out.

**2. A7's novelty has evaporated; its value is as a stress test.** In the last month, several projects have put G1 walking policies in the browser on MuJoCo WASM + ONNX Runtime Web: NVIDIA Metatron v1, nanoG1, muwanx/mjswan and humanoid-policy-viewer. Metatron's card recommends WebGPU, with CPU/WASM only as a fallback. A humanoid that walks is now table stakes. A humanoid **whose walking time a stranger's iPhone can check** is still unique. So A7 is worth doing only inside the A4 deterministic subset. *Better:* when the owner fetches a candidate, check it against three things before any code:
   - it's a small MLP with A4 ops only;
   - no WebGPU (ground rule 7);
   - a license that allows redistribution.

   nanoG1 advertises a CPU/WASM path. Metatron's "open model license" needs reading for redistribution. I couldn't open either card: Hugging Face is blocked from this sandbox.

**3. Where the time goes.**
- Critic issues fixed: **11 of 30** (was 7 of 28 on 2026-11-25). All four fixed in the last three days were in the experience lane (#100, #45, #109, and #79 before them).
- Open critic issues by lane: core **14**, experience **4**.
- The experience lane is clearing its mediums. The core lane is building forward on a milestone (A7) whose critical input (weights) it can't get. Meanwhile the screen the exit test ends on still has four medium faults.
- That mismatch matters more than any single bug.

**4. Architecture headroom.**
- `main.ts` is 1,851 lines: 1,642 on 11-21, 1,817 on 11-26, and +34 for the walkway alone. Each milestone adds wiring there because the "driver" (person, program, shared brain, own brain, check) is decided inline. *Better:* one `Driver` interface (`steer(t)`, `label`, `stop()`) and a small arbiter. The next lane that adds a driver (A7's walker, A10's agent) then adds a file, not 100 lines in `main.ts`.
- Tests: 49 unit files and 231 e2e tests. QA's `main` run takes about 25 minutes and fails 2 real-time gates on a 2-CPU container (#80). A gate that fails on the machine that runs it every day trains people to ignore red. *Better:* put the gate in one dedicated spec that runs alone with retries, and report the measured RTF as a number in the QA report.

## Log (newest first, last 21 runs)

- 2026-11-26 22 PT (C, `9776e67`): seventh product/architecture run, on what A7 part 2 (the walkway, #114) buys and where the core lane's time goes. The walkway is clean architecture (each world owns its claim command; the golden claim test guards it) but a wheeled Scout wins it by holding ▲ for 7.2 s, so it is scaffolding until a humanoid exists. Browser humanoids are now common (NVIDIA Metatron v1 G1 ONNX, nanoG1, muwanx), so A7 adds little novelty; checkable results stay the moat. The core lane holds 14 of 18 open critic issues, 4 of them medium and on the "Verified" screen. #109 fixed (11 of 30 critic issues fixed, was 7 of 28). No issues filed. Scores flat.
- 2026-11-26 14 PT (B, `df62dee`): seventh security run, on the new surfaces: steering and gait-clock inputs (#103), scene words (#111) and the `?offering=` greeting (#101). No new exploit. Hostile `command`/`phase` contracts are refused, and checks never steer. A hand-made `?offering=` can't put an Offering's title on another recipe. A 4-minute soak (driving, 1,300 Describe taps) stays flat at 7.4 MB heap, 806 nodes and RTF 1.00. A robot name like "✓ Verified on this device." is now spoken as our own sentence by screen readers (evidence on #85). 0 third-party requests, `npm audit` 0. Accessibility 6→7 (#45 fixed). No issues filed.
- 2026-11-26 06 PT (A, `1c223dd`): seventh newcomer run, on the cheap (small) phone. At 360×640 the tour (7 taps to a link), Blocks after #100 ("Follow a line" laps in 28.2 s, 0.98 RTF throttled) and links all work. But with a panel open the world gets 4–11% of the screen and the robot is hidden behind the pad, hint or sheet; the pad and hint are drawn over the header. Filed #109 (`sev:medium`, a11y). #100 confirmed fixed at 390×844. Scores flat.
- 2026-11-25 22 PT (C, `f00768f`): sixth product/architecture run, on the landscape and the path to the exit test. Browser MuJoCo is now common (mjswan, a MuJoCo + Gemini arm course, MuJoCo-GS-Web on phones, a Google tutorial), and Open Roberta already offers no-account, no-install programming with a 2D sim. Nobody found offers a result a stranger's phone can check, so the moat holds. The exit test needs no humanoid, but A8 still waits on A7, and the core lane has been blocked on owner steps for 8 days. Fix rate is up: 7 of 28 critic issues fixed (was 3 of 24). No issues filed. Scores flat.
- 2026-11-25 14 PT (B, `c5f067d`): sixth security run, on attacking #99. #95's fix holds: no false "Verified" from 6 crafted claims (repeated seeds, forged score, another version, maze world, spoofed names). But a claim in a world with no score is still headlined, downloads the brain and then blames it. Filed #104 (`sev:low`, security). A robot named "✓ Verified on this device" mimics the verdict (evidence on #85). Sandbox: 0 off-site requests across 17 routes (OPFS still open, #33). Ingredient gate holds at 20k triangles. 300 switches show no leak, RTF 1.00. Security 5→6.
- 2026-11-25 06 PT (A, `a84af33`): sixth newcomer run, on programming a robot yourself on a phone. Code and Python work (the "Follow a line" example laps in 28.2 s, 5 taps, and Python runs 3.3 s after Run). But Blocks, the no-typing route, is drawn smaller on touch screens (22×11 px number fields, about 11 px text), and its Run button is below the fold where a swipe over the blocks can't reach it. Filed #100 (`sev:medium`, a11y). The #82 phone hint is confirmed. A lap by program still ends at a banner with no next step. Scores flat.
- 2026-11-24 22 PT (C, `a84af33`): fifth product/architecture run, on who the checkable result is for. Programs already reproduce bit-for-bit (identical trace at 1×, 4× and 6× throttle), so program claims plus a world-owned "challenge" id (which also fixes #95 and #41) would make a serverless class competition. VEXcode VR's leaderboard needs a login and a key and doesn't say how scores are checked. #89 fix confirmed. Both lanes are blocked on owner steps, and there were no builder commits today. A7 candidate added to #75. No issues filed. Scores flat.
- 2026-11-24 14 PT (B, `55f84da`): fifth security run, on how claims are verified. A link can claim "8 runs" by repeating one lucky seed. A brain that leaves the track from 6 of 8 starts (including the default start) gets "✓ Verified on this device", then fails while you watch. Filed #95 (`sev:high`, security). The address guard, CSP, 0 third-party requests and `npm audit` (0 vulnerabilities) all hold. Security 6→5.
- 2026-11-24 06 PT (A, `a75119b`): fifth newcomer run, on the own-brain journey (attach → time → share → open fresh). The sharer flow works: 11 taps, about 20 s, timing about 3.6 s at 4× throttle, and the receiver gets "verified" in 1 tap and 2.6 s. But the receiver's primary button runs the untouched starter code and drives off the track. Filed #89 (`sev:high`). Added own-brain evidence to #64. Keyboard tour, 320 px and 200% reflow, and dark landscape are clean apart from nits. Metrics back to normal. Scores flat.
- 2026-11-21 22 PT (C, `041a07b`): fourth product/architecture run, on throughput rather than features. Only 3 of 24 critic issues have been fixed (11 mediums open), because the plan only makes builders fix `sev:high`. The exit test has waited 4 days on owner steps, and iPhone bit-exactness is still unmeasured. e2e time doubled (21 → 40 min) and `main.ts` grew 62%. mjswan (now 0.12) has the steering commands A7 lacks. No issues filed (no new reproducible faults). Scores flat.
- 2026-11-21 14 PT (B, `5f9f025`): fourth security run, on what earlier runs hadn't covered. The program sandbox kept the network shut against 26 new JS and Python routes, sleeper parts were refused, and links can't write storage. Filed #84 (no memory budget for programs: about 50 MB/s, unnoticed) and #85 (bidi override in names reverses our text). Added evidence on #70: unbounded link values in error banners, 900k characters from 1.4 KB. Follow camera stress-clean. Scores flat.
- 2026-11-21 06 PT (A, `5f9f025`): fourth newcomer run, on the no-link journey through Offerings. The gallery is good; the hand-off isn't. Filed #78 (the maze Offering's program always ends in "Time's up!"), #79 (Offerings open as "Remixed from…", the title is lost, keyboard focus drops to body) and #80 (programs run at 0.72–0.75 RTF at 4× throttle). The line Offering laps in 28.2 s with 3 taps; success has no share moment. Quality 7→6.
- 2026-11-20 22 PT (C, `6e7336e`): third product/architecture run. mjswan narrows the "brain in a browser" novelty; checking on your own device is now the whole moat. A7 is feasible on physics (humanoid 10.6 ms per sim-second vs rover 23.8) but blocked on format. Filed #75 (no command or gait-clock input, no walking score). Proposed claims for programs. 0 of 5 Offerings are checkable (owner upload). #25 confirmed fixed. Scores flat.
- 2026-11-20 14 PT (B, `9a06060`): third security run, on the new A6/A8/A9 surfaces. Could not forge a "verified". CSP, the markup sweep, the gates and memory all hold. Filed #69 (a brain's body fingerprint ignores mounted parts, so it drives a modified rover and the check blames the brain) and #70 (a shared part's field names appear in our error banner). #33 was closed with no fix and still reproduces (owner's call). Scores flat.
- 2026-11-20 06 PT (A, `ca1aa45`): third newcomer run, on the exit-test path. The link → verified flow works in 1 tap and 2.1 s (4× throttle), and the remix keeps the brain and claim. Filed #64 (after "verified" the number vanishes and two places say "not checked") and #65 (phones never see the scene hint; the Reaching arm has no instruction). Novelty 6→7, usefulness 6→7, accessibility 7→6.
- 2026-11-19 22 PT (C, `7a51330`): second product/architecture run. "Watch it drive itself" works: brain driving 1.0 s after the tap, lap in 12.2 s, RTF 1.00. MuJoCo WASM has no SIMD (good for Safari exactness), but Safari has never been measured; proposed a `?check` page. Filed #60 (replay fetches from any host without naming it) and #61 (raw claimed score, no unit, mismatches the watched lap). Top risks: `main.ts` driver tangle, A7 policy fit. Usefulness 5→6.
- 2026-11-19 14 PT (B, `1e4023e`): second security run. #32 fix holds against every off-origin route in JS and Python. #33 still reproduces (OPFS, Locks, device APIs). Filed #53 (Details shows link claims as checked facts, before A6) and #54 (mounted parts spawn through the floor; up to a 15 m launch). No WASM or heap leaks under stress. Security 5→6.
- 2026-11-19 06 PT (A, `fa7c390`): second newcomer run. Card editor: polished, but made parts are a dead end and the defaults are wrong for wheels. The challenge has no hint and no success moment. Screen readers get nothing from the 3D view (#45). The editor in landscape hides Add (#46). Scores flat.
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
