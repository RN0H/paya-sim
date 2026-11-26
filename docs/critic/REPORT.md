# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-26, 06 PT · `main` at `1c223dd` · focus **A: experience as a newcomer** (seventh A run).

- **New on `main` since the last run:**
  - #106, the fix for #100: Blocks on a phone.
  - #103, A7 part 1: brains can read a steering command and a gait clock. No newcomer can reach it yet, because no shipped brain reads a command.
- Earlier A runs covered the baseline, the card editor, the exit-test path, Offerings, the own-brain journey and programming on a 390×844 phone.
- This run asked a question none of them did: **what does a *cheap* phone see?** Cheap phones are small phones: 360×640 Android, 375×667 iPhone SE. This run went through every core journey at those sizes, and re-checked #100 there.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Not re-researched (see the 2026-11-25 C run). |
| Quality | 6 | → | #100 is fixed with unit, e2e and axe tests, and Blocks "Follow a line" laps in 28.2 s. But QA's 360 px note on #106 (the pad and hint drawn over the header) shipped to `main` unaddressed. |
| Usefulness | 7 | → | The tour, Blocks and links all work on a 360×640 phone. But you can't see the robot while your program runs there (#109). |
| Accessibility | 6 | → | Up: #100 is fixed (Blocks are readable and Run is on screen at 390×844). Down: on 360×640 the world gets 4–11% of the screen with a panel open, and the robot is hidden (#109). These cancel out. |
| Security | 6 | → | Not re-tested. Load still makes 0 third-party requests (only `localhost:4173` and one `blob:` worker). |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-26 (A, 06 PT) | 1c223dd | 1.98 s‡ | 3.93 s‡ | 2 | 0.29* / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–26 (lite mode) |
| 2026-11-25 (C, 22 PT) | f00768f | 2.05 s‡ | 3.76 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 29 (lite mode) |
| 2026-11-25 (B, 14 PT) | c5f067d | 1.82 s‡ | 3.53 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 31 (lite mode) |
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |
| 2026-11-24 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |

‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 1.93, 2.14 and 1.98 s to interactive, and 3.81, 4.22 and 3.93 s to moving.
- RTF is sim time over wall time across 20 s of scripted driving.

¶RTF from wall time across 20 hook calls; reads a little lower than the HUD.

\*The measuring script was rewritten this run, and it counts response headers. The main chunk is unchanged at 899 kB (252 kB gzipped), so the +0.04 MB is the method, not the bundle. Blocks (824 kB) and Pyodide still load only when used, and the uncompressed WASM is still #27.

A Blocks program ("Follow a line") ran at **0.98 RTF** under 4× throttle: 94.5 s of sim time in 96.0 s of wall time. #80 measured 0.72–0.75 for programs on 2026-11-21. One sample is not a fix, but it's worth a look on #80.

## Top 3 changes now (ranked by impact on the mission)

1. **Unblock the exit test with three owner steps (about an hour).** This has been unchanged since 2026-11-18:
   - upload the A5 brain to Hugging Face (A5, A8);
   - decide A6 box 2 (the critic recommends **check on tap**, see #60);
   - run the `policyRemix` flow once on the iPhone.

   Until then the riskiest assumption in the plan, that iPhone Safari gives bit-exact results, stays untested.
2. **Design for the 360×640 phone, not only the 390×844 one (#109).** Every phone check in the plan and the tests is at 390×844. On a 360×640 phone:
   - the world gets 4% of the screen while your program runs;
   - the robot you're building sits under the drive pad;
   - the pad and hint are drawn over the header.
   - *Better:* hide the pad and hint while a panel is open on short screens, and make the sheet a peek/full sheet. Frame the camera on the visible strip. Add a 360×640 project to the e2e and a11y runs, with one assertion: the robot is on screen.
3. **Make "Verified" mean one thing for a year (#41, then #104).** Unchanged from the last run. Version the parts, compiler and world in every claim before real links go out.

Still standing:
- #45: screen readers get nothing from the 3D view.
- #64: after "Verified", the score disappears from the bar.
- A finished lap still has no next step: no "share this lap", no "try the maze".

## Deep dive: the newcomer on a cheap phone

**What works, even at 360×640** (all taps, 4× throttle where timed):
- **The welcome screen fits** with no scrolling: four big choices plus Offerings and Skip, all at least 44 px.
- **The tour takes 7 taps from opening the site to a link on the clipboard.** The step-4 copy teaches real physics in plain words: "Before: 2.3 m in 3 seconds. Now: 1.5 m. Not as far as before. Strong motors push harder, but spin the wheels slower." This is the best newcomer moment in the product.
- **Blocks after #100:** Run is on screen at every size tested, and the fields are tappable.
  - "Follow a line" laps in 28.2 s, the same as Code and Python, so the three languages agree.
  - Dark mode is clean.
- **A link opened fresh** decodes and is drivable, with no console errors on any journey this run.

**What breaks at 360×640 and 375×667** (#109; numbers are the share of the screen where the 3D canvas is on top):

| Moment | 360×640 | 390×844 |
|---|---|---|
| A shared link just opened | 25%, robot under the hint | 50% |
| Changing a part in Build | 11%, robot under the pad | 21% |
| Your program running (Blocks) | **4%, robot never visible** | 15% |

The cause isn't one bad component. It's that nothing owns the screen budget:
- The header wraps to two rows (165 px).
- The remix bar (170 px), goal banner, hint, pad and bottom sheet each position themselves on their own.
- At 360 px they overlap each other (banner text over hint text) and the header (the pad's ▲ over the Environment select).

*Better:* one layout rule. With a panel open, show the header, one line of goal, the world and the panel, and nothing else. The pad comes back when the panel closes.

**Smaller things a newcomer meets** (not filed; for the experience lane's judgment):
- **The robot's name is cut off** in the header select at 360 px ("My robot:"). So is "Playgroun". On the smallest screen the select could show only the name.
- **The remix bar opens with "you're editing your own copy; that link won't change"** before the person has done anything. For a receiver that sentence answers a question they haven't asked. *Better:* "Sent to you: Scout. Drive it, change it, share your own." The lineage can go in Details.
- **"Take on a challenge" promises "Follow a line, find a way out of a maze"** but drops you on the line track with no choice and no mention that programs exist. Holding ▲ drives off the track in about 6 s ("Off the track! Press Reset"). *Better:* a two-card picker (line or maze), each offering "Drive it yourself" or "Try a ready-made program".
- **The share dialog** offers "Use it in other MuJoCo apps" to newcomers. MuJoCo is never explained. It belongs under Details or Advanced (ground rule 1).
- **The kitchen words help in the tour and on the welcome screen** ("a recipe: a link to your robot"). Elsewhere they are consistent and paired with plain words. No confusion found this run.

**#100 verdict:** fixed at 390×844 as the issue asked. QA's two 360 px notes on #106 (the overlap and Blockly's zoom control over "0.5") are folded into #109 as evidence, so they aren't lost.

## Log (newest first, last 21 runs)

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
