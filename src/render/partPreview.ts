/**
 * A small 3D view of one part, for the ingredient card editor (A9): turn it
 * by dragging, tap it to find a point on its surface (where an attachment
 * point goes), and see the attachment points as dots.
 *
 * It draws only when something changes (no animation loop), and `dispose()`
 * gives its WebGL context back, so opening the editor costs nothing once it
 * closes. Coordinates in and out are the part's own (MuJoCo, z-up, metres).
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GeomType, type Sim } from "../physics/engine";
import { geometryFor } from "./renderer";

export type V3 = [number, number, number];
export interface SurfacePick {
  pos: V3;
  /** The surface's outward direction there. */
  normal: V3;
}

export interface PreviewColors {
  background: string;
  marker: string;
  selected: string;
}

/** Most a pointer may move (CSS px) between down and up and still count as a tap, not a turn. */
const TAP_SLOP = 8;
const TAP_MS = 700;

export class PartPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.001, 100);
  private readonly controls: OrbitControls;
  /** MuJoCo's frame (z-up) inside Three's (y-up). */
  private readonly world = new THREE.Group();
  private readonly parts = new THREE.Group();
  private readonly markers = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private size = 0.1;
  private readonly resizer: ResizeObserver;
  private down: { x: number; y: number; t: number; id: number } | null = null;
  private disposed = false;
  /** Called when the part is tapped (null: the tap missed it). */
  onTap: ((hit: SurfacePick | null) => void) | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly colors: PreviewColors,
  ) {
    // Throws when the browser has no WebGL: the editor then works without the preview.
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const canvas = this.renderer.domElement;
    canvas.classList.add("part-preview-canvas");
    container.appendChild(canvas);
    this.scene.background = new THREE.Color(colors.background);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(2, 4, 3);
    this.scene.add(sun);
    this.world.rotation.x = -Math.PI / 2;
    this.world.add(this.parts, this.markers);
    this.scene.add(this.world);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.enablePan = false;
    this.controls.addEventListener("change", () => this.render());

    // A tap is one finger down and up again in about the same place; a second finger (a pinch) cancels it.
    const pointers = new Set<number>();
    canvas.addEventListener("pointerdown", (e) => {
      pointers.add(e.pointerId);
      this.down = pointers.size === 1 && e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null;
    });
    const lift = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (e.type === "pointercancel") this.down = null;
    };
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("pointerup", (e) => {
      lift(e);
      const d = this.down;
      this.down = null;
      if (!d || d.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP || performance.now() - d.t > TAP_MS) return;
      this.onTap?.(this.pick(e.clientX, e.clientY));
    });

    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(container);
    this.resize();
  }

  /** Show the part in `sim` (its geoms at their current poses). Keeps the view unless `frame`. */
  show(sim: Sim, frame = true): void {
    this.clear(this.parts);
    const pos = sim.data.geom_xpos;
    const rot = sim.data.geom_xmat;
    sim.geoms().forEach((g, i) => {
      if (g.rgba[3] === 0 || g.type === GeomType.PLANE) return;
      const geometry = geometryFor(g, sim);
      if (!geometry) return;
      const see = g.rgba[3] < 1;
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(g.rgba[0], g.rgba[1], g.rgba[2]),
        transparent: see,
        opacity: g.rgba[3],
        depthWrite: !see,
        roughness: 0.6,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.matrixAutoUpdate = false;
      const r = 9 * i;
      const p = 3 * i;
      mesh.matrix.set(rot[r]!, rot[r + 1]!, rot[r + 2]!, pos[p]!, rot[r + 3]!, rot[r + 4]!, rot[r + 5]!, pos[p + 1]!, rot[r + 6]!, rot[r + 7]!, rot[r + 8]!, pos[p + 2]!, 0, 0, 0, 1);
      // See-through shapes (the simpler collision shape) are shown, but taps go through them to the part.
      mesh.userData.pickable = !see;
      this.parts.add(mesh);
    });
    this.world.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.parts);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    this.size = Math.max(sphere.radius, 0.005);
    if (frame) {
      this.controls.target.copy(sphere.center);
      const vfov = THREE.MathUtils.degToRad(this.camera.fov);
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
      const dist = this.size / Math.sin(Math.min(vfov, hfov) / 2);
      // From the front-right and above (MuJoCo +x front, +z up → Three x, y, -z).
      this.camera.position.copy(sphere.center).addScaledVector(new THREE.Vector3(1, 0.8, 1.2).normalize(), dist);
      this.camera.near = dist / 100;
      this.camera.far = dist * 10;
      this.camera.updateProjectionMatrix();
      this.controls.minDistance = this.size * 1.2;
      this.controls.maxDistance = dist * 4;
      this.controls.update();
    }
    this.render();
  }

  /** Draw the attachment points as dots; `selected` is drawn in the highlight colour. */
  setPoints(points: ReadonlyArray<{ pos: readonly number[] }>, selected = -1): void {
    this.clear(this.markers);
    const radius = this.size * 0.07;
    points.forEach((p, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(i === selected ? this.colors.selected : this.colors.marker), depthTest: false });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 8), mat);
      dot.renderOrder = 2;
      dot.position.set(p.pos[0]!, p.pos[1]!, p.pos[2]!);
      this.markers.add(dot);
    });
    this.render();
  }

  /** The point on the part under a screen position (client px), in the part's frame. */
  pick(clientX: number, clientY: number): SurfacePick | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets = this.parts.children.filter((c) => c.userData.pickable);
    const hit = this.raycaster.intersectObjects(targets, false)[0];
    if (!hit) return null;
    const pos = this.world.worldToLocal(hit.point.clone());
    let normal = new THREE.Vector3(0, 0, 1);
    if (hit.face) {
      // Face normal → world → the part's frame; face it towards the camera (meshes can be wound either way).
      normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (normal.dot(this.raycaster.ray.direction) > 0) normal.negate();
      const toLocal = new THREE.Matrix4().copy(this.world.matrixWorld).invert();
      normal.transformDirection(toLocal);
    }
    return { pos: [pos.x, pos.y, pos.z], normal: [normal.x, normal.y, normal.z] };
  }

  /** Where a point of the part shows on screen (client px), or null when it's off the view. For tests and hints. */
  screenPoint(p: readonly number[]): { x: number; y: number } | null {
    const v = this.world.localToWorld(new THREE.Vector3(p[0], p[1], p[2])).project(this.camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  }

  render(): void {
    if (!this.disposed) this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizer.disconnect();
    this.controls.dispose();
    this.clear(this.parts);
    this.clear(this.markers);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private clear(group: THREE.Group): void {
    for (const c of [...group.children]) {
      group.remove(c);
      if (c instanceof THREE.Mesh) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      }
    }
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }
}
