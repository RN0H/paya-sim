/*! @license Unitree G1 model: Copyright (c) 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics"), BSD-3-Clause; adapted by mjlab (Copyright The mjlab Developers, Apache-2.0) and Paya Sim. Full texts: src/robot/LICENSE-unitree-g1.txt, src/robot/LICENSE-mjlab.txt. */
/**
 * A7: the showcase humanoid, a Unitree G1 (29 joints), as plain MJCF.
 *
 * Where it comes from (both licenses allow use and redistribution):
 * - The body (links, masses, inertias, joint axes and limits, collision
 *   shapes, ankle linkage tendons, IMU site) is Unitree's G1 description as
 *   adapted for mjlab: `src/mjlab/asset_zoo/robots/unitree_g1/xmls/g1.xml`
 *   in github.com/mujocolab/mjlab at a982b2105607524dd5f3567e12ae6cbc325113de
 *   (the same model as MuJoCo Menagerie's `unitree_g1/g1_mjlab.xml`).
 *   Copyright (c) 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree
 *   Robotics"), BSD-3-Clause: see `src/robot/LICENSE-unitree-g1.txt`;
 *   mjlab's adaptation is Apache-2.0: `src/robot/LICENSE-mjlab.txt`.
 * - The motors (position servos: stiffness, damping, torque limits, rotor
 *   armature), the standing pose, the timestep and the policy rate follow
 *   mjlab's `g1_constants.py` and its velocity task (Apache-2.0, The mjlab
 *   Developers), because the open G1 walking policies were trained there.
 *
 * What we changed, and why:
 * - Visual meshes are left out (no STL files to download); the collision
 *   shapes (capsules and spheres) are what you see. Same physics: the
 *   meshes had no mass and no collisions.
 * - The root body (Unitree's `pelvis`) is named `ROBOT_BODY`, like every
 *   robot here, so goals, claims and brains find it the same way.
 * - Joint limits are written in degrees, because the rest of a Paya model
 *   (environments, ingredients) is; tendons and positions are unchanged.
 * - Sensors a walking brain reads: `imu_ang_vel` (gyro), `imu_lin_vel`
 *   (velocimeter), both at the pelvis IMU as in mjlab, and
 *   `projected_gravity` (which way is down, seen from the pelvis), mjlab's
 *   `projected_gravity` observation as a MuJoCo sensor.
 * - It starts in mjlab's knees-bent standing pose: its `paya_start`
 *   keyframe, which `Sim` loads on open and on reset.
 *
 * Pure string building: no MuJoCo, no DOM.
 */
import type { PolicyIO } from "../share/link";
import type { Pose } from "./compile";
import { PAYA_START_KEY } from "../physics/engine";
import { ROBOT_BODY, xmlAttr } from "./compile";

/** Which humanoid bodies there are (one for alpha). */
export const HUMANOIDS = ["g1"] as const;
export type HumanoidId = (typeof HUMANOIDS)[number];

/** Where each humanoid body comes from and its licenses, in plain words (shown in a recipe's Details). */
export const HUMANOID_CREDITS: Readonly<Record<HumanoidId, string>> = {
  g1: "Unitree G1 humanoid. Model by Unitree Robotics (BSD-3-Clause), as adapted by mjlab (Apache-2.0).",
};

/** Physics step for the humanoid (mjlab's G1 tasks), in seconds. */
export const G1_TIMESTEP = 0.005;
/** How often a walking brain acts (mjlab: every 4 physics steps). */
export const G1_CONTROL_HZ = 50;

/** The 29 joints, in the model's order (qpos 7.., qvel 6.., and mjlab's observation order). Each has a motor of the same name. */
export const G1_JOINTS = [
  "left_hip_pitch_joint",
  "left_hip_roll_joint",
  "left_hip_yaw_joint",
  "left_knee_joint",
  "left_ankle_pitch_joint",
  "left_ankle_roll_joint",
  "right_hip_pitch_joint",
  "right_hip_roll_joint",
  "right_hip_yaw_joint",
  "right_knee_joint",
  "right_ankle_pitch_joint",
  "right_ankle_roll_joint",
  "waist_yaw_joint",
  "waist_roll_joint",
  "waist_pitch_joint",
  "left_shoulder_pitch_joint",
  "left_shoulder_roll_joint",
  "left_shoulder_yaw_joint",
  "left_elbow_joint",
  "left_wrist_roll_joint",
  "left_wrist_pitch_joint",
  "left_wrist_yaw_joint",
  "right_shoulder_pitch_joint",
  "right_shoulder_roll_joint",
  "right_shoulder_yaw_joint",
  "right_elbow_joint",
  "right_wrist_roll_joint",
  "right_wrist_pitch_joint",
  "right_wrist_yaw_joint",
] as const;
export type G1Joint = (typeof G1_JOINTS)[number];

