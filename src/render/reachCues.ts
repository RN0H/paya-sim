/**
 * Depth cues for the reaching arm's target. A dot floating in a 3D view on a
 * flat screen has no visible depth, so the target gets:
 *
 * - a ring on the floor right under it, solid when the hand can get there
 *   and broken (dashed) when it's out of reach;
 * - a drop line from the target down to that ring;
 * - while the lift is changing, a faint grid at the target's height;
 * - while out of reach, a faint outline of how far the arm can reach.
 *
 * Drawn in MuJoCo's frame through SceneRenderer.addOverlay. Colour comes from
 * a design token (set by the app), never a raw colour here.
 */
import * as THREE from "three";

export interface ReachCueState {
  /** The target (MuJoCo coordinates). */
  target: readonly [number, number, number];
  outOfReach: boolean;
  /** The lift changed recently: show the height grid. */
  lifting: boolean;
}

export interface ReachSphere {
  center: readonly [number, number, number];
  radius: number;
}

const RING_INNER = 0.035;
const RING_OUTER = 0.05;
const DASHES = 10;
const FLOOR_Z = 0.002; // just above the floor, so the ring isn't hidden in it
const GRID_SIZE = 0.6;
const GRID_CELLS = 12;

export class ReachCues {
  readonly group = new THREE.Group();
  private readonly solidRing: THREE.Mesh;
  private readonly dashedRing = new THREE.Group();
  private readonly line: THREE.Line;
  private readonly grid: THREE.LineSegments;
  private readonly dome: THREE.LineSegments;
  private readonly materials: Array<THREE.MeshBasicMaterial | THREE.LineBasicMaterial> = [];

  constructor(reach: ReachSphere) {
    const ringMat = this.track(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    this.solidRing = new THREE.Mesh(new THREE.RingGeometry(RING_INNER, RING_OUTER, 40), ringMat);
    const dash = (2 * Math.PI) / DASHES;
    for (let i = 0; i < DASHES; i++) {
      this.dashedRing.add(new THREE.Mesh(new THREE.RingGeometry(RING_INNER, RING_OUTER, 6, 1, i * dash, dash * 0.55), ringMat));
    }

    const lineGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(6), 3));
    this.line = new THREE.Line(lineGeo, this.track(new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8 })));

    // A square grid in the XY plane (MuJoCo's floor plane), centred on the target.
    const pts: number[] = [];
    const h = GRID_SIZE / 2;
    for (let i = 0; i <= GRID_CELLS; i++) {
      const t = -h + (i * GRID_SIZE) / GRID_CELLS;
      pts.push(-h, t, 0, h, t, 0, t, -h, 0, t, h, 0);
    }
    this.grid = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)),
      this.track(new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false })),
    );

    // How far the arm reaches: a light wireframe sphere around the shoulder.
    const sphere = new THREE.SphereGeometry(reach.radius, 16, 8);
    sphere.rotateX(Math.PI / 2); // poles on MuJoCo's z axis
    this.dome = new THREE.LineSegments(
      new THREE.WireframeGeometry(sphere),
      this.track(new THREE.LineBasicMaterial({ transparent: true, opacity: 0.12, depthWrite: false })),
    );
    sphere.dispose();
    this.dome.position.set(reach.center[0], reach.center[1], reach.center[2]);

    this.group.add(this.solidRing, this.dashedRing, this.line, this.grid, this.dome);
    this.group.visible = false;
  }

  /** The cue colour (any CSS colour Three.js reads; the app passes a design token's value). */
  setColor(color: string): void {
    for (const m of this.materials) m.color.set(color);
  }

  /** Show the cues for this state, or hide them all (null: not the reach scene). */
  update(state: ReachCueState | null): void {
    this.group.visible = state !== null;
    if (!state) return;
    const [x, y, z] = state.target;
    for (const ring of [this.solidRing, this.dashedRing]) ring.position.set(x, y, FLOOR_Z);
    this.solidRing.visible = !state.outOfReach;
    this.dashedRing.visible = state.outOfReach;
    const pos = this.line.geometry.getAttribute("position") as THREE.BufferAttribute;
    pos.setXYZ(0, x, y, z);
    pos.setXYZ(1, x, y, FLOOR_Z);
    pos.needsUpdate = true;
    this.line.geometry.computeBoundingSphere();
    this.grid.visible = state.lifting;
    this.grid.position.set(x, y, z);
    this.dome.visible = state.outOfReach;
  }

  private track<M extends THREE.MeshBasicMaterial | THREE.LineBasicMaterial>(m: M): M {
    this.materials.push(m);
    return m;
  }
}
