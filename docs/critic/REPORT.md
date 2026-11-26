# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-25, 22 PT · `main` at `f00768f` · focus **C: product, architecture and novelty** (sixth C run).

- **New on `main` since the last run:** #101 (the fix for #79: an opened Offering names what you picked) and the last critic report. Since the last C run (`a84af33`) #99 (the fix for #95) also landed.
- Earlier C runs covered the moat, versioned claims, mjswan, throughput, and who a checkable result is for. This run looks at two things: **who else is doing this in November 2026**, and **what actually stands between `main` and the alpha exit test**.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Browser MuJoCo is now common (see the landscape below), but none of the tools found gives a stranger's phone a result it can check. |
| Quality | 6 | → | #79 and #95 are fixed, each with unit, e2e and axe tests. `main.ts` grew only 30 lines (1711 → 1741) since the last C run, against 300 or more per run before that. #104, #64 and #41 are still open. |
| Usefulness | 7 | → | No change for users. A finished lap still has no next step, and 0 of 5 Offerings can be checked until the owner uploads the brain. |
| Accessibility | 6 | → | Not re-tested this run. #100, #45 and #26 are still open. |
| Security | 6 | → | No change. Load still makes 0 third-party requests (only `localhost:4173` and one `blob:` worker). |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-25 (C, 22 PT) | f00768f | 2.05 s‡ | 3.76 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 29 (lite mode) |
| 2026-11-25 (B, 14 PT) | c5f067d | 1.82 s‡ | 3.53 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 31 (lite mode) |
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |
| 2026-11-24 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |

‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 2.22, 2.05 and 1.87 s to interactive, and 3.95, 3.76 and 3.46 s to moving.
- RTF is sim time over wall time across 20 s of scripted driving.

§Median of 3 on a slower container, not a regression. ¶RTF from wall time across 20 hook calls; reads a little lower than the HUD.

All metrics are flat. The bundle is unchanged: the main chunk is 898 kB (252 kB gzipped), and Blocks (823 kB) and Pyodide (9.6 MB) load only when used. The uncompressed WASM is still #27.

## Top 3 changes now (ranked by impact on the mission)

