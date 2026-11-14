# Open-source walking policies (research, 2026-11-14)

Desk research for M10 (quadruped) and M11 (humanoid). Repos were cloned and
weight files inspected, but **none of these were run here yet**: the milestone
must reproduce stand/walk in Node before relying on a policy. Licences must be
re-checked at the pinned commit and recorded in `THIRD_PARTY.md`.

## Picks

| Form factor | Pick | Fallback |
|---|---|---|
| Humanoid (M11) | Booster T1, `booster_gym` | Playground Berkeley Humanoid |
| Quadruped (M10) | Playground Go1 | — (no Go2 pretrained policy found) |

## Booster T1 — `BoosterRobotics/booster_gym` (Apache-2.0)

- Weights: `deploy/models/T1.pt` (TorchScript, 263 KB). No separate weights
  licence; covered by the repo's Apache-2.0.
- MLP 47 → 256 → 128 → 128 → 12, ELU, no history, no LSTM.
- Obs (47): projected gravity (3), angular velocity (3), command vx, vy, yaw (3),
  cos/sin gait phase (2), leg joint pos − default (12), leg joint vel × 0.1 (12),
  last action (12).
- Actions: clip ±1, scale 1.0, + default pose; 12 leg joints only, other joints
  hold default under PD. Gains in `deploy/configs/T1.yaml` (leg kp 200 / 50).
  PD torque is computed in code (not MJCF position actuators).
- Timing: sim dt 0.002, decimation 10 → 50 Hz policy.
- Commands: vx, vy, yaw ∈ [−1, 1]. At zero command the deploy code sets gait
  frequency to 0 → stands still.
- Model: `resources/T1/T1_locomotion.xml`, ~12 MB of STL meshes.
- Risk: `play_mujoco.py` exists but loads a training `.pth`; no sim2sim run of
  the shipped `T1.pt` found. Inference reference: `deploy/utils/policy.py`.

## MuJoCo Playground sim2sim (Apache-2.0)

Path: `google-deepmind/mujoco_playground` →
`rss2025/mujoco_playground/experimental/sim2sim/onnx/{go1,bh,g1,t1,apollo}_policy.onnx`
(~0.8–0.9 MB each). Brax MLP 512 → 256 → 128, swish; output split mean/std,
tanh(mean). Obs normalisation baked into the graph; ops are only
Gemm/Sigmoid/Mul/Sub/Split/Tanh. `play_*_joystick.py` runs each in plain
MuJoCo with onnxruntime.

- **Go1**: obs (48) = local linvel, gyro, gravity, joint pos − home, joint vel,
  last action, command. Action × 0.5 + home → position actuators (kp 35,
  damping 0.5). dt 0.004 (Euler), policy 0.02 s. Commands ≈ ±1.5 / ±0.8 / ±1.2.
  Trained to stand still. Model `go1_mjx_feetonly.xml` + Menagerie
  `unitree_go1` meshes (BSD-3, ~9.9 MB). Needs sensor/site names `local_linvel`,
  `gyro`, `imu`.
- **Berkeley Humanoid**: 52 → 12, dt 0.002, includes a 4-value phase that
  always runs (probably steps in place rather than standing still). Menagerie
  `berkeley_humanoid` BSD-3, ~26 MB.
- G1 (29 actions) and T1 (23 actions) also present; heavier.

## Rejected / not preferred

- `unitree_rl_gym` (BSD-3): G1/H1/H1_2 `motion.pt` are LSTM(64) policies; the
  phase never stops (won't stand still); G1 meshes ~25 MB. No Go2 weights.
- `roboterax/humanoid-gym` (XBot): no LICENSE file; 15-frame history; dt 0.001.
- `mjlab` (Apache-2.0): no velocity-policy weights committed.

## Browser references

- mjswan (Apache-2.0, https://github.com/ttktjmt/mjswan): MuJoCo WASM fork +
  onnxruntime-web running a G1 velocity policy. Useful reference.
- happynood quant-control-bench: Go1 joystick ONNX (MIT) in MuJoCo WASM.

## Risks

- Separate mesh files (8–26 MB per robot) → M8's multi-file loading; use
  simplified visual meshes and primitive collision geoms.
- Each policy needs its exact timestep, actuator type and sensor names.
- Perf: inference is cheap (~0.2 M MACs per 50 Hz step); the 2 ms physics
  timestep on software-rendered Chrome is the real cost.
