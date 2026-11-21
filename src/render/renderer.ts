/**
 * Draws any MuJoCo model with Three.js by mirroring its geoms.
 * MuJoCo is z-up; Three.js is y-up. We keep MuJoCo's frame inside a root
 * group rotated -90deg about X so all physics numbers can be used unchanged.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { FOLLOW_FAR, followShift, LOOK_AWAY, viewRadius } from "./follow";
import { GeomType, type GeomInfo, type Sim } from "../physics/engine";
import { meshGeometry } from "./meshGeometry";

const INFINITE_PLANE_HALF_SIZE = 25;
const GRID_CELL_METERS = 0.5;
const HIDDEN_GROUP_START = 3;
/** The floor colour our own scenes use (rgba="0.9 0.92 0.94 1"); only it follows the theme. */
const STOCK_FLOOR = [0.9, 0.92, 0.94];
const isStockFloor = (g: GeomInfo) => g.type === GeomType.PLANE && STOCK_FLOOR.every((v, i) => Math.abs(g.rgba[i]! - v) < 1e-3);

/** A tileable grid texture: one cell per tile, with a thin line on two edges. */
function makeGridTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#c9cfd8";
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, 0, 2, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function geometryFor(g: GeomInfo, sim: Sim): THREE.BufferGeometry | null {
  const [a, b, c] = g.size;
  switch (g.type) {
    case GeomType.PLANE: {
      const w = a > 0 ? 2 * a : 2 * INFINITE_PLANE_HALF_SIZE;
      const h = b > 0 ? 2 * b : 2 * INFINITE_PLANE_HALF_SIZE;
      return new THREE.PlaneGeometry(w, h);
    }
    case GeomType.SPHERE:
      return new THREE.SphereGeometry(a, 32, 16);
    case GeomType.ELLIPSOID: {
      const s = new THREE.SphereGeometry(1, 32, 16);
      s.scale(a, b, c);
      return s;
    }
    case GeomType.BOX:
      return new THREE.BoxGeometry(2 * a, 2 * b, 2 * c);
    case GeomType.CYLINDER: {
      // Three's cylinder runs along Y; MuJoCo's along local Z.
      const s = new THREE.CylinderGeometry(a, a, 2 * b, 32);
      s.rotateX(Math.PI / 2);
      return s;
    }
    case GeomType.CAPSULE: {
      const s = new THREE.CapsuleGeometry(a, 2 * b, 8, 24);
      s.rotateX(Math.PI / 2);
      return s;
    }
    case GeomType.MESH:
      return g.meshId >= 0 ? meshGeometry(sim.meshData(g.meshId)) : null;
    default:
      return null; // heightfields: not drawn yet
  }
}

/** How far (m) the robot must move between frames for the camera to follow it. */
const ROBOT_MOVING = 5e-4;

