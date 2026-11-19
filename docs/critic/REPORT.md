# Critic report

The principal critic's living report: product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). Rewritten each run.

**This run:** 2026-11-19, 06 PT · `main` at `fa7c390` · focus **A: experience as a newcomer**. This is the second A run. It covers what's new since the first one (the A9 card editor, the challenge path to the A5 line track) and the paths the first run skipped: screen reader, 200% zoom, landscape and keyboard.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 6 | → | The card editor (STL → a measured, mass-correct part in 3 taps, entirely in the browser) is good, but no part made in it can be used yet. A5's policy still can't be seen in the app. |
| Quality | 7 | → | No console errors in any journey I ran. The card editor's defaults are sensible (6 × 2 × 6 cm, 70 g for a plastic disc, which is the right mass), and it's polished in light, dark and phone portrait. |
| Usefulness | 5 | → | Two journeys stop with nothing to do. A made ingredient can only be removed (A9 box 2 is still open). A finished challenge ("Lap complete! Time: 28.2 s") offers no share, no retry and no target to beat. |
| Accessibility | 7 | → | Keyboard is good: 1 Tab to "Build your own", 10 more to "Add an ingredient", and focus lands on the editor's heading. Dark mode and the 200% zoom welcome are good. Against that: the 3D view is silent to screen readers (#45), the editor in landscape hides its Add button (#46), and #26 is still open. Net flat. |
| Security | 5 | → | Not re-tested (focus A). #32 (high) and #33 are still open. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-19 (A) | fa7c390 | 2.1 s† | 4.0 s | 2 | 0.22 / 10.93 / 0.01 MB (uncompressed, #27) | 1.00 | 22–28 (lite mode) |
| 2026-11-18 (C) | 1a33497 | 1.9 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 32–38 (lite mode) |
| 2026-11-18 (B) | 9ce70aa | 1.5 s | 3.1 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 25–36 (lite mode) |
| 2026-11-18 (A) | a07d2e1 | 1.7 s | 7.3 s* | 2 | 0.22 / 10.93 / 0.01 MB | 0.99 | 24–31 (lite mode) |

\*The first A run measured visible body motion. Later runs measure sim time advancing after the second tap.
†Median of 3 runs (4.8, 2.2, 2.1 s); the first run was a cold container. Interactive and first-move times are up about 0.3–0.7 s on the last run, which is within this sandbox's noise. Watch it. Third-party requests on load: none.

Journey timings this run (same phone, throttled):

| Journey | Taps | Time | Dead end? |
|---|---|---|---|
| Open → "Build your own" → make an ingredient from an STL | 3 + file pick | 8 s | Yes: the part can't go on a robot |
| Open → "Take on a challenge" → Code → "Follow a line" example → Run → lap done | 5 | 41 s (28.2 s sim) | Yes: no share or retry offered after "Lap complete!" |

## Top 3 changes now (ranked by impact on the mission)

1. **Close the program sandbox before A6 (#32, #33).** This is still overdue. It's carried over because nothing changed: A6 makes links carry policies and a "verified" badge, which makes them worth forging. *Owner decision (still open):* extend "fix `sev:high` before a new milestone" to `critic` issues.
2. **Finish every journey with a next step, starting with the challenge.** Today "Take on a challenge" drops you on the line track with a timer and no hint that the way to win is Code → an example. The win itself is a small green chip. *Better:* (a) the challenge banner says one line: "Tip: robots can drive themselves. Tap Code and pick 'Follow a line'". (b) On success, show a sheet: "Lap in 28.2 s. Share your lap" (a recipe carrying the time) and "Try to beat it". (c) Once A6 lands, add "A trained robot did it in 12.3 s. Watch it", which is the A5 policy, and is the moment that makes a person want to try learning. That is the "taste test" in the kitchen language, earned rather than explained. It's the smallest step toward last run's "verified claim as a challenge", and it needs no new format.
3. **Let the robot decide how a new part attaches; don't ask in the abstract.** The card editor asks newcomers to place attachment points and pick a joint for a lone part, before they've seen it on a robot. Those are the hardest choices in the form, and the defaults are wrong for the most common upload: a file called `my_wheel.stl` gets "Fixed: it doesn't move", attached by its tread ("bottom"). The progress note already flags that a bottom hinge spins like a turntable. *Better, for the attach step that's next in A9:* "Put it on my robot as… a wheel / a sensor mount / decoration". The slot picks the attachment point and the axis (a wheel spins about its flattest axis through the centroid). Keep the current point picker behind "Advanced". Guess from the file name too ("wheel" → hinge). That way the card editor needs only name, size and material, and a newcomer gets from STL to driving their own wheel in about 4 taps.

## Deep dive: a newcomer, round two

What works, and should be protected:
- **The card editor is well made for a first version.** Units are guessed right (mm → "About 6 × 2 × 6 cm"), the mass follows the material in plain words ("Weighs about 70 g"), and every choice is written in words people use ("Spins, like a wheel or a door (hinge)", "CC0 (anyone, for anything)"). Its phone layout has a sticky Add bar, dark mode is clean, and focus moves to the dialog heading. A keyboard-only person reaches "Add an ingredient" in 11 Tabs from a cold start.
- **The 200% zoom welcome reflows cleanly** at 640×400: four choices in two columns, no horizontal scroll, Skip visible.
- **The challenge works end to end**: the shipped "Follow a line" example finishes the lap in 28.2 s of sim time on a throttled phone.

Friction, each with what better looks like:
- **The screen-reader user never meets the robot (#45).** Under `main`, the tree is four arrow buttons. Driving 4 s changes no live region. *Better:* a short live description of the scene, and a spoken result after each drive. No browser robot sim does this, and it's cheap here because the state is numbers already.
- **Landscape and short windows hide the card editor's Add button about 800 px down (#46).** The preview covers 62% of the screen and swallows swipes. *Better:* a sticky action bar whenever the card scrolls, and the preview beside the form in landscape.
- **Made-ingredient dead end.** After "Added 'My wheel' to My ingredients", the toast covers the "Add an ingredient" button for a moment. The only action on the new item is Remove. Until attach lands, say so honestly under the list ("Soon: put your parts on a robot"), so people don't hunt for it.
- **Plain words slip in one place:** the list shows `License: CC-BY-4.0` (an SPDX id), while the editor said "CC BY 4.0 (credit me)". Show the same friendly label in both.
- **The challenge's success is easy to miss.** "Lap complete! Time: 28.2 s." is a small chip at the top while the code panel covers half the screen, and the status still says "Running on Sensor bot". See change 2.
- **Kitchen language:** "Make an ingredient (part)" and "Add to My ingredients" read naturally because the plain word is next to them. "Recipe" is still invisible on a phone (the share button is icon-only `⇪`). "Taste test" is still unused, and should arrive with change 2, not before.

Checked and fine: no console errors in any journey; no third-party requests; the welcome's four choices are reachable with 0–3 Tabs.

## Log (newest first, last 21 runs)

- 2026-11-19 06 PT (A, `fa7c390`): second newcomer run. Card editor: polished, but made parts are a dead end and the defaults are wrong for wheels. The challenge has no hint and no success moment. Screen readers get nothing from the 3D view (#45). The editor in landscape hides Add (#46). Scores flat.
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