// ---- motors (mjlab g1_constants.py) -----------------------------------------

/** Reflected rotor inertia of a two-stage planetary gearbox (mjlab `reflected_inertia_from_two_stage_planetary`). */
function planetary(rotor: readonly [number, number, number], gear: readonly [number, number, number]): number {
  // Products, not `**`: `**` may differ in its last bit between browsers (ground rule 5).
  const g12 = gear[1] * gear[2];
  return rotor[0] * (g12 * g12) + rotor[1] * (gear[2] * gear[2]) + rotor[2];
}

const ARMATURE = {
  m5020: planetary([0.139e-4, 0.017e-4, 0.169e-4], [1, 1 + 46 / 18, 1 + 56 / 16]),
  m7520_14: planetary([0.489e-4, 0.098e-4, 0.533e-4], [1, 4.5, 1 + 48 / 22]),
  m7520_22: planetary([0.489e-4, 0.109e-4, 0.738e-4], [1, 4.5, 5]),
  m4010: planetary([0.068e-4, 0, 0], [1, 5, 5]),
};
/** mjlab's servo tuning: 10 Hz natural frequency (with mjlab's own value of pi), damping ratio 2. */
const NATURAL_FREQ = 10 * 2.0 * 3.1415926535;
const DAMPING_RATIO = 2.0;

/** One kind of motor: armature (kg m²), torque limit (N m), and the servo gains that follow from them. */
export interface G1Motor {
  armature: number;
  effort: number;
  stiffness: number;
  damping: number;
}

function motor(armature: number, effort: number): G1Motor {
  return { armature, effort, stiffness: armature * (NATURAL_FREQ * NATURAL_FREQ), damping: 2.0 * DAMPING_RATIO * armature * NATURAL_FREQ };
}

/** The ankles and the waist's pitch and roll are driven by two 5020 motors through a linkage (mjlab: twice the armature, gains and torque). */
const M5020 = motor(ARMATURE.m5020, 25);
const PAIR_5020 = motor(ARMATURE.m5020 * 2, 50);
const M7520_14 = motor(ARMATURE.m7520_14, 88);
const M7520_22 = motor(ARMATURE.m7520_22, 139);
const M4010 = motor(ARMATURE.m4010, 5);

/** Which motor drives a joint (mjlab's name patterns). */
export function g1Motor(joint: G1Joint): G1Motor {
  if (/_(elbow|shoulder_pitch|shoulder_roll|shoulder_yaw|wrist_roll)_joint$/.test(joint)) return M5020;
  if (/_(hip_pitch|hip_yaw)_joint$/.test(joint) || joint === "waist_yaw_joint") return M7520_14;
  if (/_(hip_roll|knee)_joint$/.test(joint)) return M7520_22;
  if (/_wrist_(pitch|yaw)_joint$/.test(joint)) return M4010;
  return PAIR_5020; // waist pitch / roll, ankles
}

/** mjlab's action scale for a joint: a brain's output of 1 moves the target by this many radians (`0.25 * effort / stiffness`). */
export function g1ActionScale(joint: G1Joint): number {
  const m = g1Motor(joint);
  return (0.25 * m.effort) / m.stiffness;
}

/** mjlab's knees-bent standing pose: joint angles in radians (others 0), and the pelvis height it starts at. */
export const G1_STAND: { height: number; joints: Readonly<Partial<Record<G1Joint, number>>> } = {
  height: 0.76,
  joints: {
    left_hip_pitch_joint: -0.312,
    right_hip_pitch_joint: -0.312,
    left_knee_joint: 0.669,
    right_knee_joint: 0.669,
    left_ankle_pitch_joint: -0.363,
    right_ankle_pitch_joint: -0.363,
    left_elbow_joint: 0.6,
    right_elbow_joint: 0.6,
    left_shoulder_roll_joint: 0.2,
    left_shoulder_pitch_joint: 0.2,
    right_shoulder_roll_joint: -0.2,
    right_shoulder_pitch_joint: 0.2,
  },
};

/** The standing pose's angle for every joint, in `G1_JOINTS` order (a walking brain's action offset). */
export function g1StandAngles(): number[] {
  return G1_JOINTS.map((j) => G1_STAND.joints[j] ?? 0);
}

/**
 * The brain contract of mjlab's G1 velocity policies on flat ground (99
 * inputs, 29 outputs), as Paya's observation sources: the pelvis IMU's
 * speed and turn rate, which way is down, every joint's angle from the
 * standing pose and its speed, the brain's previous output, and the steering
 * command (forward and sideways speed up to 1 m/s, turning up to 0.5 rad/s:
 * mjlab's starting command ranges). Each output moves its joint's target
 * away from the standing pose by `g1ActionScale` radians per unit.
 *
 * mjlab adds noise to these inputs while training only; a brain reads them
 * clean. A downloaded policy's own model card has the final word on its
 * inputs: `npm run policy-check -- --humanoid g1 <file>` tries it with this one.
 */
