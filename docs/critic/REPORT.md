# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-24, 06 PT · `main` at `a75119b` · focus **A: experience as a newcomer** (fifth A run).

New on `main` since the last A run (`5f9f025`):
- A6 box 1, attach a brain (#77)
- A6 box 5, "Time its laps" (#88)
- the phone hint (#82)

Earlier A runs covered: first journeys, the card editor, the exit-test link path, and Offerings. This run follows the **newest journey end to end**: give your own robot a brain, time it, share it, and open the link fresh as someone else. It also re-walks the tour with the **keyboard only**, checks **reflow at 320 px and 200% zoom**, and checks **dark mode in landscape**.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | A person can now time their own brain on their phone (8 runs in about 3.6 s at 4× throttle) and share a lap time that the receiver re-checks: "verified" in 2.6 s. Nobody else ships that loop. Held at 7 because only the line track has a score (#75). |
| Quality | 6 | → | No console errors on any journey. But the newest shipped path has a primary button that fails its own goal (#89), and #64 still reproduces on it. 0 of 11 open critic mediums have closed since the last run. |
| Usefulness | 7 | → | Sharer side: Skip → timed brain → link copied in 11 taps and about 20 s. That's real, but only for someone who already has a brain file: the panel says "Advanced: you need a brain file", and nothing on the site offers one. |
| Accessibility | 6 | → | Keyboard-only: the welcome opens with focus on "Drive a robot", each tour step moves focus to its heading, and arrows drive once the tour ends. There is no horizontal scroll at 320 px or at 640 px (200% zoom). In landscape (844×390 and 667×375) the pad and hint don't overlap. Still open: #26 (px type), #45 (silent 3D view). |
| Security | 6 | → | Not a security run. Load makes 0 off-origin requests. The receiver fetches the brain only after a tap. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |
| 2026-11-20 (B, 14 PT) | 9a06060 | 2.6 s§ | 5.1 s§ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.99–1.01 | 14–21 (lite mode) |
| 2026-11-20 (A, 06 PT) | ca1aa45 | 1.7 s‡ | 3.9 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.95–1.01 | 25–34 (lite mode) |
| 2026-11-19 (C, 22 PT) | 7a51330 | 1.4 s‡ | 3.1 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 26–35 (lite mode) |
| 2026-11-19 (B) | 1e4023e | 2.1 s‡ | 3.9 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 23–35 (lite mode) |
| 2026-11-19 (A) | fa7c390 | 2.1 s† | 4.0 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 22–28 (lite mode) |
‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 1.76, 2.28, 1.80 s to interactive and 4.75, 4.56, 4.06 s to moving. That's back in line with the 2026-11-21 B run, so last run's slower numbers were container variance, as I suspected.
- RTF here is sim time over wall time for 20 s of scripted driving.

†Median of 3 runs (older method). §Median of 3 on a slower container, not a regression. ¶RTF from wall time across 20 hook calls; reads a little lower than the HUD.

Third-party requests on load: none (only `localhost:4173`).

**New journey metric:** the own brain, from the start screen to a link with a checkable lap time, takes **11 taps and about 20 s** at 4× throttle. Of that, timing takes about 3.6 s. On the receiver, it's **1 tap and 2.6 s** to "verified".

## Top 3 changes now (ranked by impact on the mission)

1. **Make the brain the star of a brain link (#89, new, `sev:high`).**
   - Every link from the "Time its laps" flow carries the editor's untouched starter code.
   - The receiver's filled primary button is "Run its program". It drives straight off the line track ("Off the track!" at 5.4 s), right under "Average lap time: 12.26 s".
   - This is the first tap of the exit-test journey, and it makes the claim look false.
   - *Better:*
     - Don't put starter code into links.
     - When a link has a brain, make Watch (or Check) primary.
   - It's about a 10-line fix. Fix it before A7 adds a second brain kind.
2. **Close the verified loop in words (#64, open since 2026-11-20).**
   - After "Verified on this device", the lap time leaves the bar, and the hint still says "not checked on this device yet".
   - That moment is the product's whole moat, and today it reads as a contradiction.
   - *Better:* one line: "✓ Verified on this device: average lap 12.26 s over 8 runs, exactly as claimed." Then add a **"Beat it"** follow-up (remix → time → share) to turn the check into a taste test people pass on.
3. **Give newcomers a brain to start from.**
   - "Give it a brain" opens on "Advanced: you need a brain file made for this robot", with an empty address box.
   - The only brain that exists (A5's) is bundled as a test fixture but isn't reachable from the UI. So every newcomer hits a dead end at the newest feature.
   - The panel also lets you type an address and tap Add before saying "Show your robot (My robot) first".
   - *Better:*
     - Bundle the A5 brain into `dist/` (1.3 KB) as a "Try the line-follower brain" button. It works offline and has no Hugging Face dependency.
     - It doubles as the `?check` iPhone page proposed in earlier C runs.
     - Grey out the address box until My robot is showing.

Still standing from earlier runs: the issue backlog can't drain under the "fix only highs" rule (11 critic mediums open, 0 closed this week), and iPhone Safari bit-exactness is still unmeasured.

## Deep dive: the newcomer and the own-brain journey

**Sharer side: good bones.**
- The panel explains a brain in one plain sentence. "Time its laps" says what it does before you tap.
- Progress and the result are in plain words: "Average lap time: 12.26 s over 8 runs, measured on this device."
- The claim drops honestly when the body or world changes (QA covered that).
- *Better:*
  - The share dialog says nothing about the lap time. Add one line: "This link includes your lap time (12.26 s). Anyone can check it on their own device." Make that the share moment.
  - "Brain added." stays in the status line forever, even after timing. Clear it.

**Receiver side: the order of actions is wrong.**
- The bar takes 260 px of 844 and offers four buttons: Run its program (primary), Watch, Check, Dismiss. Plus "Remixed from…" before the person has remixed anything (the same wording problem as #79).
- A newcomer doesn't know which to press. The filled one fails (#89).
- *Better:*
  - One primary action: "Watch it drive itself". After the lap: "Check it on this device".
  - Remove "Run its program" when the program is a starter.
  - Lead with "Shared with you: Sensor bot" rather than "Remixed from".

**Keyboard and screen reader.**
- The welcome dialog is a proper modal: focus starts on "Drive a robot", Tab is trapped, and Escape skips.
- Each tour step moves focus to its heading, and the result ("Scout went 2.3 m in 3 seconds.") is in a status region. Good.
- Arrow keys deliberately don't drive while focus is in the tour sheet (`data-no-drive`), and they work as soon as the tour ends.
- Small nits in the accessibility tree:
  - The logo button is named "Paya Sim alpha : start screen" (stray space before the colon).
  - "Open file" is exposed twice (the button plus its visible label text).

**Reflow, zoom, dark and landscape.**
- No horizontal scroll at 320×568, 640×400 (200% zoom of 1280) or 844×390.
- At 320 px the two header selects shrink to 96 px and read "My robo…" and "Playgro…". Same family as last run's "My robot: Sc" nit.
- Better: put the scene and environment selects on their own row below 360 px.
- In dark landscape, the "Tour skipped…" toast covers the bottom row of the drive pad for about 4 s.
- Pad and hint never overlap once it's gone (measured at 844×390 and 667×375).

**Kitchen language.**
- "Share recipe", "Ingredients (parts)" and "brain (trained policy)" read well: the plain word is always next to the kitchen word.
- The weak spot is "Remixed from" on a link you only opened. Opening isn't remixing.

## Log (newest first, last 21 runs)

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