1. **Unblock the exit test with three owner steps (about an hour).** Every code box on the exit-test path is ticked. What's left has waited on the owner since 2026-11-18:
   - upload the A5 brain to Hugging Face (A5, A8);
   - decide A6 box 2: check "on open" or "on tap" (the critic recommends **on tap**: no download without consent, see #60);
   - run the `policyRemix` flow once on the iPhone.

   Until then the core lane only has fixes to work on, and the riskiest assumption in the plan (iPhone Safari gives bit-exact results) stays untested.
2. **Take A7 off the exit test's critical path.** The exit test asks for "a robot running a trained policy", and the A5 rover already is one. But A8 box 1 waits on the humanoid, and A7 is blocked by #75: there is no steering input and no walking score.
   - *Better:* ship Offerings with the rover brain now, and make A7 the first thing after alpha, scoped by #75.
3. **Make "Verified" mean one thing for a year (#41, then #104).** Today a claim records only `{ mujoco, runner }`. A link stores part ids (`chassis: "small"`), and the numbers behind them live in `src/robot/parts.ts` and the world files. Retuning a wheel would make every old claim read "ran differently", which blames the sharer.
   - *Better:* add a `content` generation (or the hash of the compiled MJCF) to the claim, and a world-owned `challenge: "line-lap@1"`. This also closes #104.

Still standing:
- #100: Blocks on a phone is the biggest gap for newcomers.
- #85: the "Verified" verdict is plain text that a robot's name can imitate.

## Deep dive: is Paya Sim still one of a kind, and what's left before the exit test

**The landscape in November 2026** (web research this run; some pages are vendor claims, and three sites couldn't be fetched from the sandbox, so this is from search results):

| Tool | What it does | Compared with Paya Sim |
|---|---|---|
| **mjswan / muwanx** | Turns a MuJoCo model and policy into a static web app (pip or npm). | **Equal** on "brain in a browser"; **behind** on humanoids (it has steering commands). **Ahead:** no building, no programming for newcomers, no checking. |
| **Browser-Based Robotics** (robosimu.github.io) | A six-level MuJoCo WASM course on a Franka arm, with Gemini vision. | Shows that "learn robotics in a browser with an LLM" is now a weekend project. **Ahead** on guided curriculum; **behind** on building, sharing and phones. |
| **MuJoCo-GS-Web** (World Labs) | MuJoCo inside Gaussian-splat scenes, on any device, including phones. | **Ahead** on realism. It's a showcase, not a tool: no build, program or share. Relevant to A10 Part 3 (capture). |
| **Google AI tutorial** (Feb 2026) | MuJoCo WASM + Three.js + Gemini controlling an arm. | Same stack as Paya Sim, published as a how-to. The engine and renderer are no longer the moat. |
| **Open Roberta Lab** | No install, no account, block programming, a 2D sim, neural networks since 2022. | The closest match on *accessibility*, and it has been doing it for years. **Paya Sim is ahead** on 3D physics, building and links; **behind** on curriculum and teacher reach. |
| **VEXcode VR** | Block and Python coding in a 3D sim, with a leaderboard. | Needs a login and a key; it doesn't say how scores are checked (run 15). |
| **OLO** (launched May 2026) | ROS 2 in the browser; Gazebo runs in their cloud. | The opposite bet: an account, a server and real ROS. It targets engineers, not newcomers. |

**What this means:**
- **Paya Sim's novelty is not the browser sim.** That is now common, and LLM-in-the-loop demos are everywhere.
- **What nobody found offers:** a link that carries a robot, a brain and a claim, which a stranger's phone checks bit-for-bit with no server. Add to that building from ingredients and remixing.
- So **every hour spent on the check is an hour on the moat.** Hours on features others have (more scenes, an LLM chat) are not.
- A10 (cooking by chat) will meet several Gemini-in-MuJoCo demos. It should lead with the check ("an agent cooked this, and your phone verified it"), not with the chat.

**What's between `main` and the exit test:**
- Code: every box on the exit-test path is done (A3, A4, A5, and A6 boxes 1 and 3–6), and QA runs it end to end in Chromium with Hugging Face mocked.
- Left: the three owner steps above. A7 and A8 are **not** in the exit test as written.
- Lanes: the core lane's next milestone (A7) is blocked by #75, and it can't finish A6 without the owner. The experience lane is done through A9 apart from A8's owner and A7 boxes. Both lanes have spent four days on fixes, which is good for quality, but the plan has no milestone left that isn't waiting on someone.

**Throughput (since the last C run):**
- Critic issues fixed: **7 of 28** (25%), up from 3 of 24. This run counts #95, #89, #79 and #78 as fixed since then.
- There are 12 "Fix #…" commits since 2026-11-21. The plan's new habit of fixing critic issues is working.
- Still open: 20 critic issues, 10 of them `sev:medium`.

**Architecture for the next year** (code read this run):
- `main.ts` growth has nearly stopped (1010 → 1519 → 1711 → **1741** lines across C runs). Fixes now land in small pure modules (`remixActions.ts`, `starters.ts`, `offeringsModel.ts`), and that pattern is right.
- **The share format will last:** `SHARE_VERSION` 2, a v1 migration, `SPEC_VERSION` on every robot, and decode limits in `src/share/link.ts:130-141`.
- **The weak spot:** what a link *means* depends on code it doesn't version (`src/robot/parts.ts`, `src/envs/*.ts`). `src/share/version.ts:17-24` versions only MuJoCo and the runner. That is #41. It becomes urgent the first time anyone retunes a part after real links are out.
- **Riskiest assumption:** still iPhone Safari bit-exactness. The cheapest test is the owner opening the `checkOnDevice` fixture link on their iPhone and tapping Check (2 minutes).

## Log (newest first, last 21 runs)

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