export const G1_MJLAB_IO: PolicyIO = {
  observation: [
    { source: "sensor:imu_lin_vel", size: 3 },
    { source: "sensor:imu_ang_vel", size: 3 },
    { source: "sensor:projected_gravity", size: 3 },
    { source: "qpos_rel:7-35", size: 29 },
    { source: "qvel:6-34", size: 29 },
    { source: "prev_action", size: 29 },
    { source: "command", size: 3 },
  ],
  action: { actuators: [...G1_JOINTS], scale: G1_JOINTS.map(g1ActionScale), offset: g1StandAngles() },
  controlHz: G1_CONTROL_HZ,
  command: { max: [1, 1, 0.5] },
};

// ---- MJCF -------------------------------------------------------------------

const BODY_RGBA = "0.82 0.84 0.87 1";
const FOOT_RGBA = "0.2 0.22 0.25 1";

/** Shortest round-trip text for a number (exact, and the same in every browser); never "-0". */
const num = (n: number): string => (Object.is(n, -0) ? "0" : String(n));

/** Unitree's G1 body as adapted for mjlab (see the top of this file), with placeholders: @ROOT@, @POS@, @QUAT@, @A:<joint>@. */
const G1_BODY = `
    <body name="@ROOT@" pos="@POS@" childclass="g1" quat="@QUAT@">
      <inertial pos="0 0 -0.07605" quat="1 0 -0.000399148 0" mass="3.813" diaginertia="0.010549 0.0093089 0.0079184"/>
      <freejoint name="@ROOT@"/>
      <geom name="pelvis_collision" class="collision" type="sphere" size="0.07" pos="0 0 -0.08"/>
      <site name="imu_in_pelvis" size="0.01" pos="0.04525 0 -0.08339"/>
      <body name="left_hip_pitch_link" pos="0 0.064452 -0.1027">
        <inertial pos="0.002741 0.047791 -0.02606" quat="0.954862 0.293964 0.0302556 0.030122" mass="1.35" diaginertia="0.00181517 0.00153422 0.00116212"/>
        <joint name="left_hip_pitch_joint" axis="0 1 0" range="-2.5307 2.8798" armature="@A:left_hip_pitch_joint@"/>
        <body name="left_hip_roll_link" pos="0 0.052 -0.030465" quat="0.996179 0 -0.0873386 0">
          <inertial pos="0.029812 -0.001045 -0.087934" quat="0.977808 -1.97119e-05 0.205576 -0.0403793" mass="1.52" diaginertia="0.00254986 0.00241169 0.00148755"/>
          <joint name="left_hip_roll_joint" axis="1 0 0" range="-0.5236 2.9671" armature="@A:left_hip_roll_joint@"/>
          <geom name="left_hip_collision" class="collision" size="0.06" fromto="0.02 0 0 0.02 0 -0.08"/>
          <body name="left_hip_yaw_link" pos="0.025001 0 -0.12412">
            <inertial pos="-0.057709 -0.010981 -0.15078" quat="0.600598 0.15832 0.223482 0.751181" mass="1.702" diaginertia="0.00776166 0.00717575 0.00160139"/>
            <joint name="left_hip_yaw_joint" axis="0 0 1" range="-2.7576 2.7576" armature="@A:left_hip_yaw_joint@"/>
            <geom name="left_thigh_collision" class="collision" size="0.055" fromto="-0.0 0 -0.03 -0.06 0 -0.17"/>
            <body name="left_knee_link" pos="-0.078273 0.0021489 -0.17734" quat="0.996179 0 0.0873386 0">
              <inertial pos="0.005457 0.003964 -0.12074" quat="0.923418 -0.0327699 0.0158246 0.382067" mass="1.932" diaginertia="0.0113804 0.0112778 0.00146458"/>
              <joint name="left_knee_joint" axis="0 1 0" range="-0.087267 2.8798" armature="@A:left_knee_joint@"/>
              <geom name="left_shin_collision" class="collision" size="0.045" fromto="0.01 0 0 0.01 0 -0.15"/>
              <geom name="left_linkage_brace_collision" class="collision" size="0.03" fromto="0.01 0 -0.2 0.01 0 -0.28"/>
              <body name="left_ankle_pitch_link" pos="0 -9.4445e-05 -0.30001">
                <inertial pos="-0.007269 0 0.011137" quat="0.603053 0.369225 0.369225 0.603053" mass="0.074" diaginertia="1.89e-05 1.40805e-05 6.9195e-06"/>
                <joint name="left_ankle_pitch_joint" axis="0 1 0" range="-0.87267 0.5236" armature="@A:left_ankle_pitch_joint@"/>
                <body name="left_ankle_roll_link" pos="0 0 -0.017558">
                  <site name="left_foot" rgba="1 0 0 1" pos="0.04 0 -0.037"/>
                  <inertial pos="0.026505 0 -0.016425" quat="-0.000481092 0.728482 -0.000618967 0.685065" mass="0.608" diaginertia="0.00167218 0.0016161 0.000217621"/>
                  <joint name="left_ankle_roll_joint" axis="1 0 0" range="-0.2618 0.2618" armature="@A:left_ankle_roll_joint@"/>
                  <geom name="left_foot1_collision" class="foot_capsule" fromto="0.1 -0.026 -0.025 0.05 -0.027 -0.025"/>
                  <geom name="left_foot2_collision" class="foot_capsule" fromto="-0.044 -0.018 -0.025 0.123 -0.018 -0.025"/>
                  <geom name="left_foot3_collision" class="foot_capsule" fromto="-0.052 -0.01 -0.025 0.13 -0.01 -0.025"/>
                  <geom name="left_foot4_collision" class="foot_capsule" fromto="-0.054 0 -0.025 0.132 0 -0.025"/>
                  <geom name="left_foot5_collision" class="foot_capsule" fromto="-0.052 0.01 -0.025 0.13 0.01 -0.025"/>
                  <geom name="left_foot6_collision" class="foot_capsule" fromto="-0.044 0.018 -0.025 0.123 0.018 -0.025"/>
                  <geom name="left_foot7_collision" class="foot_capsule" fromto="0.1 0.026 -0.025 0.05 0.026 -0.025"/>
                </body>
              </body>
            </body>
          </body>
        </body>
      </body>
      <body name="right_hip_pitch_link" pos="0 -0.064452 -0.1027">
        <inertial pos="0.002741 -0.047791 -0.02606" quat="0.954862 -0.293964 0.0302556 -0.030122" mass="1.35" diaginertia="0.00181517 0.00153422 0.00116212"/>
        <joint name="right_hip_pitch_joint" axis="0 1 0" range="-2.5307 2.8798" armature="@A:right_hip_pitch_joint@"/>
        <body name="right_hip_roll_link" pos="0 -0.052 -0.030465" quat="0.996179 0 -0.0873386 0">
          <inertial pos="0.029812 0.001045 -0.087934" quat="0.977808 1.97119e-05 0.205576 0.0403793" mass="1.52" diaginertia="0.00254986 0.00241169 0.00148755"/>
          <joint name="right_hip_roll_joint" axis="1 0 0" range="-2.9671 0.5236" armature="@A:right_hip_roll_joint@"/>
          <geom name="right_hip_collision" class="collision" size="0.06" fromto="0.02 0 0 0.02 0 -0.08"/>
          <body name="right_hip_yaw_link" pos="0.025001 0 -0.12412">
            <inertial pos="-0.057709 0.010981 -0.15078" quat="0.751181 0.223482 0.15832 0.600598" mass="1.702" diaginertia="0.00776166 0.00717575 0.00160139"/>
            <joint name="right_hip_yaw_joint" axis="0 0 1" range="-2.7576 2.7576" armature="@A:right_hip_yaw_joint@"/>
            <geom name="right_thigh_collision" class="collision" size="0.055" fromto="-0.0 0 -0.03 -0.06 0 -0.17"/>
            <body name="right_knee_link" pos="-0.078273 -0.0021489 -0.17734" quat="0.996179 0 0.0873386 0">
              <inertial pos="0.005457 -0.003964 -0.12074" quat="0.923439 0.0345276 0.0116333 -0.382012" mass="1.932" diaginertia="0.011374 0.0112843 0.00146452"/>
              <joint name="right_knee_joint" axis="0 1 0" range="-0.087267 2.8798" armature="@A:right_knee_joint@"/>
              <geom name="right_shin_collision" class="collision" size="0.045" fromto="0.01 0 0 0.01 0 -0.15"/>
              <geom name="right_linkage_brace_collision" class="collision" size="0.03" fromto="0.01 0 -0.2 0.01 0 -0.28"/>
              <body name="right_ankle_pitch_link" pos="0 9.4445e-05 -0.30001">
                <inertial pos="-0.007269 0 0.011137" quat="0.603053 0.369225 0.369225 0.603053" mass="0.074" diaginertia="1.89e-05 1.40805e-05 6.9195e-06"/>
                <joint name="right_ankle_pitch_joint" axis="0 1 0" range="-0.87267 0.5236" armature="@A:right_ankle_pitch_joint@"/>
                <body name="right_ankle_roll_link" pos="0 0 -0.017558">
                  <site name="right_foot" rgba="1 0 0 1" pos="0.04 0 -0.037"/>
                  <inertial pos="0.026505 0 -0.016425" quat="0.000481092 0.728482 0.000618967 0.685065" mass="0.608" diaginertia="0.00167218 0.0016161 0.000217621"/>
                  <joint name="right_ankle_roll_joint" axis="1 0 0" range="-0.2618 0.2618" armature="@A:right_ankle_roll_joint@"/>
                  <geom name="right_foot1_collision" class="foot_capsule" fromto="0.1 -0.026 -0.025 0.05 -0.026 -0.025"/>
                  <geom name="right_foot2_collision" class="foot_capsule" fromto="-0.044 -0.018 -0.025 0.123 -0.018 -0.025"/>
                  <geom name="right_foot3_collision" class="foot_capsule" fromto="-0.052 -0.01 -0.025 0.13 -0.01 -0.025"/>
                  <geom name="right_foot4_collision" class="foot_capsule" fromto="-0.054 0 -0.025 0.132 0 -0.025"/>
                  <geom name="right_foot5_collision" class="foot_capsule" fromto="-0.052 0.01 -0.025 0.13 0.01 -0.025"/>
                  <geom name="right_foot6_collision" class="foot_capsule" fromto="-0.044 0.018 -0.025 0.123 0.018 -0.025"/>
                  <geom name="right_foot7_collision" class="foot_capsule" fromto="0.1 0.026 -0.025 0.05 0.026 -0.025"/>
                </body>
              </body>
            </body>
          </body>
        </body>
      </body>
      <body name="waist_yaw_link">
        <inertial pos="0.003494 0.000233 0.018034" quat="0.289697 0.591001 -0.337795 0.672821" mass="0.214" diaginertia="0.000163531 0.000107714 0.000102205"/>
        <joint name="waist_yaw_joint" axis="0 0 1" range="-2.618 2.618" armature="@A:waist_yaw_joint@"/>
        <body name="waist_roll_link" pos="-0.0039635 0 0.044">
          <inertial pos="0 2.3e-05 0" quat="0.5 0.5 -0.5 0.5" mass="0.086" diaginertia="8.245e-06 7.079e-06 6.339e-06"/>
          <joint name="waist_roll_joint" axis="1 0 0" range="-0.52 0.52" armature="@A:waist_roll_joint@"/>
          <body name="torso_link">
            <inertial pos="0.00203158 0.000339683 0.184568" quat="0.999803 -6.03319e-05 0.0198256 0.00131986" mass="7.818" diaginertia="0.121847 0.109825 0.0273735"/>
            <joint name="waist_pitch_joint" axis="0 1 0" range="-0.52 0.52" armature="@A:waist_pitch_joint@"/>
            <geom name="torso_collision" class="collision" size="0.09" fromto="0.01 0 0.08 0.01 0 0.2"/>
            <geom name="head_collision" class="collision" type="sphere" size="0.06" pos="0 0 .43"/>
            <site name="imu_in_torso" size="0.01" pos="-0.03959 -0.00224 0.14792"/>
            <body name="left_shoulder_pitch_link" pos="0.0039563 0.10022 0.24778" quat="0.990264 0.139201 1.38722e-05 -9.86868e-05">
              <inertial pos="0 0.035892 -0.011628" quat="0.654152 0.0130458 -0.326267 0.68225" mass="0.718" diaginertia="0.000465864 0.000432842 0.000406394"/>
              <joint name="left_shoulder_pitch_joint" axis="0 1 0" range="-3.0892 2.6704" armature="@A:left_shoulder_pitch_joint@"/>
              <body name="left_shoulder_roll_link" pos="0 0.038 -0.013831" quat="0.990268 -0.139172 0 0">
                <inertial pos="-0.000227 0.00727 -0.063243" quat="0.701256 -0.0196223 -0.00710317 0.712604" mass="0.643" diaginertia="0.000691311 0.000618011 0.000388977"/>
                <joint name="left_shoulder_roll_joint" axis="1 0 0" range="-1.5882 2.2515" armature="@A:left_shoulder_roll_joint@"/>
                <body name="left_shoulder_yaw_link" pos="0 0.00624 -0.1032">
                  <inertial pos="0.010773 -0.002949 -0.072009" quat="0.716879 -0.0964829 -0.0679942 0.687134" mass="0.734" diaginertia="0.00106187 0.00103217 0.000400661"/>
                  <joint name="left_shoulder_yaw_joint" axis="0 0 1" range="-2.618 2.618" armature="@A:left_shoulder_yaw_joint@"/>
                  <geom name="left_shoulder_yaw_collision" class="collision" size="0.035" fromto="0 0 -0.08 0 0 0.05"/>
                  <body name="left_elbow_link" pos="0.015783 0 -0.080518">
                    <inertial pos="0.064956 0.004454 -0.010062" quat="0.541765 0.636132 0.388821 0.388129" mass="0.6" diaginertia="0.000443035 0.000421612 0.000259353"/>
                    <joint name="left_elbow_joint" axis="0 1 0" range="-1.0472 2.0944" armature="@A:left_elbow_joint@"/>
                    <geom name="left_elbow_yaw_collision" class="collision" size="0.035" fromto="-0.01 0 -0.01 0.08 0 -0.01"/>
                    <body name="left_wrist_roll_link" pos="0.1 0.00188791 -0.01">
                      <inertial pos="0.0171394 0.000537591 4.8864e-07" quat="0.575338 0.411667 -0.574906 0.411094" mass="0.085445" diaginertia="5.48211e-05 4.96646e-05 3.57798e-05"/>
                      <joint name="left_wrist_roll_joint" axis="1 0 0" range="-1.97222 1.97222" armature="@A:left_wrist_roll_joint@"/>
                      <body name="left_wrist_pitch_link" pos="0.038 0 0">
                        <inertial pos="0.0229999 -0.00111685 -0.00111658" quat="0.249998 0.661363 0.293036 0.643608" mass="0.48405" diaginertia="0.000430353 0.000429873 0.000164648"/>
                        <joint name="left_wrist_pitch_joint" axis="0 1 0" range="-1.61443 1.61443" armature="@A:left_wrist_pitch_joint@"/>
                        <geom name="left_wrist_collision" class="collision" size="0.035" fromto="-0.01 0 0 0.06 0 0"/>
                        <body name="left_wrist_yaw_link" pos="0.046 0 0">
                          <inertial pos="0.0708244 0.000191745 0.00161742" quat="0.510571 0.526295 0.468078 0.493188" mass="0.254576" diaginertia="0.000646113 0.000559993 0.000147566"/>
                          <joint name="left_wrist_yaw_joint" axis="0 0 1" range="-1.61443 1.61443" armature="@A:left_wrist_yaw_joint@"/>
                          <site name="left_palm" pos="0.08 0 0" size="0.01"/>
                          <geom name="left_hand_collision" class="collision" size="0.035" fromto="0.07 0 0 0.15 -0.02 0"/>
                        </body>
                      </body>
                    </body>
                  </body>
                </body>
              </body>
            </body>
            <body name="right_shoulder_pitch_link" pos="0.0039563 -0.10021 0.24778" quat="0.990264 -0.139201 1.38722e-05 9.86868e-05">
              <inertial pos="0 -0.035892 -0.011628" quat="0.68225 -0.326267 0.0130458 0.654152" mass="0.718" diaginertia="0.000465864 0.000432842 0.000406394"/>
              <joint name="right_shoulder_pitch_joint" axis="0 1 0" range="-3.0892 2.6704" armature="@A:right_shoulder_pitch_joint@"/>
              <body name="right_shoulder_roll_link" pos="0 -0.038 -0.013831" quat="0.990268 0.139172 0 0">
                <inertial pos="-0.000227 -0.00727 -0.063243" quat="0.712604 -0.00710317 -0.0196223 0.701256" mass="0.643" diaginertia="0.000691311 0.000618011 0.000388977"/>
                <joint name="right_shoulder_roll_joint" axis="1 0 0" range="-2.2515 1.5882" armature="@A:right_shoulder_roll_joint@"/>
                <body name="right_shoulder_yaw_link" pos="0 -0.00624 -0.1032">
                  <inertial pos="0.010773 0.002949 -0.072009" quat="0.687134 -0.0679942 -0.0964829 0.716879" mass="0.734" diaginertia="0.00106187 0.00103217 0.000400661"/>
                  <joint name="right_shoulder_yaw_joint" axis="0 0 1" range="-2.618 2.618" armature="@A:right_shoulder_yaw_joint@"/>
                  <geom name="right_shoulder_yaw_collision" class="collision" size="0.035" fromto="0 0 -0.08 0 0 0.05"/>
                  <body name="right_elbow_link" pos="0.015783 0 -0.080518">
                    <inertial pos="0.064956 -0.004454 -0.010062" quat="0.388129 0.388821 0.636132 0.541765" mass="0.6" diaginertia="0.000443035 0.000421612 0.000259353"/>
                    <joint name="right_elbow_joint" axis="0 1 0" range="-1.0472 2.0944" armature="@A:right_elbow_joint@"/>
                    <geom name="right_elbow_yaw_collision" class="collision" size="0.035" fromto="-0.01 0 -0.01 0.08 0 -0.01"/>
                    <body name="right_wrist_roll_link" pos="0.1 -0.00188791 -0.01">
                      <inertial pos="0.0171394 -0.000537591 4.8864e-07" quat="0.411667 0.575338 -0.411094 0.574906" mass="0.085445" diaginertia="5.48211e-05 4.96646e-05 3.57798e-05"/>
                      <joint name="right_wrist_roll_joint" axis="1 0 0" range="-1.97222 1.97222" armature="@A:right_wrist_roll_joint@"/>
                      <body name="right_wrist_pitch_link" pos="0.038 0 0">
                        <inertial pos="0.0229999 0.00111685 -0.00111658" quat="0.643608 0.293036 0.661363 0.249998" mass="0.48405" diaginertia="0.000430353 0.000429873 0.000164648"/>
                        <joint name="right_wrist_pitch_joint" axis="0 1 0" range="-1.61443 1.61443" armature="@A:right_wrist_pitch_joint@"/>
                        <geom name="right_wrist_collision" class="collision" size="0.035" fromto="-0.01 0 0 0.06 0 0"/>
                        <body name="right_wrist_yaw_link" pos="0.046 0 0">
                          <inertial pos="0.0708244 -0.000191745 0.00161742" quat="0.493188 0.468078 0.526295 0.510571" mass="0.254576" diaginertia="0.000646113 0.000559993 0.000147566"/>
                          <joint name="right_wrist_yaw_joint" axis="0 0 1" range="-1.61443 1.61443" armature="@A:right_wrist_yaw_joint@"/>
                          <site name="right_palm" pos="0.08 0 0" size="0.01"/>
                          <geom name="right_hand_collision" class="collision" size="0.035" fromto="0.07 0 0 0.15 0.02 0"/>
                        </body>
                      </body>
                    </body>
                  </body>
                </body>
              </body>
            </body>
          </body>
        </body>
      </body>
    </body>`;

