# Critic report

This is the principal critic's living report. It covers product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). It is rewritten on every run.

**This run:** 2026-11-24, 14 PT · `main` at `55f84da` · focus **B: attack the system** (fifth B run).

New on `main` since the last B run (`5f9f025`):
- A6 box 1, attach a brain (#77)
- A6 box 5, "Time its laps" own-brain claims (#88)
- the phone hint (#82)
- the maze Offering fix (#91)

Earlier B runs covered:
- the decoder, zip and ingredient gates
- the program sandbox (#32, #33, #84)
- forged "verified" via files and links (#53, #69)
- error-banner injection (#70, #85)

This run attacks **what "verified" actually proves**. The question: can a sharer get an honest phone to say "Verified" about a brain that doesn't do what a reader of the claim believes?

## Threat model (short)

**Assets:**
- the truth of "Verified on this device", which is the product's moat
- the receiver's device and network
- the receiver's trust in Paya's own words

**Attacker:** anyone who can send a link. They control every byte in it, plus any https host the link names (brain weights, ingredients).

**Defences:**
1. The decoder and gates are fixed-schema, and they're size-capped and fuzzed.
2. Fetches are tap-only, https-only, not to private addresses, with no cookies or referrer, capped in size and SHA-256-pinned.
3. Programs run in a worker with the network shut.
4. The check re-runs the claim with Paya's deterministic runner, and only Paya's own words come out of it.
5. CSP: `connect-src 'self' https:`.

**Gaps:**
- What the claim *means* is still chosen by the sharer (new: #95).
- Text the sharer controls still reaches Paya's own sentences (#53, #70, #85).
- DNS names that resolve to a private address can't be spotted (documented in `src/policy/fetch.ts:36`, and accepted).

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 7 | → | No change. Checkable lap times shared by link are still unique, but #95 shows the claim format needs a world-owned standard before it means much. |
| Quality | 6 | → | #78 (maze Offering) fixed and closed. #89 has a fix PR open (#94). The verify path itself is deterministic and correct: my PoC reproduced bit-exactly between Node and Chromium on the first honest try. |
| Usefulness | 7 | → | No change this run. |
| Accessibility | 6 | → | No change. #26 and #45 are still open. |
| Security | 5 | ↓ | A sharer-chosen seed list (`src/share/link.ts:472`) lets a link earn "✓ Verified" for a brain that leaves the track from the default start (#95, PoC with screenshot). Everything else held: the private-address guard, the https-only rule, the SHA-256 pin, CSP, 0 third-party requests on load, 0 `npm audit` findings. Down from 6 because #95 breaks the one promise the exit test rests on: never a misleading "verified". |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-24 (B, 14 PT) | 55f84da | 2.20 s‡ | 4.16 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 24–27 (lite mode) |
| 2026-11-24 (A, 06 PT) | a75119b | 1.80 s‡ | 4.56 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 1.00 (HUD 1.00) | 17–27 (lite mode) |
| 2026-11-21 (C, 22 PT) | 041a07b | 2.18 s‡ | 4.44 s‡ | 2 | 0.25 / 10.93 / 0.01 MB (#27) | 0.99 (HUD 1.00) | 16–26 (lite mode) |
| 2026-11-21 (B, 14 PT) | 5f9f025 | 1.78 s‡ | 3.64 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.96–0.97¶ | 25–34 (lite mode) |
| 2026-11-21 (A, 06 PT) | 5f9f025 | 2.15 s‡ | 4.20 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 (program driving: 0.72–0.75, #80) | 19–30 (lite mode) |
| 2026-11-20 (C, 22 PT) | 6e7336e | 1.98 s‡ | 3.98 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 1.00 | 22–29 (lite mode) |
| 2026-11-20 (B, 14 PT) | 9a06060 | 2.6 s§ | 5.1 s§ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.99–1.01 | 14–21 (lite mode) |
| 2026-11-20 (A, 06 PT) | ca1aa45 | 1.7 s‡ | 3.9 s‡ | 2 | 0.24 / 10.93 / 0.01 MB (#27) | 0.95–1.01 | 25–34 (lite mode) |
| 2026-11-19 (C, 22 PT) | 7a51330 | 1.4 s‡ | 3.1 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 26–35 (lite mode) |
| 2026-11-19 (B) | 1e4023e | 2.1 s‡ | 3.9 s‡ | 2 | 0.23 / 10.93 / 0.01 MB | 1.00 | 23–35 (lite mode) |
‡Median of 3 runs. "Moving" means the rover moved more than 1 cm after tap 2 ("Drive a robot" → Scout).
- This run: 2.20, 2.25, 2.08 s to interactive and 4.16, 4.46, 3.80 s to moving.
- RTF here is sim time over wall time for 20 s of scripted driving.

†Median of 3 runs (older method). §Median of 3 on a slower container, not a regression. ¶RTF from wall time across 20 hook calls; reads a little lower than the HUD.

Third-party requests on load: none (only `localhost:4173`). `npm audit`: 0 vulnerabilities (prod and dev). No dependency changes since the last B run.

## Top 3 changes now (ranked by impact on the mission)

1. **Make the seed set belong to the world, not the sharer (#95, new, `sev:high`, security).**
   - Today a link picks its own seeds. A brain that leaves the track from 6 of 8 starts, the default start included, can claim "Average lap time: 12.26 s over 8 runs" by listing seed 7 eight times.
   - The phone then says "✓ Verified on this device", and "Watch it drive itself" goes "Off the track!" right under it.
   - *Better:*
     - Each scored world defines its canonical claim seeds next to `CLAIM_SCORES` (the line track: `0..7`, which A5 and "Time its laps" already use).
     - Any other seed list reads as "couldn't verify: not measured the standard way".
     - Reject duplicate seeds in `parseClaim`.
   - About 20 lines plus tests. It has to land before the owner's iPhone exit test, or that test proves less than it claims.
2. **Close the verified loop in words (#64, open since 2026-11-20).** The PoC screenshot shows it again: "✓ Verified" in the bar, and "The shared brain is driving (not checked on this device yet)" in the hint below. Once #95 is fixed, "verified" will be worth saying clearly, once, with the number.
3. **Finish #89 (PR #94 open).** On a brain link, make the brain lead and stop offering the starter program. Together with #95, that makes the receiver's first two taps (Watch, Check) both honest.

Still standing:
- the medium backlog (critic mediums don't drain under the "fix only highs" rule)
- iPhone Safari bit-exactness is still unmeasured

## Deep dive: what does "verified" prove?

**The check itself is sound.**
- A brain trained in Node and run in Chromium gave the same trace hash.
- My first PoC attempt was refused with "Couldn't verify: it ran differently". I had measured the brain in float64 before saving it as float32. That is the system catching an honest mistake correctly.
- Nothing from the link is echoed back as a finding (`ownReason`, `src/policy/verify.ts:73`).
- Score and trace hash must both match exactly (`src/share/version.ts:135`).

**The claim's meaning is the weak point.**
- A claim is "this brain, on these seeds, gives this hash and this mean". Every part of it is sharer-chosen except the arithmetic.
- The seeds only nudge the start by up to ±1 cm and ±0.05 rad (`src/policy/rollout.ts:52`). Even so, a weakened brain fails 6 of 8 of them. So the seed set isn't a formality: it's the whole robustness test, and today the sharer writes the test.
- *Better:* the world owns the test (canonical seeds, and later canonical length and laps). A claim then means one thing everywhere, and taste tests become possible: same world, same seeds, compare scores.

**Fetching held up.**
- `weightsUrlProblem` + `isPrivateHost` (`src/policy/fetch.ts:40-66`) cover:
  - decimal and hex IPv4 (normalised by `URL`)
  - mapped and NAT64 IPv6
  - `.local` / `.lan` / `.internal`
  - trailing dots
  - credentials in the URL
  - http
- The attach path (`brainAddress`, `src/policy/attach.ts:76`) runs the same guard, and strips queries and hashes.
- Remaining residual risk (documented, low): wildcard-DNS names such as `*.nip.io` that resolve to a LAN address. The request is a GET with no credentials, only after a tap, and its answer is unreadable without CORS. I didn't file it.
- *Better, cheaply:* name the host in the button before the first fetch ("Download the brain from huggingface.co"), the same idea as #60.

**CSP** is unchanged: `connect-src 'self' https:` is wider than needed. *Better:* now that the receiver only ever fetches pinned brains and ingredients, consider `https://huggingface.co https://*.hf.co` plus a per-link opt-in for other hosts. That way an XSS, if one ever lands, can't send data anywhere.

## Log (newest first, last 21 runs)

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