export class SceneRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private readonly world = new THREE.Group();
  private meshes: Array<{ index: number; mesh: THREE.Mesh }> = [];
  private readonly tmpMat = new THREE.Matrix4();
  private readonly raycaster = new THREE.Raycaster();
  private lowQuality = false;
  /** Theme colour for stock floors (null: the model's own colour). */
  private floorTint: THREE.Color | null = null;
  private floors: THREE.MeshStandardMaterial[] = [];
  /** Where the robot to keep in view is (MuJoCo coordinates), or null when there is none. */
  private followSource: (() => readonly [number, number, number] | null) | null = null;
  private followOn = true;
  /** Told whenever following turns on or off (e.g. to show "Find my robot"). */
  onFollowChange: ((following: boolean) => void) | null = null;
  private readonly tmpV = new THREE.Vector3();
  /**
   * Where the camera's target was last put by us (framing, following, Find my
   * robot). The person's own panning moves it away from here; OrbitControls
   * applies a pan inside its pointer handlers as well as in update(), with
   * or without damping, so we compare against this rather than per update.
   */
  private readonly anchor = new THREE.Vector3(0, 0.1, 0);
  /** Where the robot was (MuJoCo x, y) when last looked at: the camera only moves when the robot does. */
  private lastX = NaN;
  private lastY = NaN;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0xdde3ea);
    this.scene.fog = new THREE.Fog(0xdde3ea, 10, 30);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 100);
    this.camera.position.set(2.2, 1.6, 2.2);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.1, 0);
    this.controls.enableDamping = true;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa3b0, 1.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 6, 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    // Without a bias, flat faces (e.g. mesh hulls) shadow themselves in stripes.
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.01;
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -4;
    sc.right = sc.top = 4;
    this.scene.add(sun);

    this.world.rotation.x = -Math.PI / 2; // z-up -> y-up
    this.scene.add(this.world);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(container);
  }

  /** Sky and fog colour (any CSS colour Three.js understands, e.g. "#efe3cf"). */
  setBackground(color: string): void {
    const c = new THREE.Color();
    try {
      c.setStyle(color);
    } catch {
      return; // not a colour: keep the current one
    }
    this.scene.background = c;
    (this.scene.fog as THREE.Fog).color.copy(c);
  }

  backgroundHex(): string {
    const bg = this.scene.background;
    return bg instanceof THREE.Color ? `#${bg.getHexString()}` : "";
  }

  /** Colour for the stock grey floor (models' own floor colours are kept). */
  setFloorColor(color: string): void {
    const c = new THREE.Color();
    try {
      c.setStyle(color);
    } catch {
      return;
    }
    this.floorTint = c;
    for (const mat of this.floors) mat.color.copy(c);
  }

  floorHex(): string {
    const mat = this.floors[0];
    return mat ? `#${mat.color.getHexString()}` : "";
  }

  /** With reduced motion the camera stops when the finger does (no gliding). */
  setReducedMotion(reduce: boolean): void {
    this.controls.enableDamping = !reduce;
  }

  /** Rebuild meshes for a (new) model. */
  load(sim: Sim): void {
    for (const { mesh } of this.meshes) {
      this.world.remove(mesh);
      mesh.geometry.dispose();
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    this.meshes = [];
    this.floors = [];
    this.lastX = this.lastY = NaN; // a new model: its robot hasn't moved yet
    sim.geoms().forEach((g, index) => {
      // Skip invisible geoms and groups 3+ (hidden by default in MuJoCo's own
      // viewer; real-world models keep their collision geoms there).
      if (g.rgba[3] === 0 || g.group >= HIDDEN_GROUP_START) return;
      const geometry = geometryFor(g, sim);
      if (!geometry) return;
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(g.rgba[0], g.rgba[1], g.rgba[2]),
        transparent: g.rgba[3] < 1,
        opacity: g.rgba[3],
        roughness: g.type === GeomType.PLANE ? 0.95 : 0.55,
        metalness: 0.05,
        // Plane geoms are one-sided in MuJoCo; meshes from user files can
        // have inconsistent winding, so draw both faces to avoid holes.
        side: g.type === GeomType.MESH ? THREE.DoubleSide : THREE.FrontSide,
      });
      if (g.type === GeomType.PLANE && geometry instanceof THREE.PlaneGeometry) {
        const tex = makeGridTexture();
        const { width, height } = geometry.parameters;
        tex.repeat.set(width / GRID_CELL_METERS, height / GRID_CELL_METERS);
        material.map = tex;
      }
      if (isStockFloor(g)) {
        this.floors.push(material);
        if (this.floorTint) material.color.copy(this.floorTint);
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = g.type !== GeomType.PLANE;
      mesh.receiveShadow = true;
      this.world.add(mesh);
      this.meshes.push({ index, mesh });
    });
    this.sync(sim);
  }

  /** Copy geom poses from physics into the scene graph. */
  sync(sim: Sim): void {
    const pos = sim.data.geom_xpos;
    const mat = sim.data.geom_xmat; // row-major 3x3 per geom
    const m = this.tmpMat;
    for (const { index: i, mesh } of this.meshes) {
      const p = 3 * i;
      const r = 9 * i;
      m.set(
        mat[r]!, mat[r + 1]!, mat[r + 2]!, pos[p]!,
        mat[r + 3]!, mat[r + 4]!, mat[r + 5]!, pos[p + 1]!,
        mat[r + 6]!, mat[r + 7]!, mat[r + 8]!, pos[p + 2]!,
        0, 0, 0, 1,
      );
      mesh.matrix.copy(m);
    }
  }

  /**
   * The surface under a point on screen (client pixels): the nearest drawn
   * geom the line of sight hits, among those `include` accepts (by geom
   * index). Point and outward unit normal are in MuJoCo coordinates. Null if
   * it hits nothing (the sky).
   */
  pick(
    clientX: number,
    clientY: number,
    include: (geom: number) => boolean,
  ): { point: [number, number, number]; normal: [number, number, number]; geom: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const candidates = this.meshes.filter(({ index }) => include(index));
    this.world.updateMatrixWorld();
    const hit = this.raycaster.intersectObjects(
      candidates.map((c) => c.mesh),
      false,
    )[0];
    if (!hit) return null;
    const geom = candidates.find((c) => c.mesh === hit.object)!.index;
    // Face normal: object space -> Three world, facing the viewer (double-sided meshes).
    const n = (hit.face?.normal.clone() ?? new THREE.Vector3(0, 1, 0)).transformDirection(hit.object.matrixWorld);
    if (n.dot(this.raycaster.ray.direction) > 0) n.negate();
    // Three y-up (x, y, z) -> MuJoCo z-up (x, -z, y).
    return { point: [hit.point.x, -hit.point.z, hit.point.y], normal: [n.x, -n.z, n.y], geom };
  }

  /**
   * Where a point (MuJoCo coordinates) appears, in pixels from the top left
   * of the view, or null if it's behind the camera.
   */
  toScreen(p: readonly [number, number, number]): { x: number; y: number } | null {
    const v = new THREE.Vector3(p[0], p[2], -p[1]).project(this.camera);
    if (v.z > 1) return null;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
  }

  /**
   * Add an object drawn in MuJoCo's frame (x, y, z-up, metres), on top of
   * the model: cues and markers that aren't part of the physics. It stays
   * until removed, across model loads.
   */
  addOverlay(obj: THREE.Object3D): void {
    this.world.add(obj);
  }

  /**
   * The camera's "ahead" and "right" along the floor, as unit (x, y) vectors
   * in MuJoCo coordinates: for moving things relative to the view with keys.
   */
  floorAxes(): { ahead: [number, number]; right: [number, number] } {
    const dir = this.controls.target.clone().sub(this.camera.position);
    // Three (x, -, z) -> MuJoCo (x, -z). Looking straight down: use the camera's up instead.
    let ax = dir.x;
    let ay = -dir.z;
    if (Math.hypot(ax, ay) < 1e-6) {
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      ax = up.x;
      ay = -up.z;
    }
    const n = Math.hypot(ax, ay) || 1;
    return { ahead: [ax / n, ay / n], right: [ay / n, -ax / n] };
  }

  /** Number of geoms currently drawn. */
  get drawnCount(): number {
    return this.meshes.length;
  }

  /**
   * Keep a robot in view: `source` says where it is now (MuJoCo coordinates),
   * or null for scenes without one. The camera slides along the floor when the
   * robot nears the edge of the view (see follow.ts). Panning the view turns
   * following off; framing the scene or `findRobot()` turns it back on.
   */
  setFollowSource(source: (() => readonly [number, number, number] | null) | null): void {
    this.followSource = source;
    this.lastX = this.lastY = NaN;
  }

  /** Whether the camera is keeping the robot in view (false once the person pans away). */
  get following(): boolean {
    return this.followOn;
  }

  private setFollowing(on: boolean): void {
    if (on) this.anchor.copy(this.controls.target);
    if (on === this.followOn) return;
    this.followOn = on;
    this.onFollowChange?.(on);
  }

  /**
   * Finish any gliding pan or orbit now, so it can't move the view (and turn
   * following off) after the camera has been placed.
   */
  private settle(): void {
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = damping;
  }

  /** Centre the view on the robot (same angle and distance) and follow it again. */
  findRobot(): void {
    this.settle();
    const p = this.followSource?.();
    if (p) {
      // MuJoCo z-up (x, y, z) -> Three y-up (x, z, -y).
      const shift = this.tmpV.set(p[0], p[2], -p[1]).sub(this.controls.target);
      this.controls.target.add(shift);
      this.camera.position.add(shift);
      this.controls.update();
    }
    this.setFollowing(true);
  }

  /** Half the view's narrower side at the target, in metres. */
  private viewRadius(): number {
    const dist = this.camera.position.distanceTo(this.controls.target);
    return viewRadius(dist, THREE.MathUtils.degToRad(this.camera.fov), this.camera.aspect);
  }

  /**
   * Keep the robot in view, unless the person has moved the view somewhere
   * else (then stop following until they ask for it again).
   */
  private followRobot(p: readonly [number, number, number]): void {
    const target = this.controls.target;
    const radius = this.viewRadius();
    // A pinch drifts a little: only a real move counts as looking away.
    if (target.distanceTo(this.anchor) > LOOK_AWAY * radius) {
      this.setFollowing(false);
      return;
    }
    // Only a robot on the move pulls the view along: a resize, a rebuild or a
    // part settling doesn't move a view the person or the scene chose.
    const moved = Math.hypot(p[0] - this.lastX, p[1] - this.lastY);
    this.lastX = p[0];
    this.lastY = p[1];
    // NaN (first look at this robot) counts as not moving.
    if (!(moved >= ROBOT_MOVING)) return;
    this.camera.updateMatrixWorld();
    const seen = this.tmpV.set(p[0], p[2], -p[1]).project(this.camera);
    // Three (x, -, z) -> MuJoCo (x, -z) along the floor.
    const [dx, dy] = followShift({ x: seen.x, y: seen.y, behind: seen.z > 1 }, [p[0] - target.x, p[1] + target.z], undefined, FOLLOW_FAR * radius);
    if (dx === 0 && dy === 0) return;
    target.x += dx;
    target.z -= dy;
    this.anchor.x += dx;
    this.anchor.z -= dy;
    this.camera.position.x += dx;
    this.camera.position.z -= dy;
  }

  /** Point the camera at a model so the whole thing is in view. */
  frame(sim: Sim): void {
    const { center, extent } = sim.bounds();
    this.frameRegion(center, 0.6 * extent);
  }

  /**
   * Point the camera at a sphere (MuJoCo coordinates: x, y, z-up) so all of
   * it is in view. `from` is the direction to look from, also in MuJoCo
   * coordinates (default: front-right, above).
   */
  frameRegion(center: readonly [number, number, number], radius: number, from: readonly [number, number, number] = [1, -1, 0.75]): void {
    // MuJoCo z-up (x, y, z) -> Three y-up (x, z, -y).
    const target = new THREE.Vector3(center[0], center[2], -center[1]);
    // Fit the sphere in the narrower of the two fields of view, so tall
    // phone screens don't crop it sideways.
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const dist = Math.min(Math.max(radius / Math.sin(Math.min(vfov, hfov) / 2), 1.2), 30);
    const dir = new THREE.Vector3(from[0], from[2], -from[1]).normalize();
    this.settle();
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(dir, dist);
    this.camera.near = Math.max(0.005, dist / 500);
    this.camera.far = Math.max(100, dist * 20);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.setFollowing(true);
  }

  /**
   * Cheaper rendering for slow devices: no shadows, 1x pixel ratio.
   * Physics is unaffected; only visuals change.
   */
  setLowQuality(low: boolean): void {
    // Changing quality recompiles every material: don't do it for nothing.
    if (low === this.lowQuality) return;
    this.lowQuality = low;
    this.renderer.shadowMap.enabled = !low;
    this.renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio, 2));
    for (const { mesh } of this.meshes) {
      mesh.castShadow = !low && mesh.castShadow;
      (mesh.material as THREE.Material).needsUpdate = true;
    }
    this.resize();
  }

  /** The WebGL renderer's name (e.g. "ANGLE (… SwiftShader …)"), if the browser tells us. */
  get glRendererName(): string | null {
    const gl = this.renderer.getContext();
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name: unknown = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    return typeof name === "string" ? name : null;
  }

  get isLowQuality(): boolean {
    return this.lowQuality;
  }

  render(): void {
    this.controls.update();
    // Only panning moves the target (orbiting and zooming turn around it).
    const robot = this.followOn ? (this.followSource?.() ?? null) : null;
    if (robot) this.followRobot(robot);
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
