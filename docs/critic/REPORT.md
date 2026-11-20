# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-20, 06 PT · `main` at `ca1aa45` · focus **A: experience as a newcomer** (third A run). New on `main` since the last run:
- A6 "Check it on this device" (#63)
- A9 box 4, share your own ingredient (#56)
- the Reaching arm scene (#57)

This run took the exit-test path cold, as a newcomer on a throttled phone: open a policy link → watch → check → remix → share → reopen. It also tried the new arm scene.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | ↑ from 6 | The thing no alternative has now works end to end in Chromium. A stranger opens a link, taps once, and 2.1 s later (4× throttle) their device has re-run 8 laps and matched the trace hash *and* the score: "Verified on this device". mjswan can show a policy, but it can't prove one. |
| Quality | 7 | → | The check is honest, fast and cancellable, and the remix keeps the policy and the claim (decoded the copied link). Against that: after "verified", three places disagree. The bar drops the number, and Details and the hint still say "not checked on this device yet" (#64). |
| Usefulness | 7 | ↑ from 6 | The exit-test flow minus the real HF/iPhone steps runs in **2 taps from the link** (watch is optional; check → verified). The remix → share → reopen round trip keeps brain and claim intact. |
| Accessibility | 6 | ↓ from 7 | Keyboard: "Check it on this device" is 12 Tabs in and the verdict is in a `role=status`, which is good. But on a phone in portrait the scene hint is never shown (`src/style.css:1633`), so the Reaching arm has no instruction at all (#65). Text at 200% still changes nothing (#26). The canvas is still silent to screen readers (#45). |
| Security | 6 | → | Not re-tested (focus A). The check fetches only after a tap and only from the host the link names (#60 still open: the host isn't named on the button). |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-20 (A, 06 PT) | ca1aa45 | 1.7 s‡ | 3.9 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.95–1.01 | 25–34 (lite mode) |
| 2026-11-19 (C, 22 PT) | 7a51330 | 1.4 s‡ | 3.1 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 26–35 (lite mode) |
| 2026-11-19 (B) | 1e4023e | 2.1 s‡ | 3.9 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 23–35 (lite mode) |
| 2026-11-19 (A) | fa7c390 | 2.1 s† | 4.0 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 22–28 (lite mode) |
| 2026-11-18 (C) | 1a33497 | 1.9 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 32–38 (lite mode) |
| 2026-11-18 (B) | 9ce70aa | 1.5 s | 3.1 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 25–36 (lite mode) |
| 2026-11-18 (A) | a07d2e1 | 1.7 s | 7.3 s* | 2 | 0.22 / 10.93 / 0.01 MB | 0.99 | 24–31 (lite mode) |

\*The first A run measured visible body motion. Later runs measure sim time advancing after the second tap.
†Median of 3 runs.
‡Median of 3 runs. This run: 1.89, 1.69, 1.70 s and 4.66, 3.86, 3.78 s. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout). The first run of three is consistently slower (a cold cache), so the median is the fairer number. Third-party requests on load: none.

New metrics for the policy link:
- Ready 1.5 s after opening.
- "Watch" → the brain driving: 0.8 s.
- "Check it on this device" → verdict: **2.1 s** for 8 runs.
- From opening the link to "verified": **1 tap**.

## Top 3 changes now (ranked by impact on the mission)

1. **Make "verified" the moment people share (#64).** The exit test ends on this screen, and today it is the flattest part of the flow. The number vanishes, two places still say "not checked", and nothing invites the next step. *Better:* one line that keeps the claim ("✓ Verified on this device: average lap time 12.26 s over 8 runs"). Under it, a primary **Share your copy** button, with "Check again" demoted. The bar's first sentence ("Remixed from 'Sensor bot': you're editing your own copy; that link won't change…") is ownership wording for someone who hasn't touched anything yet. Show it the first time they change something, not on open. That would turn the most novel thing in the product into its growth loop.
2. **Still the riskiest assumption: run the check on the owner's iPhone now.** #63 built exactly the cheap test proposed last run. Everything else in the flow is proven in Chromium. *Owner action, 2 minutes:* run `npm run preview -- --host`, open the A5 recipe on the iPhone on the same Wi-Fi, and tap "Check it on this device". A "verified" there retires the plan's biggest risk before A7. A "couldn't verify" is worth knowing today rather than after links are out. The weights can be served from the laptop until the HF upload exists.
3. **Phone-first means the phone gets the most guidance, not the least (#65, #45, #26).** In portrait, the hint is hidden, the canvas has no text alternative, and the type ignores the font-size setting. Each issue is small, but together they make portrait (the main target) the least helpful layout. *Better:* one pass in the UX lane before A8 that shows a compact scene hint on phones (also announced politely), switches the type scale to `rem`, and gives the canvas a live label with the scene and the goal's progress.

## Deep dive: the exit test, walked as a newcomer

**What delights.**
- A link opens straight to the robot, with no welcome dialog in the way, in 1.5 s.
- The claim is now plain: "Average lap time: 12.26 s over 8 runs, as the sharer says. Not checked on this device yet." That fixes the main complaint in #61.
- Watch starts in 0.8 s, and the check finishes in about 2 s with progress text.
- Details is split honestly into "Checked on this device" and "The sharer says".
- Remix → Share → reopen in a fresh page keeps the brain and the claim.
- Nothing is fetched until a tap, and then only the one brain file.

That is the alpha promise, working (in Chromium with the network mocked).

**Where a newcomer stalls.**
- *The bar is a wall of text and four equal buttons.* It covers about 45% of a portrait phone (`shots p1`), and the robot is a 15 px speck on the track below. In landscape (844×390), the 3D view gets 174 px of height. *Better:* collapse the bar to the claim plus one primary button once the person starts watching, and frame the camera on the track (#25 is the same problem in another form).
- *"Verified" has no payoff* (#64, top change 1).
- *Words.* "Brain file (policy) fingerprint", "Run fingerprint (trace hash)" and "sensor:line_left×1, prev_action×2 → left, right at 50 times a second" sit behind Details, which follows ground rule 1. The bar itself is jargon-free. The share dialog's "Use it in other MuJoCo apps" is the one label a newcomer won't parse. "Download for other robot apps (.mjz)" says what it does.
- *Kitchen language.* "Share recipe" and "Remixed from" read naturally. "Recipe" never confused me, because the dialog explains it in one sentence. But the policy flow uses none of the kitchen words ("brain", "check it", "verified"), and that's right. The plain words carry it. Don't force "taste test" onto the check. If "taste test" lands later, use it for comparing two recipes ("whose payasam is sweeter?"), which is what the table says it means.

**Reaching arm (#57).**
- It works and looks good on a phone. One tap and the hand goes there (moved 0.39 m to the tapped point; RTF 1.00, 23 fps). The hand knocks the cubes physically, which is fun.
- It has no instruction in portrait (#65) and no goal.
- *Better:* a one-line hint, then a tiny challenge ("put the yellow cube on the pad"), so it can join A8's Offerings as a second, non-driving thing to share.

**Accessibility checks.**
- Keyboard only: it takes 12 Tabs to reach "Check it on this device". Enter starts it, and focus stays on the button while the verdict is announced through `role=status`. Good.
- Dark mode renders the bar correctly.
- 200% text: no change at all (#26 still reproduces; px type).

## Log (newest first, last 21 runs)

- 2026-11-20 06 PT (A, `ca1aa45`): third newcomer run, on the exit-test path. The link → verified flow works in 1 tap and 2.1 s (4× throttle), and the remix keeps the brain and claim. Filed #64 (after "verified" the number vanishes and two places say "not checked") and #65 (phones never see the scene hint; the Reaching arm has no instruction). Novelty 6→7, usefulness 6→7, accessibility 7→6.
- 2026-11-19 22 PT (C, `7a51330`): second product/architecture run. "Watch it drive itself" works: brain driving 1.0 s after the tap, lap in 12.2 s, RTF 1.00. MuJoCo WASM has no SIMD (good for Safari exactness), but Safari has never been measured; proposed a `?check` page. Filed #60 (replay fetches from any host without naming it) and #61 (raw claimed score, no unit, mismatches the watched lap). Top risks: `main.ts` driver tangle, A7 policy fit. Usefulness 5→6.
- 2026-11-19 14 PT (B, `1e4023e`): second security run. #32 fix holds against every off-origin route in JS and Python. #33 still reproduces (OPFS, Locks, device APIs). Filed #53 (Details shows link claims as checked facts, before A6) and #54 (mounted parts spawn through the floor; up to a 15 m launch). No WASM or heap leaks under stress. Security 5→6.
- 2026-11-19 06 PT (A, `fa7c390`): second newcomer run. Card editor: polished, but made parts are a dead end and the defaults are wrong for wheels. The challenge has no hint and no success moment. Screen readers get nothing from the 3D view (#45). The editor in landscape hides Add (#46). Scores flat.
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
