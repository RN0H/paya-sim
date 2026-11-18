---
license: mit
library_name: paya-sim
tags:
  - robotics
  - mujoco
  - evolution-strategies
  - paya-sim
---

# Sensor bot line follower (Paya Sim)

A tiny policy (a "robot brain") for [Paya Sim](https://github.com/RN0H/paya-sim)'s
Sensor bot on the line track: it reads the two line probes under the robot's
nose and drives both wheels so the robot follows the line round the oval.

- **Network:** MLP 4 → 12 → 2 (tanh, tanh), 86 float32 weights.
- **File:** `model.safetensors` (safetensors; layer layout in the `paya.mlp` metadata key). SHA-256 `07aedec053f59f1ef5df089de47b29464563fe61d728c829f4e0704d977465d9`.
- **Inputs and outputs:** `io.json` (Paya Sim's policy I/O contract).
- **Robot:** Paya Sim's "Sensor bot" template (robot spec hash `4f6d5254465959928351eff2b8b6f983941729c47ebc2c2391b8c68d4d5a03ec`).
- **License:** MIT.

## Claimed result

`claim.json`: average lap time **12.260 s** over seeds 0, 1, 2, 3, 4, 5, 6, 7
(every seed finishes a lap), trace hash `80a9132dcc74cb5f1fb0ae82e76add25b46b871b5a26b4c5139207ba88da0bbf`, measured with
MuJoCo 3.17.0 and policy runner `paya-mlp/1`.
Paya Sim runs this policy with fixed-order float64 arithmetic and its own
activation functions, so the run, and the trace hash, are the same on every
device. "Check it on this device" in Paya Sim re-runs the seeds and compares.

## How it was trained

Evolution strategies in Node.js on CPU, with Paya Sim's own physics and
policy runner (`scripts/train-line-policy.mjs`, no Python, no GPU):
60 generations of 24 candidates, 2 rollouts of up to 20 s each,
sigma 0.08, learning rate 0.04, seed 5 (331 s on one CPU core).
Of the last 8 networks, the one that did best on 12 held-out start seeds is kept.
Re-running the script with the same seed gives the same file.

Check the file reproduces its claim: `node scripts/train-line-policy.mjs --check`.
