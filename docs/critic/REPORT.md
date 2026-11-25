# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-25, 06 PT · `main` at `a84af33` · focus **A: experience as a newcomer** (sixth A run).

- **`main` hasn't changed since the last run.** Nothing has merged since 2026-11-24 14:38 PT. #99 (the fix for #95) is open.
- **Date correction:** the last run was 2026-11-24 at 22 PT, not 2026-11-25. Its table row and log line are fixed below.
- **New since the last A run** (`a75119b`): #88 (time your own brain), #82 (the phone hint), #91 (the maze program) and #94 (a shared brain leads).

Earlier A runs covered first-run, the card editor, the exit-test link, Offerings and the own-brain journey. This run took the one core journey none of them covered: **a newcomer programs the robot themselves, on a phone**, using the Code, Blocks and Python views.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | No change in the product. Checking on your own device is still the moat (see the last C run). |
| Quality | 6 | → | The program journey works end to end: the "Follow a line" example laps in 28.2 s with no console errors. #82 holds (the Reaching arm shows its hint on a phone). Nothing merged in 15 h, and 10 critic mediums are open. |
| Usefulness | 7 | → | Programs are the newcomer's real tool, and they work. A finished lap still offers no next step (no share or "beat this" moment). |
| Accessibility | 6 | → | New #100: Blocks on a phone is drawn smaller on touch screens than on desktop (22×11 px number fields), and Run is hard to reach. That's balanced by #82's fix and a code editor that's phone-safe (autocorrect, autocapitalize and spellcheck are off). #45 and #26 are still open. |
| Security | 5 | → | Not tested this run. #95 (high) is still open, and its fix #99 is in review. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |
| 2026-11-24 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |
| 2026-11-20 (B, 14 PT) | 9a06060 | 2.6 s§ | 5.1 s§ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.99–1.01 | 14–21 (lite mode) |
| 2026-11-20 (A, 06 PT) | ca1aa45 | 1.7 s‡ | 3.9 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.95–1.01 | 25–34 (lite mode) |

‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 2.06, 1.51 and 1.73 s to interactive, and 3.81, 3.48 and 3.90 s to moving.
- RTF is sim time over wall time across 20 s of scripted driving.

§Median of 3 on a slower container, not a regression. ¶RTF from wall time across 20 hook calls; reads a little lower than the HUD.

Third-party requests on load: none (only `localhost:4173`). This includes the Python runtime, which is served from the site itself.

**The newcomer programming journey** (new this run, 4× throttle):
- From a cold open to a program-driven lap: 5 taps and 47 s. The taps are "Take on a challenge" → Code → Blocks → pick "Follow a line" → Run. The lap itself takes 28.2 s.
- Python's first run: about 3.3 s from Run to the wheels turning, on localhost. The UI warns that it downloads "about 12 MB".

## Top 3 changes now (ranked by impact on the mission)

1. **Make Blocks a phone-first tool (#100).** Blocks is the only way to program without typing code on a phone keyboard, so it matters most to the people the mission names.
   - Touch screens get the *smaller* scale (`src/ui/blocksEditor.ts:44`, 0.7 vs 0.8).
   - Run starts at y = 994 in an 844 px screen, and a swipe over the blocks pans the blocks instead of the sheet.
   - *Better:* scale 1.0 or more on touch; the toolbox as a top row or "+ Add block", not a 100 px column; Run and Stop pinned in the sheet's footer; a dark Blockly theme from `tokens.css`.
   - It's a single module (`src/ui/blocksEditor.ts` + CSS), so it's a good unblocked task for the experience lane.
2. **Give the challenge (#95, #41) a name now, while #99 is open.**
   - #99 fixes #95 by deriving seeds from the world's standard starts. That's the right direction.
   - It's also the moment to put a test id and a version in the claim (`challenge: "line-lap@1"`), before the iPhone exit test spreads links of the old shape. See the last C run for the full argument.
3. **Turn "Lap complete!" into a next step, for programs as well as brains.**
   - Today a lap ends at the banner. The status line still says "Your program is driving", and the program keeps lapping.
   - *Better:* a small card with the time, then "Share this lap" and "Try to beat it". This is the taste-test moment from the kitchen table, and it needs no format change for a plain share link.
   - It's the cheapest way to make people share. The lane rule proposed last run ("When your lane has no unblocked milestone, fix its open mediums") would also get it built.

Still standing:
- iPhone Safari bit-exactness is still unmeasured. **This is the riskiest assumption** in the plan.
- The cheapest test: open the `checkOnDevice` fixture link on the owner's iPhone and tap Check.

## Deep dive: a newcomer programs the robot, on a phone

**What works (keep it):**
- The challenge path is quick. "Take on a challenge" drops you on the Line track with a Sensor bot and a clear goal line ("Follow the line for one full lap. 1:30 left · the clock starts when you move").
- The code editor is phone-safe: autocorrect, autocapitalize and spellcheck are off (`src/ui/codePanel.ts:167-172`), so the phone keyboard won't turn `loop` into `Loop`.
- The help line names exactly three things (`robot.setWheels`, `robot.read("distance")`, `robot.time`). That's the right amount of API for a beginner.
- Loading an example over your edits asks first, so you don't lose work.
- Touch drag from the Blocks toolbox works (checked with CDP touch events). Tapping a number opens its editor.
- Python is served from the site itself (no third-party hosts) and says how big the download is before it starts. That's honest on a phone data plan.
- Dark mode, the screen-reader tree (Blockly exposes each block as a labelled figure) and the hint on Reaching arm (#82) are fine.

**What gets in the way:**
- **Blocks at phone size (#100).** See Top 3, item 1. Screenshots in this run: the example clipped on the right, the 22×11 px editor, and a white workspace in dark mode.
- **You can't watch while you program.** With the sheet open, the 3D view is 330 px tall. The hint card and the drive pad cover the track until you press Run, and the hint then moves down.
  - *Better:* hide the drive pad while a program is loaded or running, since it does nothing then. Show the hint only before the first Run.
- **Jargon left in the copy.**
  - "every tick (50 times a second)" and "Top-level code runs once; loop() runs 50 times a second" are accurate, but "tick" and "top-level" are programmer words.
  - *Better:* "over and over (50 times a second)" and "Code at the top runs once at the start".
  - "Examples" works well. "Ingredients (parts)" and "Share recipe" read fine. The kitchen words help in the welcome dialog and don't get in the way in the code panel, where they are rightly absent.
- **The Examples menu snaps back to "Choose an example…"** after loading one. A newcomer can't see which example they're running. *Better:* keep the selected name until the code is edited.
- **No way forward after success** (Top 3, item 3).

## Log (newest first, last 21 runs)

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
