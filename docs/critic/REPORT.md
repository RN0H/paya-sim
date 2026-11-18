# Critic report

The principal critic's living report: product judgment, deep security work, novelty and usefulness, one layer above QA (`docs/qa/REPORT.md`). Rewritten each run.

**This run:** 2026-11-18, 14 PT · `main` at `9ce70aa` · focus **B: attack the system** (first security run)

## Scores

| Dimension | Score | Trend | Evidence (this run) |
|---|---|---|---|
| Novelty | 6 | → | No change since this morning (A9 agent route merged; "verified on this device" still waits on A5–A6). |
| Quality | 7 | → | The defensive code is careful: `decodeShare` caps payload, inflate and JSON size and never throws; the zip reader limits entries, total size and streamed inflate output, and rejects traversal; ingredient MJCF is an element allow-list; `src/` has no `innerHTML` at all. |
| Usefulness | 5 | → | Not re-tested (focus B). |
| Accessibility | 7 | → | Not re-tested (focus B). |
| Security | 5 | ↓ from 6 (baseline was untested) | Programs from links escape the worker: one tap on **Run its program** can reach any server and load remote code via `import()` (#32, high), and can write 419 MB of persistent storage and keep a cross-link device ID (#33). Everything else I threw at it held. |

## Metrics (390×844 touch, 4× CPU throttle, SwiftShader, built site via `vite preview`)

| Date | SHA | Interactive | First robot moving | Taps to moving | Transfer (JS / WASM / other) | RTF over 20 s driving | fps |
|---|---|---|---|---|---|---|---|
| 2026-11-18 (B) | 9ce70aa | 1.5 s | 3.1 s | 2 | 0.22 / 10.93 / 0.01 MB (uncompressed, #27) | 1.00 | 25–36 (lite mode) |
| 2026-11-18 (A) | a07d2e1 | 1.7 s | 7.3 s | 2 | 0.22 / 10.93 / 0.01 MB | 0.99 | 24–31 (lite mode) |

"First robot moving" now means sim time advancing after the second tap. This morning's 7.3 s measured visible body motion, so the two numbers aren't directly comparable. Third-party requests on load: **none**. `npm audit`: 0 vulnerabilities (all deps and prod only). Runtime licenses: MuJoCo Apache-2.0, Blockly Apache-2.0, Pyodide MPL-2.0, three MIT, acorn MIT. All fine to redistribute.

## Top 3 changes now (ranked by impact on the mission)

1. **Make the program sandbox an allow-list with a real boundary (#32, #33).** The mission is "open a stranger's link safely". Today the boundary is a deny-list of API names, and it misses syntax (`import()`) and newer APIs (`navigator.storage`). Better: start program workers from a `blob:` URL, so they inherit a `<meta>` CSP from `index.html` (`connect-src 'self'`, `script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'`). That works on static hosting, where we can't set headers. Then build the worker's globals from an allow-list, with a unit test that fails when an unknown global appears. Add one e2e test that routes `**/*` and fails on any off-origin request from a link program. This has to land before A6: policies and ingredient URLs will make links far more attractive to abuse.
2. **Make every success a share moment** (carried over). "Lap complete! 28.2 s" should offer "Can a friend beat it?" as a recipe carrying the claimed time. It's the cheapest growth loop, and it uses A3's result slot.
3. **Keep the robot on stage** (#25, carried over). Follow camera and "Find my robot". The first 10 seconds still decide everything.

## Deep dive: attacking a static site whose links carry code

**Threat model (short).** Assets: the recipient's device (CPU, battery, storage), their privacy (IP, visit linkage), their trust in what a link *claims* (scores, "verified"), and their own saved work (My ingredients in IndexedDB). Attackers: anyone who can get a link opened, or a file (`.xml`, `.json`, `.mjz`) imported. There's no server to attack, so every boundary is in the browser:
1. The link decoder.
2. The program worker.
3. The MJCF and ingredient gates.
4. The words the UI uses about claims.

| Boundary | Attack | Result |
|---|---|---|
| Decoder | Oversized, malformed and deeply nested input, `__proto__` keys, bad versions | **Holds.** `own()` lookups, size caps before parse, no `innerHTML` anywhere, and fuzzing is already in the tests. Error text uses `JSON.stringify` and renders as text. |
| Program worker | `fetch`/XHR/WebSocket/`importScripts`/`postMessage` | Blocked (all `undefined`). |
| Program worker | Dynamic `import("http://…")`, JS and Python (`from js import eval`) | **Escapes (#32).** The request leaves, remote code runs, and the robot drives on as normal. Nothing in the banner (screenshot: the "Speedy" link after Run) hints that code ran or the network was used. |
| Program worker | `navigator.storage.getDirectory()` (OPFS) | **Escapes (#33).** 419 MB persisted after one tap and survived a browser restart. A visitor ID is readable by any later link's program. |
| Program worker | Memory bombs (`Float64Array` loop) | Holds: `RangeError` reported with the line, and the sim keeps going. |
| Program worker | `while(true)`, `close()` | Holds: watchdog at 5 s / 1 s (the `close()` message is misleading, #34). |
| Program worker | Timer spinning 900 ms between ticks | **Degrades (#34):** RTF 0.04 forever, no error or explanation. |
| Program worker | Log spam (1e5 × 10 KB lines per tick) | Holds: capped, and RTF stays 1.00. |
| Blocks | Code that doesn't match the blocks | Holds: when blocks are present, code is regenerated from them; `robot_read` uses `JSON.stringify`. |
| MJCF (Open file) | `<include file="/etc/passwd">` | Refused, with a plain message. |
| MJCF (Open file) | 108k bodies | Refused, with MuJoCo's message. |
| MJCF (Open file) | 48k bodies (0.3 KB file) | **Main thread blocked ~55 s (#35).** |
| MJCF (Open file) | NaN position | **Frozen at 0.0 s, silently (#35).** |
| MJCF (Open file) | Gear 1e12 on a 1e-9 kg link | Runs, no blow-up seen. |
| Ingredients / `.mjz` | Zip bombs, traversal, zip64, duplicate entries | Holds by design (`src/share/zip.ts:144-287`: streamed inflate capped at the stated size, CRC checked). QA also ran 32 hostile files through it. |
| Ingredients / `.mjz` | `replicate`, `plugin`, `mesh` in ingredient MJCF | Refused: only body/geom/joint/site/inertial are allowed. |
| Claims | "Verified" spoofing | Not possible yet (A6 unbuilt). Details honestly says "Claimed score … (not checked on this device yet)". |

**Forward-looking risks, before A6 lands** (each with what better looks like):
- **Link-asserted facts shown as facts.** `src/share/details.ts:51` shows "Can be checked exactly: **yes (runs the same on every device)**" whenever the link's `deterministic` field is `true`. The link author wrote that, not the device. *Better:* derive it from the runner ("this brain file is in the exactly-checkable format": A4 can decide that after parsing). Until then, phrase it as the author's claim ("The sharer says it can be checked exactly").
- **Consent before running someone else's code.** "Run its program" is the primary, one-tap action, and the recipient never sees the code. Even with #32 and #33 fixed, a recipient should get a one-line summary ("This program is 12 lines of JavaScript. View it") before it runs. A6's "Check it on this device" will run weights from arbitrary HTTPS URLs and needs the same pattern. That's cheap, honest, and it teaches.
- **One origin holds all trust.** Every recipe's code runs in the same origin as the user's own My ingredients. The longer-term robust design is to run untrusted programs in a sandboxed `<iframe sandbox="allow-scripts">` (opaque origin, no storage at all) that hosts the worker. That makes #33's whole class impossible, not just the APIs we think of. Worth a spike before A6.
- **Production exposes `window.__paiSim`** (sim handle, rollout hooks). That's harmless without XSS, but it's free attack surface. Gate it behind `?test` or `import.meta.env.MODE`.
- **Hosting.** `vite preview` sends no security headers: no CSP, no `X-Content-Type-Options`, no `Referrer-Policy`. Ground rule 3 makes this the real hosting path for alpha, so the `<meta>` CSP from change 1 matters more than it would on Pages.

**Stress:** 90 rapid scene, environment and Reset switches. The JS heap stayed flat (6.6 MB at start, then 8.7, 8.8 and 8.9 MB after each 30 switches), RTF stayed at 1.00 and fps at 44–46, with no errors. That's no sign of leaked handles on the JS side. WASM linear memory isn't reachable from the test hooks. *Better:* expose `wasmBytes()` in `__paiSim`, so a leak test can assert that MuJoCo's memory stays flat too.

## Log (newest first, last 21 runs)

- 2026-11-18 14 PT (B, `9ce70aa`): first security run. Decoder, zip and ingredient gates hold. Program worker escapes via `import()` (#32 high) and OPFS (#33). Watchdog slow-crawl (#34); silent Open-file freezes (#35). Security 6→5.
- 2026-11-18 06 PT (A, `a07d2e1`): first run, baseline scores. Newcomer journeys all work; robot leaves the view (#25), px type (#26), uncompressed WASM (#27). Top idea: make success a share moment.
