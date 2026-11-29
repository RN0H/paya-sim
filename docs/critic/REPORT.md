# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-29, 06 PT · `main` at `3bb2b72` · focus **A: experience as a newcomer** (tenth A run).

- **`main` since the last A run (`0c00097`):** #131 (fix #54), #135 (fix #129) and #138 (A7 part 4: the G1 humanoid body and a headless trial, not visible in the UI).
- **New angle this run: "Build your own", cold.** Earlier A runs covered the tour, Offerings, programming, the stranger's link and the challenges. This one follows the second start-screen choice: make a robot that's yours, drive it, share it, then come back to it.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Unchanged. A7 part 4 adds a humanoid body, but only headless; checkable results are still the moat. |
| Quality | 6 | → | Build → drive → share → open works, in 7 taps. But nothing you make survives a reload or a peek at an Offering (#139), and a template tap wipes your edits (#140). |
| Usefulness | 7 | → | A self-built robot reaches the Playground circle in 4.6 s with the camera following. The win still isn't carried in the link. |
| Accessibility | 7 | → | The builder's accessibility tree is clean (labelled radios and groups, a named sheet). Keys stay with form controls (`keysBelongTo`). Landscape uses a side panel with no sideways scroll. |
| Security | 6 | → | Not attacked this run. Load and 20 s of driving made 0 third-party requests. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-29 (A, 06 PT) | 3bb2b72 | 2.12 s‡ | 3.97 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-28 (C, 22 PT) | 937cf74 | 2.12 s‡ | 3.95 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–28 (lite mode) |
| 2026-11-28 (B, 14 PT) | 2797813 | 1.98 s‡ | 4.15 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–30 (lite mode) |
| 2026-11-28 (A, 06 PT) | 0c00097 | 1.95 s‡ | 3.82 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 25–34 (lite mode) |
| 2026-11-27 (C, 22 PT) | 257c8c0 | 2.26 s‡ | 4.10 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-27 (B, 14 PT) | 257c8c0 | 1.37 s‡ | 3.05 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.96 (HUD 1.00) | 36 (lite mode) |
| 2026-11-27 (A, 06 PT) | 257c8c0 | 1.51 s‡ | 3.77 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 24 (lite mode) |
| 2026-11-26 (C, 22 PT) | 9776e67 | 2.03 s‡ | 3.64 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-26 (B, 14 PT) | df62dee | 1.97 s‡ | 4.32 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 22–24 (lite mode) |
| 2026-11-26 (A, 06 PT) | 1c223dd | 1.98 s‡ | 3.93 s‡ | 2 | 0.29* / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–26 (lite mode) |

‡Median of 3 runs from an empty browser. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: interactive in 2.05, 2.12 and 2.14 s; moving in 3.92, 4.10 and 3.97 s.
- RTF is sim time over wall time across 20 s of scripted driving: 1.000. The HUD read 1.00, fps 26.
- **Build-your-own journey:** 7 taps from open to a copied link (Build your own → 2 parts → Close → hold ▲ → Share → Copy link). By hand, it reached the circle in 4.6 s of sim time.
- Transfer is the encoded bytes on the wire from `vite preview`. The WASM is still sent uncompressed (#27).
- Requests: all went to `localhost:4173`.
- The test suites were not run this run (QA covers them).

## Top 3 changes now (ranked by impact on the mission)

1. **Decide where recipes live: off the owner's Wi-Fi, on HTTPS** (carried over; needs the owner's decision).
   - Every link still names the owner's laptop. The exit test can pass while no stranger can open a recipe. A 15-minute static-host test answers this, and whether an iPhone verifies bit-for-bit. Serving brotli also fixes #27.
2. **Never lose what someone made** (#139, new; plus #140).
   - Autosave a draft recipe, and offer "Continue *Rosie*" on the start screen.
   - Opening an Offering should push a history entry, not replace one.
   - It's cheap (the share payload already exists) and it protects the moment people care most.
3. **Make results checkable forever, before the first real claim is shared** (#41, carried over).
   - Record a world-and-parts generation in every claim.
   - Keep old checkers on the static host.
   - Add a "same score on today's version" verdict (evidence in the 11-28 C run).

Still standing:
- Owner steps: the A5 brain upload, and the A6 box 2 decision (#60).
- Lead with what the robot did, and carry hand-driven wins in the link (#61, #123).
- #133: run the settle check in the app.
- One `printable()` for every outside string (#85, #70).
- #84: program memory budget.

## Deep dive: "Build your own", cold, on a throttled phone

**Why this matters.** "Build your own" is the second big choice on the first screen. It's where someone stops trying a robot and starts owning one. Ownership is what makes people share, and come back.

**What works (keep it).**
- **One tap gets you somewhere real.** The builder opens over a live Playground with a goal ("Drive into the green circle"), not an empty editor.
- **Ingredients read as plain things.** "Small wheels 7 cm across" and "Fast motors: quick, but weak when pushing" are plain words, and "Ingredients (parts)" follows the kitchen rule. A screen reader hears labelled radio groups. Arrow keys stay with the form (`src/app/drive.ts:39-56`), so the parts don't change while you drive.
- **Driving is good.** I changed to large wheels and fast motors, closed the builder and held ▲. The camera follows the robot, and the circle comes into view. It reached the goal in 4.6 s of sim time, with 0 instabilities.
- **Sharing is short and honest.** It takes 7 taps from open to a copied link. The dialog says "Nothing is uploaded: the whole recipe is in the link." Opening that link fresh shows Rosie, with her parts, in the Playground.

**Where it breaks (with what better looks like).**

1. **Nothing you make is kept (#139, `sev:medium`).** The robot, the program and the world live only in memory.
   - **Reload:** after a reload you're back to "Hello rover" and a default Hauler, and the typed program is gone.
   - **Offerings:** peeking at an Offering is worse. `onOpen` *replaces* the history entry before navigating (`src/main.ts:1819-1825`), so Back lands in the gallery with Hauler, and one more Back leaves the site.
   - **Why it bites on phones:** they discard background tabs routinely, and sharing sends you to another app. So the robot can vanish during the very act of sharing it.
   - **Better:** save a draft to storage on every change, and make "Continue *Rosie*" the first choice on the start screen. When a newcomer returns to their own unfinished robot, the product starts to feel like theirs.
2. **Templates erase without asking (#140, `sev:low`).**
   - The template cards are the most tappable thing in the panel, and they read like descriptions. One tap replaces the name, colour and all the parts, with no undo.
   - **Better:** a template swaps parts only and keeps the name and colour, with an "Undo" toast.
3. **"Your own" is 24 combinations, then a file picker.**
   - The fixed catalogue is 3 chassis × 2 wheels × 2 motors × 2 sensor choices, plus a colour.
   - **Add an ingredient** opens the system file picker (`src/ui/myIngredients.ts:72-74`) for `.stl/.xml/.mjz/.json`. Almost no newcomer has one on their phone, so the path to a part that's truly yours is a dead end on the phone in hand.
   - **Better:** offer one no-file starter in the card editor ("Make a shape: box, cylinder, ball" with sizes). That reuses the card editor's material and attach-point steps that A9 already built, and turns the dead end into the most "mine" moment in the app.
4. **You can't see the change you made.**
   - With the sheet open at 390×844, the robot is about 35 px wide in the strip above it, so swapping 7 cm wheels for 11 cm wheels is invisible.
   - A2 promises "change one thing → see the difference".
   - **Better:** while the builder is open, frame the camera on the robot (close and centred), and give a one-line "what changed" note ("Large wheels: about 50% faster, rides higher").
5. **The win still evaporates.**
   - Reaching the circle ends with a one-line banner. Rosie's link opens as "Remixed from 'Rosie': you're editing your own copy…" before the receiver has seen anything, and it says nothing about the 4.6 s run.
   - This is the same gap as #61 and #123, now on the build-your-own path.
   - **Better:** a win offers "Share Rosie's 4.6 s run", and the link leads with "Rosie reached the circle in 4.6 s. Can you beat it?". That is the "taste test" the kitchen language promises, and it still appears nowhere in the UI.

**Checked and fine:**
- Landscape (844×390): the builder becomes a side panel with no sideways scroll, and Close is 64×44.
- The phone layout has no sideways scroll, and Close is 69×44.
- 200% text reflow was not re-tested. Forcing the root font size to 200% didn't scale the px-based UI, so I'd need a real zoom setting. The 11-24 run's 200% check was clean.

## Log (newest first, last 21 runs)

- 2026-11-29 06 PT (A, `3bb2b72`): tenth newcomer run, on "Build your own" cold. Build → drive → share → open fresh works: 7 taps, and a self-built robot reached the circle in 4.6 s. But nothing you make survives a reload, a phone tab discard, or a peek at an Offering (that one overwrites the history entry). Filed #139 (`sev:medium`). A template tap wipes the name, colour and parts with no undo: filed #140 (`sev:low`). Add an ingredient is a file picker only, a dead end on a phone. Metrics steady (2.12 s interactive, 3.97 s moving, RTF 1.00). Scores flat.
- 2026-11-28 22 PT (C, `937cf74`): ninth product/architecture run, on whether a shared result stays checkable. Cosmetic edits to parts and worlds keep the A5 claim bit-exact. A 4% wheel-grip tweak makes the brain faster and the receiver is told it "ran differently" (evidence on #41, open since 11-19). MuJoCo 3.16.0 reproduces the claim bit-for-bit. 4.0.1 gives the identical score and all 8 lap times to the ms, but a different trace hash (largest difference 8.5e-14 m), so the planned upgrade would make every shared claim permanently uncheckable. Proposed: keep every checker on the static host (about 11 MB each), add a score-level verdict for newer engines, and reword ground rule 6. No issues filed. Metrics steady (2.12 s interactive, 3.95 s moving, RTF 1.00). Scores flat.
- 2026-11-28 14 PT (B, `2797813`): ninth security run, attacking #131 (the ground check for fitted parts). The whitelist and drop test hold (no contact knobs, stiff springs refused). But a child joint whose `range` leaves out 0 passes both checks (they look at position 0), then snaps through the floor on the first step and launches the rover at up to 6 m/s, with no alert. Honest knee and gripper ranges do this too. Filed #133 (`sev:medium`). 0 third-party requests, `npm audit` 0. Metrics steady (1.98 s interactive, 4.15 s moving, RTF 0.98). Scores flat.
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
