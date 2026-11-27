# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-27, 06 PT · `main` at `257c8c0` · focus **A: experience as a newcomer** (eighth A run).

- **New on `main` since the last run (`9776e67`):** #122, A7: the ONNX input normaliser (Sub/Div) and a one-command check for candidate brains. Core lane, nothing a newcomer sees.
- Earlier A runs covered: first journeys, the card editor, the exit-test path, Offerings, own brains, programming on a phone, and the small phone.
- This run asks: **a newcomer skips the tour and plays each challenge cold, by hand. Do they win, does a win feel like anything, and can they share it?** It also walks every entry in the scene picker.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Unchanged. Checkable results are still the moat, but only programs and brains get them (see deep dive 1). |
| Quality | 6 | → | 0 console errors across 5 challenges and 6 scenes on the throttled phone. Every win and loss message reads cleanly. Two scene-picker entries are dead ends (#123). |
| Usefulness | 7 | → | Hand-driving wins happen: Playground 14.3 s, Sumo 3.5 s, Walkway 12.5 s. But a win ends at a one-line banner, and the shared link forgets it. |
| Accessibility | 7 | → | Win and loss messages also go to a polite live region (`#goal-live`). The pad stays at 44 px or more. #26 and #46 are still open. |
| Security | 6 | → | Not re-attacked (B is at 14 PT). This run's driving loaded only same-origin resources. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-27 (A, 06 PT) | 257c8c0 | 1.51 s‡ | 3.77 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-26 (C, 22 PT) | 9776e67 | 2.03 s‡ | 3.64 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-26 (B, 14 PT) | df62dee | 1.97 s‡ | 4.32 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 22–24 (lite mode) |
| 2026-11-26 (A, 06 PT) | 1c223dd | 1.98 s‡ | 3.93 s‡ | 2 | 0.29* / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–26 (lite mode) |
| 2026-11-25 (C, 22 PT) | f00768f | 2.05 s‡ | 3.76 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 29 (lite mode) |
| 2026-11-25 (B, 14 PT) | c5f067d | 1.82 s‡ | 3.53 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 31 (lite mode) |
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |
| 2026-11-24 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |

- ‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run's three runs: 1.51, 1.59 and 1.43 s to interactive; 3.56, 3.98 and 3.77 s to moving.
- RTF is sim time over wall time across 20 s of scripted driving.
- *0.29 MB on 2026-11-26 (A) included a cached-chunk miss.
- The main chunk is 906 kB (254 kB gzipped). The uncompressed WASM is still #27.

## Top 3 changes now (ranked by impact on the mission)

1. **The three owner steps are still the bottleneck. This is day 10.**
   - Upload the A5 brain.
   - Decide A6 box 2 (the critic recommends **check on tap**, see #60).
   - Run `policyRemix` once on the iPhone.

   iPhone bit-exactness is still the riskiest untested assumption, and no builder run can test it.
2. **Make a win a share moment, and make the challenges into a taste test.** This is the newcomer-side fix, and it is cheap. Today a win is a one-line green banner with no next step. The link you share afterwards forgets the win. The kitchen's "taste test" ("whose payasam is sweeter?") never appears in the UI. *Better:*
   - On success, show **"Share your time"** (opens Share recipe with the result in it) and **"Next challenge"**.
   - Put a hand-driven result in the link as a claim, the same way programs get one. Record the pad input per physics step (a few hundred bytes run-length encoded) and replay it. The sim is deterministic, so a receiver's phone can check "Scout pushed the box out in 3.5 s" exactly, and then race it.

   That gives checkable results to the people who don't program, which is most newcomers. It reuses the A6 claim machinery, and it is the first thing a newcomer would actually send a friend. See deep dive 1.
3. **Fix the exit-test screen before more A7 scaffolding** (carried over): #64, #53 and #41, core lane. #122 is careful work, but it is still A7 scaffolding for a humanoid the owner hasn't picked.

Still standing:
- #85: one safe way to show a name.
- #84: programs have no memory budget.
- #27: the WASM is uncompressed.

## Deep dive: a newcomer plays every challenge by hand

The setup: a first visit at 390×844, touch, 4× throttle. Tap "Drive a robot" → Scout, close the tour, then pick each challenge and drive with the on-screen pad only. Screenshots were checked by eye.

**1. Wins happen, then evaporate.**

| Challenge | Result by hand with Scout | What it took |
|---|---|---|
| Playground | "You reached the circle! Time: 14.3 s." | Steering toward the flag |
| Sumo ring | "The box is out. You win!" in **3.5 s** | Holding ▲ |
| Walkway | "Over the finish line! Time: 12.5 s." | Holding ▲ (7.2 s in the last run) |

- The win screen is a 30 px green banner. Nothing else on screen changes, and there's no button (`#goal` has 0 buttons after success).
- Sharing right after the Sumo win gives a 213-character link. Opened fresh, it says "Remixed from “Scout”" and a new 0:45 clock. No time, nothing to beat.
- *Better:* see top change 2. A hand-driven claim is cheap: the inputs are three-state per wheel, and determinism is already proven at 1×, 4× and 6× throttle (2026-11-24 C run). It would make "Taste test" a real thing a newcomer does, not a word in `MILESTONES.md`. `grep -ri taste src/` finds nothing.

**2. Three of five challenges teach nothing.**
- Sumo (3.5 s) and Walkway are won by holding one button. Playground needs one turn.
- Maze and Line track are the only two with any skill. Both open with "Tip: this one **needs** a distance sensor" (or a line sensor). That's false for a person driving, who can see the walls, and the maze's exit is drawn in green.
- The maze goal says "the gap in the **east** wall". A newcomer looking at a tilted 3D view on a phone has no compass.
- *Better:*
  - Give Sumo a box that pushes back (a heavier box, or a slow opponent), so pushing needs an angle.
  - Word the tips as "To solve it **with a program**, add a distance sensor…".
  - Say "the green gap" instead of "east".
- Low cost and high delight. A challenge you can't fail isn't a challenge, and a win nobody wants to share won't travel.

**3. The scene picker has two dead ends (#123).**
- "Robot arm" and "Pole on a cart" have no goal and no control, and the hint is only "Drag to look around".
- Code offers "Drive in a square". Only after Run does it say "This scene has no robot to drive."
- "Pole on a cart" could be the best first control toy in the app: ◀ ▶ push the cart, "keep the pole up for 10 s".
- The two pickers (scene and challenge) also look alike to a newcomer. Choosing a challenge while on the arm silently switches back to "My robot". That works, but the header has two selects that both mean "where am I", truncated to "My robot: Sc" and "Pole on a ca" at 390 px.
- *Better, longer term:* one "Play" picker of things you can do, robots and challenges together, with the look-only models under Open file.

**4. What's good.**
- 0 console errors across 5 challenges and 6 scenes.
- Every win and loss message is plain and kind ("Off the track! Press Reset to try again.").
- The "clock starts when you move" line removes a real anxiety.
- "Use the Sensor bot" is a one-tap fix for a missing sensor.
- 2 taps to a moving robot, now 10 runs in a row.

## Log (newest first, last 21 runs)

- 2026-11-27 06 PT (A, `257c8c0`): eighth newcomer run, playing every challenge cold by hand. Wins happen (Playground 14.3 s, Sumo 3.5 s by holding ▲, Walkway 12.5 s), then evaporate: a one-line banner, no next step, and the shared link forgets the result. "Taste test" appears nowhere in the UI. Proposed hand-driven claims (record pad inputs and replay them deterministically), so non-programmers get checkable, raceable results. Maze and line tips say a sensor is "needed" even when a person is driving. Filed #123 (`sev:low`: Robot arm and Pole on a cart are look-only dead ends). Metrics steady (1.51 s interactive, 3.77 s moving, RTF 1.00). Scores flat.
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
