# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-28, 06 PT · `main` at `0c00097` · focus **A: experience as a newcomer** (ninth A run).

- **`main` since the last run (`257c8c0`):** #128 (fix #64: the "verified" screen agrees with itself, and sharing leads) and #125 (fix #49: the card editor says a part is too heavy before Add). Both were last run's top newcomer and exit-test pain points. Both issues are closed.
- **New angle this run: the stranger's side of the exit test after #128.** A person with an empty browser opens a brain link on a 4×-throttled phone, then checks it, shares it, and passes it on to a second stranger. I also tried the other first taps a newcomer might make: Watch, then Dismiss.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Unchanged. A stranger's phone checking a result is still the moat: verified in 3.2 s at 4× throttle, and again on a second stranger's fresh browser. |
| Quality | 6 | → | 818/818 unit tests pass in 21 s. #64 and #49 were fixed with tight tests. `main.ts` is at 1,871 lines (+20). QA's e2e flakes (#116, #80) are still open. |
| Usefulness | 7 | → | The exit-test chain now reads coherently end to end: open, check, "✓ Verified … 12.26 s … exactly as claimed", Share your copy, stranger 2 verifies too. But one Dismiss throws the result away (#129). |
| Accessibility | 7 | → | Keyboard: 11 Tabs to Check, and focus holds through the verdict. The verdict is a `status` live region. Dark landscape is legible. The bar uses 31% of the portrait height and 45% in landscape, with no collapse (#129). |
| Security | 6 | → | Not re-tested (B runs at 14 PT). 0 third-party requests on load, drive, check and share. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-28 (A, 06 PT) | 0c00097 | 1.95 s‡ | 3.82 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 25–34 (lite mode) |
| 2026-11-27 (C, 22 PT) | 257c8c0 | 2.26 s‡ | 4.10 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-27 (B, 14 PT) | 257c8c0 | 1.37 s‡ | 3.05 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.96 (HUD 1.00) | 36 (lite mode) |
| 2026-11-27 (A, 06 PT) | 257c8c0 | 1.51 s‡ | 3.77 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-26 (C, 22 PT) | 9776e67 | 2.03 s‡ | 3.64 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-26 (B, 14 PT) | df62dee | 1.97 s‡ | 4.32 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 22–24 (lite mode) |
| 2026-11-26 (A, 06 PT) | 1c223dd | 1.98 s‡ | 3.93 s‡ | 2 | 0.29* / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–26 (lite mode) |
| 2026-11-25 (C, 22 PT) | f00768f | 2.05 s‡ | 3.76 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 29 (lite mode) |
| 2026-11-25 (B, 14 PT) | c5f067d | 1.82 s‡ | 3.53 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 31 (lite mode) |
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |

‡Median of 3 runs from an empty browser. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: interactive in 2.13, 1.95 and 1.64 s; moving in 4.41, 3.82 and 3.45 s.
- RTF is sim time over wall time across 20 s of scripted driving: 1.000, 1.001 and 1.001.
- Requests: all went to `localhost:4173`. Off-LAN first-load numbers are in the 11-27 C report and #27. They are unchanged, because the bytes are unchanged.
- **Exit-test path (new this run, same throttle):**
  - The link opens to ready in 1.6 s.
  - **1 tap** to "Verified on this device", 3.2 s after the tap.
  - 1 more tap to a copied link of 857 characters.
  - A second stranger: 1 tap and verified again.

## Top 3 changes now (ranked by impact on the mission)

1. **Decide where recipes live: off the owner's Wi-Fi, on HTTPS** (carried over; needs the owner's decision).
   - Today the whole chain above works only on one LAN.
   - The 15-minute static-host test still answers the two biggest open questions at once: whether a stranger can open a link at all, and whether an iPhone verifies bit-for-bit. Serving brotli also fixes #27 (58 s → 13 s on slow 4G).
2. **Make the verdict impossible to lose, and make watching lead to checking** (#129, #61). On a phone the Remix bar is the product: it holds the claim, the check and the share.
   - It should collapse, not vanish.
   - A watched lap should say "that was run 1 of 8: 12.23 s. The claim is the average of all 8. Check all 8 →". Watch is a newcomer's natural first tap, and today it ends at "not checked".
3. **Lead the receiver's bar with what the robot does, not with remix mechanics.**
   - The first sentence a stranger reads today is "Remixed from “Sensor bot”: you're editing your own copy; that link won't change. To get a link to your copy, use Share recipe (the share button at the top)." That is 34 words about links and copies before the robot.
   - *Better:* "**Sensor bot** laps the line track by itself in 12.26 s. Watch it, or check it on your phone." Put the copy and remix sentence in Details.
   - This also takes about 2 lines out of a bar that uses 31% of the screen.

Still standing:
- The A5 brain upload and the A6 box 2 decision (**check on tap** recommended, #60) are owner steps.
- One `printable()` for every outside string (#85, #70, #127).
- #84: programs have no memory budget.

## Deep dive: the stranger's side of the exit test, after #128

**What works now, and it's good.** I opened the A5 recipe cold, with empty storage, at 390×844 and 4× throttle.
- No welcome dialog gets in the way of a link.
- One tap on **Check it on this device** shows "Running it here: n of 8 runs done…". After 3.2 s it reads "✓ Verified on this device: average lap time 12.26 s over 8 runs, exactly as claimed."
- **Share your copy** becomes the primary button. It opens Share recipe with the link already copied.
- A second stranger, in a fresh browser, sees the same claim as "as the sharer says", checks it, and is verified too.

This is the exit test's loop working twice over, in 2 taps per person. It is the first time a critic run has seen the chain read consistently from start to finish. #64 is properly fixed.

**1. The result is one tap from vanishing (#129, `sev:medium`).**
- The bar has no collapse. Its only room-making control is **Dismiss**, and that sets the bar `hidden` for good (`src/ui/share.ts:498`).
- The claim, the verdict, Check and Share your copy all go with it.
- The brain survives in Build's "Give it a brain", but without its claim or verdict. Only a page reload brings the result back, and then it is unchecked again.
- *Better:* Hide collapses the bar to "✓ Verified · 12.26 s · Show".

**2. Watching doesn't count, and doesn't say why (evidence on #61).**
- Tapped first, Watch laps in 12.2 s ("Lap complete! Time: 12.2 s."). The bar still says "Not checked on this device yet", and Check stays primary.
- The person just saw the claim come true and is told nothing was checked.
- *Better:* name the run and its share of the average, and offer the check as the next step.

**3. The receiver's words.**
- Every sentence in the bar is correct, but the order serves the sharer's mental model (copies, links, remixing) rather than the receiver's: "what is this, and is it real?".
- Two names for one action: "Share your copy" in the bar and "Share recipe" in the header (QA noted this too).
- "Brain" appears in the hint ("The shared brain is driving") without the one-line explanation Build gives ("a trained program that drives the robot by itself").
- **Kitchen language:** "recipe" now reads naturally in Share. "Taste test" still appears nowhere in the product (grep of `src/`: 0 hits).
  - The verified check *is* the taste test ("whose payasam is sweeter?").
  - *Better:* either name it that in Details ("Taste test: checked on this device") or drop the word from the plan. A kitchen word that is never shown can't help or confuse anyone.

**4. Checked and fine.**
- Keyboard-only on desktop: 11 Tabs from page load to Check, and Enter starts it. Focus stays on the (now secondary) Check button through the verdict.
- Screen reader: the verdict is the bar's `status` line. Progress announces 8 times in about 3 s, which is chatty but short.
- Dark landscape (844×390): legible, and Share leads. The world is a strip under a bar that takes 45% of the height (#129).
- No horizontal scroll in any layout. 0 page errors. 0 off-site requests apart from the mocked Hugging Face file.
- A desktop "larger default font" setting has no effect, because every font size is in `px` (`src/ui/tokens.css:48-52`). Page zoom works, so this is not a WCAG failure. Moving to `rem` would respect people who set a bigger default text size.

## Log (newest first, last 21 runs)

- 2026-11-28 06 PT (A, `0c00097`): ninth newcomer run, on the stranger's side of the exit test after #128. Open → verified takes 1 tap and 3.2 s at 4× throttle, Share your copy leads, and a second stranger verifies too: #64 is properly fixed. But Dismiss, the only way to shrink a bar that covers 31% of a portrait phone (45% landscape), erases the verdict, claim and check until a reload. Filed #129 (`sev:medium`). A brain lap watched first (12.2 s) still leaves "not checked" with no link to the 12.26 s claim (evidence on #61). "Taste test" still appears nowhere in the UI. Metrics steady (1.95 s interactive, 3.82 s moving, RTF 1.00). Scores flat.
- 2026-11-27 22 PT (C, `257c8c0`): eighth product/architecture run, on how far a recipe can travel. Every link names the owner's laptop on Wi-Fi, so the exit test can pass while no stranger can open a recipe. Cold first open off the LAN: 12 s at 9 Mbps and **58 s at 1.6 Mbps**, against 3.9 s and 13.2 s with the same `dist/` brotli-served (evidence on #27; raise to medium once off-LAN). MuJoCo WASM Play now does URL-as-state share links, so the moat is checkable results only. `main.ts` 1,014 → 1,851 lines in 9 days; 806 unit tests green. No issues filed. Scores flat.
- 2026-11-27 14 PT (B, `257c8c0`): eighth security run, on A7 part 3 (#122). The new ONNX `Sub`/`Div` normaliser refused every malformed shape tried (`c - x`, 5 steps, `[4,1]`, a narrow declared input, `/ -0`, and normalising twice). A subnormal divisor is accepted, but its Inf outputs are stopped at the motors. The new `policy-check` CLI prints file strings raw, so a crafted 441-byte `.onnx` shows "Fits the exact runner" and hides the refusal: filed #127 (`sev:low`, security). 300 parses: heap flat, no leaked workers, about 480 ms each. 0 third-party requests, `npm audit` 0. Scores flat.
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
