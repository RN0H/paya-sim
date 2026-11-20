# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-20, 14 PT · `main` at `9a06060` · focus **B: attack the system** (third B run). New on `main` since the last B run (`1e4023e`):
- A6 "Check it on this device" (#63)
- A9 box 4, shared parts fetched from Hugging Face on open (#56)
- A8 Offerings (#67)
- the Reaching arm (#57)

This run attacked those new surfaces and re-tested the old boundaries. Everything ran against `vite preview` on localhost, with Hugging Face mocked by Playwright routes. Nothing external was contacted.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | Not re-tested. The serverless "verified on this device" is still the moat. This run tried hard to fake it and couldn't. |
| Quality | 7 | → | The A6 verdict path is careful (`ownReason()`, `verifyOutcome()` also checks the score). The A9 download gets the order right: fingerprint first, then the gate, then use. One design hole: the brain↔body binding leaves out parts (#69). |
| Usefulness | 7 | → | Not re-tested (focus B). A robot that carries a part can never be verified today (#69). That matters once people remix brain robots. |
| Accessibility | 6 | → | Not re-tested. #65, #45 and #26 are still open. |
| Security | 6 | → | Held: CSP blocks remote `import()` from programs (#32 fix, `failure=csp`); markup in every string is inert; no false "verified"; no leaks; `npm audit` clean. Against that: the #69 binding hole, #70 (the sharer's words in our voice), and #33 closed but still reproducing. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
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
‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
§Median of 3 runs (2.71, 2.29, 2.62 s and 5.20, 4.78, 5.13 s). **Not a regression.** This run's container is slower: the previous SHA `ca1aa45`, built and measured with the same script in the same container, gave 2.5 s / 5.4 s / 12–22 fps. Treat the jump as a change of machine. Third-party requests on load: none (only the page's own `blob:` worker).

New this run:
- **Headroom with the largest allowed brain.** I made a 988k-weight MLP (under the 1M cap, 3.9 MB) and watched it at 4× throttle. fps fell from 20 to 5.9, and RTF held at 1.00. A 64-seed check of it finished in under 60 s. The limits are safe, but the cap costs about 70% of frames on a cheap phone. If A7's humanoid brain is near the cap, run inference in the worker, not on the render thread.
- **Memory under stress.** I ran 25 Watch/Reset cycles, 80 scene switches and 3 recipe reopens. WASM memory peaked at 54 MB and stayed flat on the second 40-switch loop, back to 16.8 MB on reopen. The JS heap was flat. RTF was 1.00 after.

## Top 3 changes now (ranked by impact on the mission)

1. **Make the body fingerprint cover everything that changes physics, once, before A7 (#69, #41).** A brain is bound to `hashRobotSpec`, which leaves out mounted parts. So the A5 brain happily drives a rover with a 20 kg block on it, under a "12.26 s" claim (it falls off the track at 5 s). The check then can't build that body and blames the brain. #41 is the same gap from the other side (part, compiler and world versions). *Better:* one `bodyHash` that covers the spec, the mounted parts (id, spot, point) and the compiler/world version. Library-only robots keep today's hash, so old links survive. The verify worker should also get the prepared parts, so a robot with parts *can* be verified. A7's humanoid will be the first robot people mod, so do this before it ships.
2. **Still the riskiest assumption: run the check on the owner's iPhone.** Every part of the exit test is proven in Chromium, and none of it on Safari. It takes 2 minutes: `npm run preview -- --host`, open the A5 recipe on the iPhone, tap "Check it on this device". (Carried over from the last run; there's no sign of it in MILESTONES or the QA report yet.)
3. **One rule for anything that came from a link: only our sentences, never theirs, in our voice (#70, #53, #30, #61).** Four issues are the same bug in different places: text from a link or file appears in the app's own voice. A6 solved it locally with `ownReason()`. *Better:* a single receiver-side message helper that passes only fixed reasons. Keep detailed reasons for the maker's own tools (card editor, `npm run ingredient`). Lint it with a unit test that feeds a marker string through every refusal path.

(UX's top lever is unchanged from the last run: make "verified" the moment people share, #64.)

## Deep dive: attacking A6, A9 and A8

**Threat model (short).** The site is static. A link carries a robot, a program, a brain reference, a claim and part references, and the page acts on all of them.

| Attacker | Goal | Main boundary |
|---|---|---|
| Sharer (crafted link) | Run code on the opener's device, learn who opened the link, fill their storage, fake a "verified", or speak in the app's voice | Decoder limits, program worker (CSP + API shadowing), fingerprint-then-gate for files, Hugging Face-only part downloads, `ownReason()` |
| Part maker | Physics bombs, malformed meshes or MJCF | The A3 ingredient gate |
| Brain maker | CPU or memory exhaustion, pickles | `POLICY_LIMITS`, the pickle refusal, the check's worker and 5 min limit |

**What held (with evidence).**
- *No false "verified".* I tried a claim paired with a modified body, a claim with 64 seeds, and a max-size brain with a fabricated claim. The results were "couldn't verify" or "ran differently", never "verified". The genuine A5 recipe verified as expected (control run).
- *Program sandbox.*
  - Off-origin `import()` fails with `failure=csp`.
  - `fetch`, XHR, `importScripts`, WebSocket, IndexedDB, `caches`, BroadcastChannel and nested `Worker` are all unavailable.
  - Still available: `eval`, `Function` and `WebAssembly.compile` (harmless with no network), plus OPFS and `navigator.locks` (see #33 below).
- *Markup.* I put `<img onerror>`, `<svg onload>`, `</script>` and `<script>` into the robot name, the part's card name, the part's license, the link's license and the program. Nothing ran and nothing was injected. There is no `innerHTML` anywhere in `src/`. The names render as plain text (shot: the robot name field shows the literal tag).
- *Part downloads.* Hugging Face only. No cookies or referrer. Size-capped while streaming. The fingerprint is checked before the gate. Only parts that are actually mounted are fetched, at most 3 × 2 MB.
- *Dependencies.* `npm audit`: 0 vulnerabilities (production and dev). Licenses: Apache-2.0 (MuJoCo, Blockly), MIT (three, acorn), MPL-2.0 (Pyodide). No new third-party request on load.

**What didn't hold.**
- **#69 (medium):** the brain↔body binding leaves out parts. See top change 1.
- **#70 (low):** an unknown field name in a shared part's file (up to 40 characters) is quoted inside our error banner. Example: *"…a field we don't know ("Visit paya-fix.example to repair this")"*. It's inert text, but it's phishing-grade.
- **#33 was closed on 2026-11-20 by the owner with no code change, and it still reproduces at `9a06060`.** A link program wrote 50 MB to OPFS and read back the same random ID on a second open in the same profile. Because the network is closed (#32 fix holds), the ID can't leave the device. What's left is quota abuse, up to the browser's GB-scale quota. **Owner decision:** if this is an accepted risk, say so in the threat model (a line in CLAUDE.md's rules or here). If not, shadow `navigator.storage` and `navigator.locks` in `src/control/workerSafety.ts`. That's a two-line fix, and programs don't need either.

**Design notes (no issue filed).**
- *Inconsistent fetch consent.* A brain is fetched only after a tap (A6 rule). A shared part is fetched as soon as the link opens. Both go only to Hugging Face, and only its repo owner sees download counts. But "nothing leaves your phone until you tap" would be a simpler promise to make, and to keep. One cheap way to keep it: show "This robot uses 1 part from huggingface.co/evil/parts: Load it" when a recipe carries parts the browser doesn't have.
- *A8 Offerings* is a static JSON of first-party links, so it has no attack surface. Keep it that way: if Offerings ever lists user submissions, they must go through the same decoder as any link, with no extra trust.

## Log (newest first, last 21 runs)

- 2026-11-20 14 PT (B, `9a06060`): third security run, on the new A6/A8/A9 surfaces. Could not forge a "verified". CSP, the markup sweep, the gates and memory all hold. Filed #69 (a brain's body fingerprint ignores mounted parts, so it drives a modified rover and the check blames the brain) and #70 (a shared part's field names appear in our error banner). #33 was closed with no fix and still reproduces (owner's call). Scores flat.
- 2026-11-20 06 PT (A, `ca1aa45`): third newcomer run, on the exit-test path. The link → verified flow works in 1 tap and 2.1 s (4× throttle), and the remix keeps the brain and claim. Filed #64 (after "verified" the number vanishes and two places say "not checked") and #65 (phones never see the scene hint; the Reaching arm has no instruction). Novelty 6→7, usefulness 6→7, accessibility 7→6.
- 2026-11-19 22 PT (C, `7a51330`): second product/architecture run. "Watch it drive itself" works: brain driving 1.0 s after the tap, lap in 12.2 s, RTF 1.00. MuJoCo WASM has no SIMD (good for Safari exactness), but Safari has never been measured; proposed a `?check` page. Filed #60 (replay fetches from any host without naming it) and #61 (raw claimed score, no unit, mismatches the watched lap). Top risks: `main.ts` driver tangle, A7 policy fit. Usefulness 5→6.
- 2026-11-19 14 PT (B, `1e4023e`): second security run. #32 fix holds against every off-origin route in JS and Python. #33 still reproduces (OPFS, Locks, device APIs). Filed #53 (Details shows link claims as checked facts, before A6) and #54 (mounted parts spawn through the floor; up to a 15 m launch). No WASM or heap leaks under stress. Security 5→6.
- 2026-11-19 06 PT (A, `fa7c390`): second newcomer run. Card editor: polished, but made parts are a dead end and the defaults are wrong for wheels. The challenge has no hint and no success moment. Screen readers get nothing from the 3D view (#45). The editor in landscape hides Add (#46). Scores flat.
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
