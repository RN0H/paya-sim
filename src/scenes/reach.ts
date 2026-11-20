/**
 * A reaching arm: a 3-joint arm (base turn, shoulder, elbow) on a pedestal
 * whose hand goes wherever the user points: onto the floor, a block, or up
 * into the air with Lift (see src/app/reach.ts for the inverse kinematics
 * and src/app/reachInput.ts for the input). The "target" body is a mocap marker the app moves; the arm's
 * position actuators chase it. A few light blocks give the hand something to
 * push around.
 *
 * Collisions are kept to what matters: the hand touches only the blocks
 * (contype bit 2), and the blocks also touch the floor and pedestal (bit 1).
 * The links pass through everything, and the hand never drags on the floor,
 * so the inverse kinematics never fights a contact it didn't ask for.
 */

/** The arm's dimensions. The XML below is built from these, and the IK uses them. */
export const REACH_ARM = {
  /** Shoulder joint position (MuJoCo world, metres). The base turns about z through its x, y. */
  shoulder: [0, 0, 0.36] as const,
  /** Shoulder to elbow. */
  upper: 0.35,
  /** Elbow to the hand's centre. */
  fore: 0.3,
  /** The hand's radius. */
  handRadius: 0.035,
  /**
   * How far the hand's centre stays off a surface it's pointed at (so 1 cm
   * of air under it). Also the lowest it goes: low enough to push the blocks.
   */
  hover: 0.045,
  /** Most the hand can be lifted above the surface it's over. */
  maxLift: 0.5,
  /** Nearest the hand may come to the base's axis (keeps it clear of the pedestal). */
  minRadius: 0.24,
  /** Fraction of full stretch the arm may use (a fully straight arm has no elbow left to steer with). */
  maxStretch: 0.97,
} as const;

const A = REACH_ARM;
const SHOULDER_ABOVE_BASE = 0.06;
const BASE_Z = A.shoulder[2] - SHOULDER_ABOVE_BASE;

export const REACH_XML = /* xml */ `
<mujoco model="reaching arm">
  <option timestep="0.002" gravity="0 0 -9.81" integrator="implicitfast"/>
  <default>
    <!-- Arm links don't collide: only the hand and the blocks do. -->
    <geom contype="0" conaffinity="0"/>
    <default class="block">
      <geom type="box" size="0.035 0.035 0.035" mass="0.05" contype="3" conaffinity="3" friction="0.6 0.005 0.0001"/>
    </default>
  </default>
  <asset>
    <material name="steel" rgba="0.62 0.66 0.72 1"/>
    <material name="link" rgba="0.95 0.55 0.2 1"/>
    <material name="joint" rgba="0.2 0.22 0.28 1"/>
    <mesh name="pedestal" vertex="
      -0.14 -0.14 0   0.14 -0.14 0   0.14 0.14 0   -0.14 0.14 0
      -0.07 -0.07 ${BASE_Z} 0.07 -0.07 ${BASE_Z} 0.07 0.07 ${BASE_Z} -0.07 0.07 ${BASE_Z}"/>
  </asset>
  <worldbody>
    <light pos="0 0 4" dir="0 0 -1"/>
    <geom name="floor" type="plane" size="0 0 0.1" rgba="0.9 0.92 0.94 1" contype="1" conaffinity="1"/>
    <geom name="pedestal" type="mesh" mesh="pedestal" material="steel" contype="1" conaffinity="1"/>
    <body name="base" pos="0 0 ${BASE_Z}" gravcomp="1">
      <joint name="yaw" type="hinge" axis="0 0 1" damping="0.5" armature="0.02"/>
      <geom type="cylinder" size="0.07 0.02" pos="0 0 0.02" material="joint" mass="0.5"/>
      <body name="upper" pos="0 0 ${SHOULDER_ABOVE_BASE}" gravcomp="1">
        <joint name="shoulder" type="hinge" axis="0 1 0" damping="0.5" armature="0.02"/>
        <geom type="cylinder" size="0.045 0.035" euler="90 0 0" material="joint" mass="0.2"/>
        <geom type="capsule" fromto="0 0 0 ${A.upper} 0 0" size="0.03" material="link" mass="0.6"/>
        <body name="fore" pos="${A.upper} 0 0" gravcomp="1">
          <joint name="elbow" type="hinge" axis="0 1 0" damping="0.3" armature="0.01"/>
          <geom type="cylinder" size="0.04 0.03" euler="90 0 0" material="joint" mass="0.1"/>
          <geom type="capsule" fromto="0 0 0 ${A.fore} 0 0" size="0.025" material="link" mass="0.4"/>
          <body name="hand" pos="${A.fore} 0 0" gravcomp="1">
            <geom name="hand" type="sphere" size="${A.handRadius}" rgba="0.25 0.6 0.95 1" mass="0.1" contype="2" conaffinity="2"/>
          </body>
        </body>
      </body>
    </body>
    <!-- Where the hand is heading. Moved by the app; no physics. -->
    <!-- The app draws its ring on the floor, drop line and height cues (src/render/reachCues.ts). -->
    <body name="target" mocap="true" pos="0.45 0 ${A.hover}">
      <geom type="sphere" size="0.018" rgba="0.95 0.3 0.45 1"/>
    </body>
    <body name="block1" pos="0.4 0.25 0.035"><freejoint/><geom class="block" rgba="0.3 0.7 0.4 1"/></body>
    <body name="block2" pos="0.35 -0.3 0.035"><freejoint/><geom class="block" rgba="0.95 0.8 0.25 1"/></body>
    <body name="block3" pos="-0.4 0.1 0.035"><freejoint/><geom class="block" rgba="0.55 0.45 0.85 1"/></body>
  </worldbody>
  <actuator>
    <!-- The base turns freely (no cables to wind up), so its command has no range. -->
    <position name="yaw" joint="yaw" kp="60" kv="6" ctrllimited="false" forcerange="-10 10"/>
    <position name="shoulder" joint="shoulder" kp="60" kv="6" ctrlrange="-1.6 1.6" forcerange="-10 10"/>
    <position name="elbow" joint="elbow" kp="30" kv="1.6" ctrlrange="-2.8 2.8" forcerange="-5 5"/>
  </actuator>
</mujoco>
`;
