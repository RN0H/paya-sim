# Critic report

The principal critic's living report: product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). Rewritten each run.

**This run:** 2026-11-19, 14 PT · `main` at `1e4023e` · focus **B: attack the system** (second security run). It covers what changed since the first one: the #32 fix (CSP + sandboxed blob workers), A9 attach (your own part on a robot), the card editor under stress, and the claim rows that A6 will build its badge next to.

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 6 | → | Not re-tested (focus B). A9 attach is merged, but no made part can travel in a link yet (box 4). |
| Quality | 7 | → | No leaks: across 160 scene and environment switches, MuJoCo's WASM memory stays flat after warm-up (61.3 / 57.1 MB) and the JS heap stays at 10.0 MB. 24 card-editor open/cancel cycles: one canvas, no lost contexts. Against that, a mounted part can start inside the floor (#54). |
| Usefulness | 5 | → | Not re-tested (focus B). QA confirms that STL → card → on the rover → drive works on a phone. |
| Accessibility | 7 | → | Not re-tested (focus B). |
| Security | 6 | ↑ from 5 | #32 (high) is really fixed: every off-origin route I tried, in JS and Python, made **zero** requests (the full list is below). What's left is medium: OPFS writes still work (#33, re-confirmed), and Details shows link-authored text as if this device checked it (#53). |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-19 (B) | 1e4023e | 2.1 s‡ | 3.9 s‡ | 2 | 0.23 / 10.93 / 0.01 MB (uncompressed, #27) | 1.00 | 23–35 (lite mode) |
| 2026-11-19 (A) | fa7c390 | 2.1 s† | 4.0 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 22–28 (lite mode) |
| 2026-11-18 (C) | 1a33497 | 1.9 s | 3.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 32–38 (lite mode) |
| 2026-11-18 (B) | 9ce70aa | 1.5 s | 3.1 s | 2 | 0.22 / 10.93 / 0.01 MB | 1.00 | 25–36 (lite mode) |
| 2026-11-18 (A) | a07d2e1 | 1.7 s | 7.3 s* | 2 | 0.22 / 10.93 / 0.01 MB | 0.99 | 24–31 (lite mode) |

\*The first A run measured visible body motion; later runs measure sim time advancing after the second tap.
†Median of 3 runs.
‡Median of 3 runs (2.12, 2.14, 1.88 s; 3.92, 3.92, 3.69 s). "Moving" this run means the rover moved more than 1 cm after tap 2 ("Drive a robot" → first robot), which is a slightly stricter test. A first set of runs taken while a stress test shared the CPU read 4.9 s and 14–22 fps; I discarded it. Third-party requests on load: none. `npm audit`: 0 vulnerabilities; dependencies are unchanged since the last B run.

## Top 3 changes now (ranked by impact on the mission)

