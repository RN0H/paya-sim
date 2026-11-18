# Critic report

The principal critic's living report: product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). Rewritten each run.

**This run:** 2026-11-18, 06:xx PT · `main` at `a07d2e1` · focus **A: experience as a newcomer** (first critic run; everything here is a baseline)

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 6 | – (baseline) | Parts → MJCF compiler, a whole sim in a link and a deterministic policy runner (A4) are rare together in a browser. But "verified on this device", the real differentiator, isn't wired up yet (A6). |
| Quality | 7 | – | Every journey I tried (tour, share, open the link fresh, challenge + program) finished with zero console errors at 4× CPU throttle. QA reports 453 unit and 144 e2e tests green. |
| Usefulness | 5 | – | After the 1-minute tour there's little to do: 4 environments, a success that leads nowhere (no "share your time"), and a challenge you "win" by picking a pre-written example. |
| Accessibility | 7 | – | axe is clean, targets are 44 px, the keyboard tour works, dark mode and landscape look good, and the goal is announced live ("Off the track!"). Minus: px type ignores the user's font-size setting (#26), the robot leaves the view (#25), and the 3D view has no text description. |
| Security | 6 | – | Not attacked this run (focus A). Baseline only: no third-party requests seen on load, programs run in a worker, pickle formats are refused (A4). Focus B will test this properly. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-18 | a07d2e1 | 1.7 s | 7.3 s | 2 | 0.22 / 10.93 / 0.01 MB (uncompressed, #27) | 0.99 | 24–31 (lite mode) |

Other counts: tour to a copied share link takes **7 taps**. "Take on a challenge" to finishing a lap takes **~6 taps** (Code → example → Run → Close) plus 28 s of sim time. Pyodide (12 MB) is correctly not loaded until Python is used.

## Top 3 changes now (ranked by impact on the mission)

1. **Make every success a share moment (the taste test).** Right now "Lap complete! Time: 28.2 s" is a small green pill, and then nothing (`src/ui/goalBanner.ts:108`). This is the payasam moment: offer "Share your lap (28.2 s): can a friend beat it?". That makes a recipe link carrying the claimed time, and the receiver gets "Beat 28.2 s" in their goal banner. It reuses A3's claimed-result slot and turns the product's loop (make → share → remix) into a reason to share. It's cheap, and it's the best growth mechanic available before A6.
2. **Keep the robot on stage** (#25). Use a follow camera plus a "Find my robot" button. The first 10 seconds decide everything, and right now the robot is a 15 px blob in the tour and off-screen after 6 s of driving.
3. **Make Blocks the default for newcomers, and make the challenge teach.** The code panel opens on JavaScript (`// Top-level code runs once; loop() …`), with the line cut off at the panel edge and Run below the fold on a phone. A newcomer "finishes" the line track by picking the finished example, so nothing is learned. Better: open in Blocks, and have the challenge path start from a half-done Blocks program ("the robot drives straight; add one block so it turns when it sees the line"). The success then belongs to them.

## Deep dive: a newcomer on a cheap phone

What works, and should be protected:
- The **welcome is excellent**: one question, four plain choices, a visible skip, and it fits at 390×844 with no jargon (screenshot `01-first`). Two taps to a moving robot is best-in-class.
- **The tour's "see the difference" step teaches real physics in plain words** ("Smaller wheels roll less far with every turn").
- **A shared link opens fast and honestly**: "Nothing is uploaded: the whole recipe is in the link", 437 characters for a tour robot, remix lineage in plain words with hashes behind Details.
- The dark mode and landscape layouts are polished (`20-blocks-dark`, `22-landscape-build`).

Friction, each with what better looks like:
- **Two goals at once in the tour.** During "Watch it go", the Playground banner says "Drive into the green circle. 0:57 left" while the tour says "watch". The robot drives past the circle and the timer ticks for nothing. QA noted the timer in #13. *Better:* hide the goal banner during the tour, or make the tour's drive aim for the circle so the first success is a real goal reached.
- **Scout, the first choice, can only get worse in "Change one thing".** Both switches start on (big wheels, fast motors), so any change gives "Not as far as before". Most people tap the first option. *Better:* offer Scout's switches as "Small wheels / Slow motors" so flipping one is an upgrade, or let the step pick the switch that improves the run.
- **The recipient banner takes about 170 px of a 844 px screen** and says "you're editing your own copy" before they've touched anything. Its primary action is "Run its program", even for a tour robot whose program is the default. *Better:* one line ("Shared by a friend: Scout · Remix") with Run only when the recipe has a non-default program. Use the native share sheet (`navigator.share`, not used anywhere in `src/`) on phones, next to Copy link. On an iPhone that's the expected path.
- **Kitchen language works where it's paired with plain words** ("Ingredients (parts)", "Share recipe", and "A recipe is a link to this robot…" explains itself). Risk: "Share recipe" is an icon-only button on a phone (`⇪` at 390 px), so the kitchen word is never seen there. "Taste test" doesn't appear in the UI yet; save it for idea #1, where it will make sense.
- **Header at 390 px:** the robot select truncates to "My robot: Sc" and there are 9 controls before the canvas. *Better:* move scene, environment and Open file into one "Change scene" sheet. Newcomers need Build, Code, Share and the pad.
- **Screen readers:** the goal changes are announced live, and the time HUD is correctly `aria-live="off"`. But the canvas has no role or label, so a blind user never learns where the robot is. *Better:* a "Describe the scene" button (or a text summary in the canvas label) that says "Rover is 1.2 m from the green circle, facing it". That's novel and cheap, because the physics state is already there.

Not reproduced, for the record: a suspected freeze after running a program turned out to be a bug in my own script. With the program running and the panel closed, sim time advances at 1.0× and the lap completes.

## Log (newest first, last 21 runs)

- 2026-11-18 (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