const G1_DEFAULT = `
    <default class="g1">
      <default class="collision">
        <geom group="0" rgba="@BODY@" type="capsule" contype="1" conaffinity="1" condim="1"/>
        <default class="foot_capsule">
          <geom type="capsule" size="0.01" condim="3" priority="1" friction="0.6" rgba="@FOOT@"/>
        </default>
      </default>
      <site group="5" rgba="1 0 0 1"/>
    </default>`;

const G1_CONTACT = `
    <exclude body1="left_elbow_link" body2="left_wrist_pitch_link"/>
    <exclude body1="right_elbow_link" body2="right_wrist_pitch_link"/>
    <exclude body1="@ROOT@" body2="right_hip_roll_link"/>
    <exclude body1="@ROOT@" body2="left_hip_roll_link"/>`;

const G1_TENDON = `
    <fixed limited="true" range="-1e2 0.13708">
      <joint joint="left_ankle_roll_joint" coef="-0.2618"/>
      <joint joint="left_ankle_pitch_joint" coef="0.2618"/>
    </fixed>
    <fixed limited="true" range="-1e2 0.13708">
      <joint joint="left_ankle_roll_joint" coef="0.2618"/>
      <joint joint="left_ankle_pitch_joint" coef="0.2618"/>
    </fixed>
    <fixed limited="true" range="-1e2 0.22846">
      <joint joint="left_ankle_roll_joint" coef="-0.14967"/>
      <joint joint="left_ankle_pitch_joint" coef="-0.2618"/>
    </fixed>
    <fixed limited="true" range="-1e2 0.22846">
      <joint joint="left_ankle_roll_joint" coef="0.14967"/>
      <joint joint="left_ankle_pitch_joint" coef="-0.2618"/>
    </fixed>
    <fixed limited="true" range="-1e2 0.13708">
      <joint joint="right_ankle_roll_joint" coef="-0.2618"/>
      <joint joint="right_ankle_pitch_joint" coef="0.2618"/>
    </fixed>
    <fixed limited="true" range="-1e2 0.13708">
      <joint joint="right_ankle_roll_joint" coef="0.2618"/>
      <joint joint="right_ankle_pitch_joint" coef="0.2618"/>
    </fixed>
    <fixed limited="true" range="-1e2 0.22846">
      <joint joint="right_ankle_roll_joint" coef="-0.14967"/>
      <joint joint="right_ankle_pitch_joint" coef="-0.2618"/>
    </fixed>
    <fixed limited="true" range="-1e2 0.22846">
      <joint joint="right_ankle_roll_joint" coef="0.14967"/>
      <joint joint="right_ankle_pitch_joint" coef="-0.2618"/>
    </fixed>`;