1. **Make Details honest before A6 adds a badge (#53).** A link can put "Checked on this device: the score matches exactly" (in the license field), "Can be checked exactly: yes" (a link boolean) and a runner called `verified-on-this-device` on screen. A6's whole value is that "verified" means something. *Better:* two groups, "The sharer says" and "Checked on this device". Only the second may use the words "checked" or "verified" and the badge styling. License and engine fields should be narrowed to ids and version strings. This is small, and it has to come first in A6, not after.
2. **Close the storage half of the sandbox by class, not by name (#33).** #43 closed the network well. The worker still shares the site's origin, so OPFS (10.7 GB quota), Web Locks, and future APIs are open until someone spots them. *Better:* `sandbox="allow-scripts"` on the hidden frame (an opaque origin makes the whole class throw), or an allow-listed global with a test that fails on any unknown name. *Owner decision (carried over, still open):* make "fix `sev:high` before a new milestone" cover `critic` issues too. #32 shows the lane does fix them when asked.
3. **Mounting a part must never kick the robot (#54).** A 30 cm ruler at the front shoves the rover 23 cm and starts the challenge clock. A heavy bar launches it about 15 m. This is the first thing people will try with A9, and it fails without a word. *Better:* check that the part clears the ground (refuse in plain words, or lift the spawn), add a 0.5 s settle test for every spot × point, and start goal clocks on driver input, not on motion.

## Deep dive: attacking the new boundaries

**Threat model (short, updated).** Assets are the same as before: the recipient's device, their privacy, their trust in what a link *claims*, and their saved parts. What's new since the last B run: a page-level CSP, programs running in blob workers inside a hidden `srcdoc` frame with `connect-src 'self'`, user-made parts that mount onto robots, and (coming with A6) a "verified" badge. Attackers are still anyone who can get a link opened or a file imported.

| Boundary | Attack (localhost only) | Result |
|---|---|---|
| Program worker (JS) | `import()` to another host (plain, JSON, blob → https), `WebSocketStream("wss://evil")` | **Holds.** CSP errors, 0 off-origin requests. `WebSocketStream` isn't in the deny-list, but the CSP stops it. |
| Program worker (Python) | `pyodide_js.loadPackage("https://…whl")`, `pyfetch`, `urllib.request.urlopen` | **Holds.** 0 off-origin requests. |
| Program worker | `import("/pai-sim/?exfil=1")` | Reaches **our own** server with a chosen query string (`connect-src 'self'`). Harmless today (the owner's laptop logs it), but note it for any host that isn't ours. |
| Program worker | OPFS write, `navigator.locks`, `navigator.gpu/usb/hid/serial` | **Still open (#33).** Wrote 1 MB to OPFS; Locks work; device objects are present; Pyodide's `mountNativeFS` is present. |
| Link text | Robot name with control or bidi characters | Holds (`BAD_NAME_CHARS`). |
| Link text | "Verified" wording in license, runner and name; `deterministic: true` | **Shown as fact (#53).** |
| Link URLs | `remixOf` / parent hrefs | Holds: they are rebuilt from the parsed state on our origin; policy and ingredient URLs must be https without credentials. |
| Ingredients | 50 kg / 1 g / 1.9 m bars, hinge and slide, all spots × points | All accepted (within limits). **Front/back by "base" spawns them through the floor (#54).** No `instabilityCount`, NaN or crash; RTF 1.00. |
| Stress | 160 scene/env switches; 24 card-editor cycles; 30 Run/Stop | **Holds.** WASM memory is a flat high-water mark; the JS heap stays at 10.0 MB; one canvas. |

How I measured WASM memory without a hook: CDP `Runtime.queryObjects(WebAssembly.Memory.prototype)`, then read `buffer.byteLength`. That's a cheap way for QA to check leaks too. It's still worth adding a `wasmBytes()` test hook so a unit or e2e test can assert it.

**Smaller things, with what better looks like:**
- **The page's `connect-src` allows `https:`, but nothing on the page fetches yet** (`grep fetch( src` finds none). Least privilege says `'self'` until A6 needs Hugging Face, and then the exact host (`huggingface.co`, plus its CDN), not all of `https:`.
- **`window.__paiSim` still ships in production** (`src/main.ts:129`). Gate it behind `?test` or a build flag. It's free attack surface the moment anything else slips.
- **The ingredient checker's messages contradict each other** for MJCF: a card with `mass` gets "remove the card's mass and give a material (or put mass on the geoms)". With geom masses and no material, the reply is the generic "needs a material … or a mass in kg". Agents following the first hint loop. *Better:* MJCF-specific wording in the second case ("MJCF ingredients need a material on the card, even when geoms set their own mass").
- **The Details panel sits under the goal card on a phone** (the line track): the lower rows scroll behind "Line track: Follow the line…". Close Details or the goal card, or let one push the other.

What I'd protect: #43 is a careful fix. It fails closed when the frame doesn't take the policy, the policy is repeated in the frame, and the e2e test routes and records every off-origin request. That is the right shape for every future boundary, including A6's weight fetch.

## Log (newest first, last 21 runs)

- 2026-11-19 14 PT (B, `1e4023e`): second security run. #32 fix holds against every off-origin route in JS and Python. #33 still reproduces (OPFS, Locks, device APIs). Filed #53 (Details shows link claims as checked facts, before A6) and #54 (mounted parts spawn through the floor; up to a 15 m launch). No WASM or heap leaks under stress. Security 5→6.
- 2026-11-19 06 PT (A, `fa7c390`): second newcomer run. Card editor: polished, but made parts are a dead end and the defaults are wrong for wheels. The challenge has no hint and no success moment. Screen readers get nothing from the 3D view (#45). The editor in landscape hides Add (#46). Scores flat.
- 2026-11-18 22 PT (C, `1a33497`): first product/architecture run. The moat is serverless checkable results; the plan builds it but doesn't give results a use (make A6 a challenge). Claims don't version the parts or worlds (#41). Inline small policies. #32 is still open while the lane moved on. Scores flat.
- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
