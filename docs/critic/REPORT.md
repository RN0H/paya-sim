# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-21, 06 PT · `main` at `5f9f025` · focus **A: experience as a newcomer** (fourth A run).

No app code has changed on `main` since the last run (`6e7336e`); only the QA and critic reports were merged. Since the last *A* run (`ca1aa45`), three things are new: Offerings (A8, #67), remix keeps the brain (#72) and the follow camera (#73). So this run went deep on the journey of **a visitor who arrives with no link**: first screen → Offerings → each entry → run it → finish the goal → share → open the link fresh. It also covered keyboard-only, landscape and dark mode.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | No change on `main`. The moat is still "a result you can check on your own phone", and still 0 of 5 visible Offerings can be checked (owner upload pending). |
| Quality | 6 | ↓ | One of five curated entries fails its own goal every time (#78). The A8 acceptance test ("opens every entry with no console errors") passes anyway, because no test checks that a shipped recipe *works*. |
| Usefulness | 7 | → | Holds. The line program finishes a lap in 28.2 s with 3 taps from the gallery, and the share link reopens cleanly in a fresh browser. But the maze entry ends in "Time's up!" (#78). |
| Accessibility | 6 | → | Offerings is a solid modal: focus trap, Escape, ≥ 44 px cards, works in landscape and dark mode. But opening an entry by keyboard drops focus to `<body>` (#79). #45, #26 and #65 are still open. |
| Security | 6 | → | Not re-attacked (focus A). No third-party requests on load. #69, #70, #60 and #53 are open. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |
| 2026-11-20 (B, 14 PT) | 9a06060 | 2.6 s§ | 5.1 s§ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.99–1.01 | 14–21 (lite mode) |
| 2026-11-20 (A, 06 PT) | ca1aa45 | 1.7 s‡ | 3.9 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.95–1.01 | 25–34 (lite mode) |
| 2026-11-19 (C, 22 PT) | 7a51330 | 1.4 s‡ | 3.1 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 26–35 (lite mode) |
| 2026-11-19 (B) | 1e4023e | 2.1 s‡ | 3.9 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 23–35 (lite mode) |
| 2026-11-19 (A) | fa7c390 | 2.1 s† | 4.0 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 22–28 (lite mode) |
| 2026-11-18 (C) | 1a33497 | 1.9 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 32–38 (lite mode) |
| 2026-11-18 (B) | 9ce70aa | 1.5 s | 3.1 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 25–36 (lite mode) |
| 2026-11-18 (A) | a07d2e1 | 1.7 s | 7.3 s* | 2 | 0.22 / 10.93 / 0.01 MB | 0.99 | 24–31 (lite mode) |

\*The first A run measured visible body motion. Later runs measure sim time advancing after the second tap.
†Median of 3 runs.
‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout). This run's runs: 3.11, 1.91, 2.15 s and 5.18, 3.85, 4.20 s. The first run was a cold start.
§Median of 3 on a slower container (see the 2026-11-20 B run's note). Not a regression.

**New this run: RTF while a program drives.** Hand driving holds 1.00 at 4×, but the line and maze programs run at 0.75 and 0.72 (0.82 unthrottled). The cause is the lockstep worker round trip, not frame rate. See #80.

Third-party requests on load: none.

## Top 3 changes now (ranked by impact on the mission)

1. **Make every curated recipe provably work, then make finishing one a moment.** In the maze Offering, the primary button runs a generic obstacle avoider that rocks at (0, −0.9) until "Time's up!" (#78). The line Offering *does* finish, but success is one small banner line ("Lap complete! Time: 28.2 s."). There's no "share your time", and the program keeps driving.
   - *Better:* first, a unit test that runs each program entry headlessly in its environment and asserts `success`. That's cheap: the runner is deterministic and Node-ready.
   - Then, on success, offer one primary action: "Share your 28.2 s lap". The receiver sees "Their lap: 28.2 s. Can you beat it?"
   - That is the taste test (challenge) and the share moment for every newcomer, and it needs no backend. It's the same idea as the last run's "claims for programs" (top change 2 there), seen from the newcomer's side.
2. **Give Offerings a proper hand-off (#79).** Today, opening a card lands you in receiver mode: "Remixed from "Sensor bot": you're editing your own copy; that link won't change". The title you picked disappears and keyboard focus is dropped.
   - *Better:* a bar that names the entry, says what to do in one sentence, and focuses the primary button. "Remixed from" stays for links people send.
3. **Put the moat on the shelf (carried over, owner).** None of the 5 visible Offerings has anything to check. The line-follow brain entry waits on the owner's Hugging Face upload (A5/A8 owner step, about 10 minutes).
   - Until the upload is done, the gallery can't show the one thing nothing else has.

Carried over, still not done: the 2-minute iPhone run of "Check it on this device". It is the exit test's riskiest unknown, and the cheapest one to test.

## Deep dive: a newcomer with no link, on a cheap phone

All measurements are at 390×844 touch, 4× throttle, unless noted.

**First screen.** It is clean: 4 big choices, then "Offerings: robots people made to share" as a quiet link, then Skip. Good restraint. One nit: "people made" overstates it, since all 5 entries are first-party. "Robots ready to try" (the gallery's own line) is more honest.

**The gallery: good.**
- Real previews, one plain sentence per card, badges in plain words.
- Each whole card is a tap target, and Escape and Back work (`?offerings` comes back after browser Back).
- In landscape (844×390) two cards sit side by side. Dark mode is readable, though the previews are light renders on a dark sheet. *Better:* dark-mode previews, or a subtle frame so the cards don't glare.
- Keyboard: Tab goes Close → cards in order, and the focus trap holds.

**Card → scene: where it falls flat.**

| Entry | Taps from gallery | What a newcomer sees | Outcome |
|---|---|---|---|
| Follow the line with a short program | 2 (card, Run) | "Remixed from "Sensor bot"…" + goal banner | Lap complete in 28.2 s of sim time (≈ 38 s wall at RTF 0.75). The program keeps driving after success; "Run its program" never becomes Stop. |
| Find the way out of a maze | 2 | Same bar | **Fails every time:** "Time's up!" at 120 s (#78) |
| Sumo | 1 | "Remixed from "Hauler"…" + goal | Hand driving works |
| Scout in the playground | 1 | Same + "Drive into the green circle" | Works |
| A robot arm that reaches where you point | 1 | "Remixed from "Reaching arm"…" and nothing else on a phone | No instruction (#65). The environment select reads "Challenges…" for a scene that has none. |

- The pattern: the gallery promises an experience ("…a few lines of code you can read and change"), but the scene never refers back to that promise (#79).
- *Better:* the card's title and its one next step at the top. On success, a share that carries the result.

**Share from an Offering.**
- Run → Share recipe → link copied takes 3 taps from the gallery. The link is 757 characters.
- Opened fresh, it shows the same "Remixed from "Sensor bot"" bar as the original. Nothing tells the receiver who shared it or what they achieved.
- Today the link carries the robot, the world and the program, but never the *result*. That's the missing half of the kitchen's "taste test".

**Kitchen language.**
- "Recipe" works well in the share sheet: "the whole recipe is in the link" is clear.
- "Ingredients (parts)" pairs the plain word, as the rules require.
- "Offerings" is fine as a destination name because its subtitle explains it.
- The word that confuses is not a kitchen word but **"Remixed from"**, used for curated content (#79).

**Performance under a program.** Hand driving holds 1.00, but every program run sits at 0.72–0.75, and the HUD says "running slow" on the very first Offering (#80). The fix is in the loop's skip-drawing rule (`src/app/loop.ts:27`), not in physics.

**Riskiest assumption (unchanged).** "It verifies on Safari" and "an open humanoid walking brain fits our runner" (#75). Neither has moved since the last run.

## Log (newest first, last 21 runs)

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
