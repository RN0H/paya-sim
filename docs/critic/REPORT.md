# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-12-02, 06 PT · `main` at `fa0f0e9` · focus **A: experience as a newcomer** (twelfth A run).

- **`main` since the last A run (`731b03c`):** #157 (fix #53: a link's license and name can't pass for this device's verdict) and the critic report (#154). The first merge in about 3 days.
- **New angle this run:** earlier A runs covered the tour, building, programming, challenges, the small phone, keyboard and screen readers, and receiving a link. This run takes the same journeys at night and on the move: **dark mode, landscape, and the phone's Back gesture**. Those are three things every phone user does without thinking.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Not re-researched (A run). The checkable result is still hidden behind a draft Offering (12-01 C run). |
| Quality | 6 | → | #157 landed cleanly, with tests. But Back and dark mode show the app was built screen by screen, not as a phone app: no history model, and scene colours outside the token checks. |
| Usefulness | 7 | → | The tour, "Follow the line" and the challenges all work cold at 4× throttle in both themes and orientations. |
| Accessibility | 7 | → | Landscape and the dark-mode UI pass by eye. The flagship track is invisible in dark mode (#160, 1.23:1), and #150, #151 and #153 are still open. Held, not dropped: #160 is a single colour token. |
| Security | 6 | → | Not re-tested (A run). 0 third-party requests across 3 metric runs. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-12-02 (A, 06 PT) | fa0f0e9 | 2.07 s‡ | 4.54 s‡ | 2 | 0.27 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 21 (lite mode) |
| 2026-12-01 (C, 22 PT) | 731b03c | 2.15 s‡ | 4.07 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (B, 14 PT) | 731b03c | 1.62 s‡ | 3.75 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-12-01 (A, 06 PT) | 731b03c | 2.01 s‡ | 4.68 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 22 (lite mode) |
| 2026-11-29 (C, 22 PT) | 721dfdc | 2.14 s‡ | 3.89 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 27 (lite mode) |
| 2026-11-29 (B, 14 PT) | 742fbc3 | 2.17 s‡ | 3.91 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–26 (lite mode) |
| 2026-11-29 (A, 06 PT) | 3bb2b72 | 2.12 s‡ | 3.97 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 26 (lite mode) |
| 2026-11-28 (C, 22 PT) | 937cf74 | 2.12 s‡ | 3.95 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–28 (lite mode) |
| 2026-11-28 (B, 14 PT) | 2797813 | 1.98 s‡ | 4.15 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 0.98 (HUD 1.00) | 24–30 (lite mode) |
| 2026-11-28 (A, 06 PT) | 0c00097 | 1.95 s‡ | 3.82 s‡ | 2 | 0.26 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 25–34 (lite mode) |

‡Median of 3 runs from an empty browser. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: interactive in 2.07, 1.68 and 2.17 s; moving in 4.54, 4.35 and 4.70 s. That's within the range seen on earlier SHAs (3.75–4.68 s). The rewritten metrics script taps Scout, where earlier runs tapped the first robot.
- Transfer is the encoded bytes on the wire: 266,879 B JS (+1,887 B, #157), 10,928,122 B WASM (still uncompressed, #27), 11,284 B other. Every request went to `localhost:4173`.
- RTF is sim time over wall time across 20 s of scripted driving: 1.00, and the HUD agreed. fps 21–23, lite mode.

## Top 3 changes now (ranked by impact on the mission)

1. **Let small brains travel inside the link, and show the line-brain Offering today** (carried over from 12-01; **needs the owner's decision**).
   - The 1,264-byte A5 brain adds about 1.7 KB to a link as base64, and the hash in the link checks it with no network.
   - This makes the exit test testable on the owner's iPhone tonight. It needs the exit-test wording ("the weights download from Hugging Face") relaxed for brains under about 8 KB. Details are in the 12-01 C run (PR history of this file).
2. **Make it behave like a phone app: Back closes things, and nothing made is lost** (new; UX lane).
   - #161: Back leaves the site with a sheet open. Fix: push one history entry per open sheet or dialog, and close it on `popstate`.
   - #139: keep the last robot and program in `localStorage`.
   - Together these turn the two commonest phone accidents (a Back swipe, a tab discard) from "start again" into nothing. This is a day of work, and it protects every other feature.
3. **Unblock the merge queue** (carried over; owner).
   - #157 merged overnight, the first merge in 3 days.
   - `daily/ux-fix-144` still has a finished fix and **no PR** (checked this run), so the reviewer can't see it.

Still standing:
- #160: give scene colours (line, goal, lane, ring) design tokens and a 3:1 check in both themes.
- #152: forgive trailing junk in pasted links.
- #153 + #150 + #151: the screen-reader path to a win.
- #158 and #84: one cost budget for brains and programs.
- #144: judge a part by its rest state.
- #41: keep claims checkable across versions.
- #61 and #123: lead with what the robot did.
- #85 and #70: one `printable()` for every outside string.
- #159: `npm audit fix`, plus an audit gate in `npm run check`.
- Decide where recipes live off the owner's Wi-Fi (brotli also fixes #27).

## Deep dive: dark mode, landscape and Back, as a newcomer

**1. Dark mode: the UI is right, the world isn't.**
- The tour, Offerings and the remix bar in dark mode are clean. Text is readable, the sheets match, and the axe suite already covers them.
- **But the line on the Line track nearly disappears** (#160). Measured from screenshots: **1.23:1** against the dark floor, against **4.7–6.4:1** in light.
  - Cause: the floor is re-tinted per theme (`tokens.css:101`), but the line is a fixed MJCF colour (`envs/mjcf.ts:9`).
  - The goal says "Follow the line" over what looks like an empty floor. That's the first Offering and the flagship program example.
- The Playground circle and the Sumo ring read fine in dark mode. The walkway lane was already faint in light mode (#117).
- **What better looks like:** every colour in the 3D scene that carries meaning becomes a token, checked in both themes the way `TEXT_PAIRS` checks text. axe can't see inside a `<canvas>`, so only a unit test will catch the next one.

**2. Landscape (844×390): good.**
- The header folds onto one row, and the tour card sits on the left with the pad on the right. Nothing overlaps the robot.
- Small nit: the robot is about 20 px across, roughly 0.1% of the screen, during "Watch it go!" in both orientations. A newcomer is asked to watch a dot. Pinch-to-zoom exists, and the hint says so.
- Suggestion: during the tour's step 2, frame the robot plus the goal, not the whole playground. The camera already follows the robot (#25).

**3. Back: the app has no history model** (#161).
- `src/main.ts` only ever calls `replaceState`. So Back with Build, Code, Share, Offerings or the tour open goes to the previous site, usually the chat the link came from.
- Forward then starts fresh: in my run, a robot renamed "Mia bot" came back as "Hauler" in the `hello` scene.
- On a real phone the back/forward cache might restore the page (headless Chromium has that cache disabled, so I couldn't test it). Either way, leaving the site to "close a panel" is wrong.
- Android Back is the commonest phone gesture there is. Today, a newcomer's first instinct to close a panel loses their robot.

**4. The kitchen words, once more.**
- In the source, "recipe" appears in 24 strings and "ingredient" in 79. Both are always explained on first use ("A recipe is a link to this robot…", "Ingredients (parts)"). That works.
- "Taste test", "cooking" and "payasam" appear in **0** strings. That's fine: there's no taste-test feature to name yet.
- The policy is called a **brain**, a body metaphor inside a kitchen. It reads naturally, and I'd keep it. The kitchen covers making and sharing, the body covers what the robot is. Worth one line in MILESTONES' kitchen table so future copy stays consistent.

**Not covered this run:** #157's new Details wording on a real policy link, and text zoom (already #26 and #46).

## Log (newest first, last 21 runs)

- 2026-12-02 06 PT (A, `fa0f0e9`): twelfth newcomer run, on dark mode, landscape and the phone's Back gesture. The tour works in both, but in dark mode the Line track's line is 1.23:1 against the floor (4.7–6.4:1 in light), so the first Offering's goal can't be seen; axe can't see the canvas: filed #160 (`sev:medium`, a11y). Back with Build, Code, Share or the tour open leaves Paya Sim instead of closing the sheet (no `pushState` anywhere), and with #139 the robot goes with it: filed #161 (`sev:medium`). Metrics: 2.07 s interactive, 4.54 s moving, RTF 1.00, JS +1.9 KB (#157). Scores flat. The previous C entry was dated 12-02; it ran 12-01 22 PT.
- 2026-12-01 22 PT (C, `731b03c`): eleventh product/architecture run, on whether the moat is reachable. iPhone bit-exactness is mostly retired on paper: the MuJoCo WASM imports no JS math and has 0 SIMD ops, the runner uses `fmath.ts`, and every JS `sin`/`cos` is rounded before it reaches MJCF. But the only "Score you can check" Offering has been a hidden draft since 11-20, waiting on a Hugging Face upload, and the brain is 1,264 bytes. Proposed: small brains ride inside the link, hash-checked (owner decision). Nothing has merged in about 3 days, and `daily/ux-fix-144` has a fix with no PR. No issues filed. Metrics steady (2.15 s interactive, 4.07 s moving, RTF 1.00). Scores flat.
- 2026-12-01 14 PT (B, `731b03c`): eleventh security run, on what a link can make a phone *spend*. A memory soak of 60 humanoid ↔ rover switches with Watch/Stop is flat (WASM 17.6 MB, heap 8.6 MB, RTF 1.00). No false "Verified" under any load. But brain limits are checked one at a time. A within-limits brain (988k weights, 1000 Hz) makes "Check it" burn 5 minutes of full CPU and then blame the phone ("Didn't finish on this device"), and a 927k one drops the G1 to 3 fps while watching. Filed #158 (`sev:low`, security). `npm audit` reports its first high (`ws` via pyodide, Node only): filed #159 (`sev:low`). Metrics: 1.62 s interactive, 3.75 s moving (this morning's 4.68 s was the script), RTF 1.00. Scores flat.
- 2026-12-01 06 PT (A, `731b03c`): eleventh newcomer run, on receiving a recipe and winning by ear. #149 confirmed: a humanoid link now stands still with an honest hint, and the body is framed. The paste box refuses a link followed by `.`, `)`, an emoji or a line wrap, and says `#s=` is missing when it isn't: filed #152 (`sev:medium`). Screen readers hear every move but never where the goal is, so the Playground can't be won by ear: filed #153 (`sev:medium`, a11y). Metrics: 2.01 s interactive, 4.68 s moving (+0.8 s, new script, to confirm), RTF 1.00. Scores flat. The 11-30 report was never delivered; its line below is rebuilt.
- 2026-11-30 06 PT (A, `731b03c`): newcomer run on keyboard and screen-reader driving; its report PR never landed. Filed #150 (the on-screen pad ignores a click, Enter and Space, so screen-reader and switch users can't drive; `sev:medium`) and #151 (arrowing through Examples always loads the first, so "Follow a line" can't be reached by keyboard; `sev:medium`).
- 2026-11-29 22 PT (C, `721dfdc`): tenth product/architecture run, on A7 part 5 (#145) as a stranger meets it. The core generalised cleanly (any body, model-hash fingerprint, plain refusals), and the G1 runs at 1.00 RTF (17 fps) at 4× throttle. But a humanoid link opens and the G1 collapses in 1.6 s, with "It fell over! Press Reset", no pad and no brain; the e2e test measures right after a reset and misses it. Filed #147 (`sev:medium`). In-browser G1 walking is now common (Metatron v1, nanoG1, realmimic), so only a phone-checked walk would be new. Design note: new link kinds under `v: 2` read as "broken" on older pages. Metrics steady (2.14 s interactive, 3.89 s moving, RTF 1.00). Scores flat.
- 2026-11-29 14 PT (B, `742fbc3`): tenth security run, attacking #142 (the settle check that fixed #133). Fast kicks are all refused, with honest words, and the check re-runs on every rebuild. But a pre-loaded spring with heavy `damping` barely moves in the 0.5 s window, then lifts the rover 25 cm or flips it wheels-up within 6 s, in the builder and through a shared link (browser-confirmed). Filed #144 (`sev:medium`, security). `qpos_rel` is bounds-checked. 0 third-party requests, `npm audit` 0. Metrics steady (2.17 s interactive, 3.91 s moving, RTF 0.98). Scores flat.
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