/** The humanoid as MJCF pieces, for composing into a scene. */
export interface HumanoidFragments {
  /** For inside `<default>`. */
  defaults: string;
  /** For inside `<worldbody>`: the robot, and the fixed `paya_down` site its gravity sensor looks at. */
  body: string;
  actuators: string;
  sensors: string;
  contact: string;
  tendon: string;
  /** The standing pose: `qpos` (root position and orientation, then the joints) and `ctrl` (each motor's target). */
  stand: { qpos: number[]; ctrl: number[] };
}

/** The humanoid's MJCF pieces, standing at `pose` (feet on z = 0, facing +x rotated by yaw). */
export function humanoidFragments(id: HumanoidId, pose: Pose = { x: 0, y: 0, yaw: 0 }): HumanoidFragments {
  if (id !== "g1") throw new Error(`There's no humanoid called ${JSON.stringify(id)}.`);
  // Rounded, as compile.ts does, so a last-bit difference in Math.cos / Math.sin between browsers can't reach the model.
  const quat = [Math.cos(pose.yaw / 2), 0, 0, Math.sin(pose.yaw / 2)].map((v) => Number(v.toFixed(9)));
  // Unitree's description stands the pelvis at 0.793 m with straight legs; the keyframe bends the knees and lowers it.
  const body = G1_BODY.replace(/@ROOT@/g, ROBOT_BODY)
    .replace("@POS@", [pose.x, pose.y, 0.793].map(num).join(" "))
    .replace("@QUAT@", quat.map(num).join(" "))
    .replace(/@A:([a-z_]+)@/g, (_, j: string) => num(g1Motor(j as G1Joint).armature))
    // Joint limits: radians in the source, degrees here.
    .replace(/(<joint [^>]*range=")([^"]+)(")/g, (_, a: string, r: string, b: string) => a + r.split(" ").map((x) => num((Number(x) * 180) / Math.PI)).join(" ") + b);
  const down = `
    <site name="paya_down" pos="0 0 0" zaxis="0 0 -1" size="0.001" group="5"/>`;
  const actuators = G1_JOINTS.map((j) => {
    const m = g1Motor(j);
    // mjlab's servo: force = stiffness * (target - angle) - damping * speed, capped at the torque limit; targets aren't clamped.
    return `
    <position name="${j}" joint="${j}" kp="${num(m.stiffness)}" kv="${num(m.damping)}" forcerange="${num(-m.effort)} ${num(m.effort)}" ctrllimited="false" inheritrange="0"/>`;
  }).join("");
  const sensors = `
    <gyro name="imu_ang_vel" site="imu_in_pelvis"/>
    <velocimeter name="imu_lin_vel" site="imu_in_pelvis"/>
    <framezaxis name="projected_gravity" objtype="site" objname="paya_down" reftype="site" refname="imu_in_pelvis"/>`;
  const angles = g1StandAngles();
  return {
    defaults: G1_DEFAULT.replace("@BODY@", BODY_RGBA).replace("@FOOT@", FOOT_RGBA),
    body: down + body,
    actuators,
    sensors,
    contact: G1_CONTACT.replace(/@ROOT@/g, ROBOT_BODY),
    tendon: G1_TENDON,
    stand: { qpos: [pose.x, pose.y, G1_STAND.height, ...quat, ...angles], ctrl: angles },
  };
}

export interface HumanoidCompileOptions {
  pose?: Pose;
  modelName?: string;
  /** Add a ground plane and a light. Default true. */
  floor?: boolean;
  /**
   * Extra MJCF inside `<worldbody>` (an environment's props). Trusted. It
   * must not add joints: the standing keyframe covers the humanoid only.
   */
  world?: string;
}

/** A complete MuJoCo model of the humanoid, standing (its `paya_start` keyframe). */
export function compileHumanoid(id: HumanoidId, options: HumanoidCompileOptions = {}): string {
  const fr = humanoidFragments(id, options.pose);
  const floor =
    options.floor === false
      ? ""
      : `
    <light pos="0 0 4" dir="0 0 -1"/>
    <geom name="floor" type="plane" size="0 0 0.1" rgba="0.9 0.92 0.94 1"/>`;
  return `<mujoco model="${xmlAttr(options.modelName ?? "G1 humanoid")}">
  <option timestep="${num(G1_TIMESTEP)}" gravity="0 0 -9.81" integrator="implicitfast" iterations="10" ls_iterations="20"/>
  <default>${fr.defaults}
  </default>
  <worldbody>${floor}${options.world ?? ""}${fr.body}
  </worldbody>
  <contact>${fr.contact}
  </contact>
  <tendon>${fr.tendon}
  </tendon>
  <actuator>${fr.actuators}
  </actuator>
  <sensor>${fr.sensors}
  </sensor>
  <keyframe>
    <key name="${PAYA_START_KEY}" qpos="${fr.stand.qpos.map(num).join(" ")}" ctrl="${fr.stand.ctrl.map(num).join(" ")}"/>
  </keyframe>
</mujoco>
`;
}
