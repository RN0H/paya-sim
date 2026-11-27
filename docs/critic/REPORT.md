# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-26, 14 PT · `main` at `df62dee` · focus **B: attack the system** (seventh B run).

- **New on `main` since the last B run (`c5f067d`):**
  - #103, A7 part 1: a brain can read a steering command and a gait clock.
  - #111, the fix for #45: the 3D view in words for screen readers.
  - #101, the fix for #79: `?offering=` greets you with the entry you picked.
  - #106, the fix for #100: Blocks on a phone.
- Earlier B runs covered:
  - the decoder, zip and ingredient gates;
  - sandbox escapes (43 routes, JS and Python);
  - claims and verification (#95, #104);
  - memory under scene switching.
- This run attacked **only what's new**, each with the question "can a link use this to lie, leak or hang?"

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Not re-researched (see the 2026-11-25 C run). Steering inputs are the first step to a steerable walker, but there's no humanoid yet (#75). |
| Quality | 6 | → | #103 and #111 are tight: they fail closed and have unit and e2e tests. A 4-minute soak is flat. But the open medium issues (#109, #84, #69, #64, #54, #53, #41) haven't moved. |
| Usefulness | 7 | → | Unchanged. No newcomer can reach steering yet, because no shipped brain reads a command. |
| Accessibility | 7 | ↑ | #45 is fixed and checked here. The view is an `img` with a current label ("3D view: Scout, 1.4 m ahead of where it started…"). "Describe the scene" speaks the challenge and how to drive, and a drive ends with "Stopped. Moved 1.4 m forward." #109 (small phones) is still open. |
| Security | 6 | → | No new exploit across 3 new surfaces. 0 third-party requests and `npm audit` 0. The #85 class (a name that mimics our verdict) now also reaches screen readers. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-26 (B, 14 PT) | df62dee | 1.97 s‡ | 4.32 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 22–24 (lite mode) |
| 2026-11-26 (A, 06 PT) | 1c223dd | 1.98 s‡ | 3.93 s‡ | 2 | 0.29* / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 20–26 (lite mode) |
| 2026-11-25 (C, 22 PT) | f00768f | 2.05 s‡ | 3.76 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 29 (lite mode) |
| 2026-11-25 (B, 14 PT) | c5f067d | 1.82 s‡ | 3.53 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 31 (lite mode) |
| 2026-11-25 (A, 06 PT) | a84af33 | 1.73 s‡ | 3.81 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.97 (HUD 1.00) | 31 (lite mode) |
| 2026-11-24 (C, 22 PT) | a84af33 | 2.32 s‡ | 4.34 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.01 (HUD 1.00) | 22–29 (lite mode) |
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 2.54, 1.97 and 1.81 s to interactive, and 5.24, 4.26 and 4.32 s to moving. The first, cold run is the slow one.
- RTF is sim time over wall time across 20 s of scripted driving.
- Bundle: the main chunk is 903 kB (+4 kB for #111). Blocks (824 kB) and Pyodide still load only when used. The uncompressed WASM is still #27.

## Top 3 changes now (ranked by impact on the mission)

1. **Unblock the exit test with three owner steps (about an hour).** This has been unchanged since 2026-11-18:
   - upload the A5 brain to Hugging Face (A5, A8);
   - decide A6 box 2 (the critic recommends **check on tap**, see #60);
   - run the `policyRemix` flow once on the iPhone.

   Until then the riskiest assumption in the plan, that iPhone Safari gives bit-exact results, stays untested.
2. **Design for the 360×640 phone, not only the 390×844 one (#109).** With a panel open, the world gets 4–11% of the screen and the robot is hidden. *Better:* one layout rule, where an open panel leaves the header, one line of goal, the world and the panel. Add a 360×640 project to the e2e and a11y runs.
3. **One safe way to show a name, everywhere (#85, now with screen-reader evidence).** The robot's name is the one free-text string every link carries, and it now appears in five places: the Remix bar, the header select, the 3D view's label, "Describe the scene" and the share dialog. Each place frames it differently, and two don't frame it at all. *Better:*
   - one helper that strips bidi controls and trims a trailing full stop;
   - every place shows the name as `“…”` inside a sentence we own;
   - one unit test with a hostile name.

   This costs about an hour, and closes the class instead of patching each place one at a time.

Still standing:
- #41 and #104: make "Verified" mean one thing for a year before real links go out.
- #64: after "Verified", the score disappears from the bar.
- #84: programs have no memory budget.

## Deep dive: attacking the new surfaces

**Threat model, short version.** The site is static. Everything a stranger controls arrives in the link: robot, program, brain address and contract, claim, ingredients, and now steering and gait-clock settings. They also control any https host the brain address names. The receiver trusts three things on screen:
1. **the verdict** ("Verified on this device");
2. **our own sentences** (banner, hint, Remix bar, and now the spoken scene);
3. **the network boundary:** nothing leaves except what they tapped for.

So the attacks are: forge or mimic (1) or (2), make (3) leak, or hang the page.

**1. Steering and gait clock (#103): holds.**
- 8 hostile contracts went through `parsePolicyIO` in Node, and none got through. Refused at parse:
  - a `__proto__` inside `command`;
  - `max` of 1e308, a negative `max`, a 4-axis `max`, and a `max` that's a string.
- Accepted but harmless:
  - an extra 100 kB key in `command` is dropped (only `max` is copied);
  - `phase:1e1` is refused when the brain is bound, by the period regex;
  - a `__proto__` on an observation entry is stripped.
- `Object.prototype` stayed clean.
- **Checks never steer.** The claim and check path (`rollout`, `claim.ts`, the verify worker) never passes a steering source. Only the live watch reads the pad (`src/main.ts:1023`, `:1074`). So a person holding an arrow can't change a verdict.
- One thing to design before A7 ships (not a fault yet): the pad is live during a shared brain's watched run, and the goal banner times whatever happens. A newcomer who steers a walker across the line sees a lap time that isn't the brain's. *Better:* once the pad has touched a run, the banner says "you steered this run". The hint already says "left alone, this is the shared run".

**2. The `?offering=` greeting (#101): holds.**
- `offeringFor` needs the id *and* the exact hash to match a listed, non-draft entry (`src/ui/offeringsModel.ts:115`).
- So `?offering=maze#s=<anything else>` gets the ordinary "Remixed from …" bar. A link can't borrow a curated title.

**3. Scene words (#111): no leak or hang, but one way to mimic the verdict.**
- **Performance:** a 4-minute soak while driving, with a drive ending every 1.8 s, 10 "Describe" taps per cycle (about 1,300 in total) and the label refreshed every second:
  - JS heap 7.4 → 7.5 MB, DOM nodes 808 → 806, listeners 147 → 145;
  - renderer RSS 176 → 177 MB;
  - RTF 1.00 throughout, no console errors.

  The new per-frame work costs nothing measurable.
- **Mimicry** (evidence on #85): a link naming its robot `✓ Verified on this device.` makes the 3D view's accessible name `3D view: ✓ Verified on this device., 1.4 m ahead…`. "Describe the scene" then says `✓ Verified on this device. is 1.4 m ahead of where it started…`. A sighted person sees the name in quotes. A screen-reader user hears it as our sentence, with no brain, claim or download needed. Right-to-left overrides pass through too. The fix is the shared name helper in Top 3, item 3.
- **A small gap for A7:** `MoveWatcher` only speaks when a *person* drives (`!live`, `src/main.ts:639`). So someone steering a brain with the pad hears nothing when it stops. That's fine today, but a blind user steering the future walker will get silence. Count a steered brain as driving.

**4. Regression sweep: all holding.**
- **Decoder:** a 100k-deep nested array is refused in 1 ms, a 5 MB payload is refused at once ("too long to open"), and markup in the name is refused at parse.
- **Network:** crafted links made 0 off-origin requests (only `localhost:4173`, `blob:` and `data:`).
- **CSP** is unchanged (`connect-src 'self' https: blob: data:`; workers are sandboxed per #43).
- **`npm audit`:** 0 vulnerabilities (prod and dev).
- **Licenses** of the runtime dependencies are all permissive or weak copyleft: MuJoCo Apache-2.0, Blockly Apache-2.0, Pyodide MPL-2.0, three MIT, acorn MIT.

**What better looks like for the security lane next:** the remaining open security issues are all about honesty, not escape: #53, #60, #69, #70, #85 and #104. Each is a place where the link's words or the link's host reach the person without our framing. One small "what the link says vs what we checked" pass would close most of them together. It would show link text only inside quotes, name the host before fetching, and refuse to headline anything we can't check. That's better than six separate fixes.

## Log (newest first, last 21 runs)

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
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
