import { createSatrec, propagateAt } from "@repo/orbit";
import type { DebrisObject, SatRec } from "@repo/orbit";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  type Matrix4,
  Points,
  ShaderMaterial,
  Sphere,
  Vector3
} from "three";

import { toScene } from "./frame";
import { DEBRIS_FRAGMENT, DEBRIS_VERTEX, MU_SCENE } from "./shaders";

/** Beyond this gap the Taylor step is no longer trustworthy and every object is recomputed. */
const RESYNC_MS = 20_000;

const now = () => performance.now();

/** All objects as one point cloud, refreshed from SGP4 a slice at a time. */
export class DebrisField {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  readonly satrecs: SatRec[];
  /** Time origin of the shader clock; keeps float32 seconds precise. */
  private readonly originMs: number;
  private readonly position: BufferAttribute;
  private readonly velocity: BufferAttribute;
  private readonly time: BufferAttribute;
  private readonly visible: BufferAttribute;
  private readonly filter: Uint8Array;
  private readonly alive: Uint8Array;
  private cursor = 0;
  private timeMs: number;
  private readonly scratch = new Float32Array(3);

  constructor(
    readonly objects: readonly DebrisObject[],
    timeMs: number,
    pixelRatio: number,
    /** expo-gl only supports whole-buffer uploads. */
    private readonly partialUploads: boolean
  ) {
    const n = objects.length;
    this.originMs = timeMs;
    this.timeMs = timeMs;
    this.satrecs = objects.map(createSatrec);
    this.filter = new Uint8Array(n).fill(1);
    this.alive = new Uint8Array(n);
    this.position = new BufferAttribute(new Float32Array(n * 3), 3);
    this.velocity = new BufferAttribute(new Float32Array(n * 3), 3);
    this.time = new BufferAttribute(new Float32Array(n), 1);
    this.visible = new BufferAttribute(new Float32Array(n), 1);
    for (const attribute of [this.position, this.velocity, this.time]) {
      attribute.setUsage(DynamicDrawUsage);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("aVelocity", this.velocity);
    geometry.setAttribute("aTime", this.time);
    geometry.setAttribute("aVisible", this.visible);
    geometry.setAttribute(
      "aKind",
      new BufferAttribute(
        Float32Array.from(objects, (o) => (o.kind === "fragment" ? 0 : 1)),
        1
      )
    );
    geometry.boundingSphere = new Sphere(new Vector3(), 100);

    this.points = new Points(
      geometry,
      new ShaderMaterial({
        vertexShader: DEBRIS_VERTEX,
        fragmentShader: DEBRIS_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: 4.2 },
          uPixelRatio: { value: pixelRatio }
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending
      })
    );
    this.points.frustumCulled = false;
    this.refreshAll(timeMs);
  }

  /** Number of objects with a valid position that pass the current filter. */
  get visibleCount(): number {
    let count = 0;
    for (const v of this.visible.array) {
      count += v;
    }
    return count;
  }

  setFilter(accept: ((o: DebrisObject, index: number) => boolean) | null): void {
    this.objects.forEach((o, i) => {
      this.filter[i] = !accept || accept(o, i) ? 1 : 0;
      this.visible.array[i] = this.filter[i] & this.alive[i];
    });
    this.visible.needsUpdate = true;
  }

  /** False once the elements predict re-entry. */
  isAlive(index: number): boolean {
    return this.alive[index] === 1;
  }

  /** Moves the clock and spends up to `budgetMs` refreshing the stalest objects. */
  update(timeMs: number, budgetMs: number): void {
    const n = this.objects.length;
    if (Math.abs(timeMs - this.timeMs) > RESYNC_MS) {
      this.refreshAll(timeMs);
      return;
    }
    this.timeMs = timeMs;
    this.points.material.uniforms.uTime.value = (timeMs - this.originMs) / 1000;
    if (n === 0) {
      return;
    }
    const deadline = now() + budgetMs;
    // One pass per second at 60 fps is plenty; more would only burn battery.
    const quota = Math.ceil(n / 60);
    const start = this.cursor;
    let done = 0;
    while (done < quota && (done % 16 !== 0 || now() < deadline)) {
      this.refresh((start + done) % n, timeMs);
      done++;
    }
    this.cursor = (start + done) % n;
    this.upload(start, done);
  }

  /** Scene position of one object now, using the same step as the vertex shader. */
  positionOf(i: number, out: Float32Array | number[]): void {
    const p = this.position.array;
    const v = this.velocity.array;
    const j = i * 3;
    const dt = (this.timeMs - this.originMs) / 1000 - this.time.array[i];
    const r2 = p[j] ** 2 + p[j + 1] ** 2 + p[j + 2] ** 2;
    const k = MU_SCENE / (r2 * Math.sqrt(r2));
    const pv = (3 * (p[j] * v[j] + p[j + 1] * v[j + 1] + p[j + 2] * v[j + 2])) / r2;
    for (let a = 0; a < 3; a++) {
      const jerk = -k * (v[j + a] - pv * p[j + a]);
      out[a] = p[j + a] + dt * (v[j + a] + dt * (-0.5 * k * p[j + a] + (dt * jerk) / 6));
    }
  }

  /**
   * Nearest visible object to a point in normalised device coordinates, ignoring
   * anything behind the Earth. Returns -1 when nothing is within `radius` pixels.
   */
  pick(
    ndcX: number,
    ndcY: number,
    viewProjection: Matrix4,
    camera: Vector3,
    width: number,
    height: number,
    radius: number
  ): number {
    const m = viewProjection.elements;
    const s = this.scratch;
    let best = -1;
    let bestDistance = radius * radius;
    for (let i = 0; i < this.objects.length; i++) {
      if (this.visible.array[i] !== 1) {
        continue;
      }
      this.positionOf(i, s);
      const w = m[3] * s[0] + m[7] * s[1] + m[11] * s[2] + m[15];
      if (w <= 0) {
        continue;
      }
      const dx = (((m[0] * s[0] + m[4] * s[1] + m[8] * s[2] + m[12]) / w - ndcX) * width) / 2;
      const dy = (((m[1] * s[0] + m[5] * s[1] + m[9] * s[2] + m[13]) / w - ndcY) * height) / 2;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance && !occluded(camera, s)) {
        best = i;
        bestDistance = distance;
      }
    }
    return best;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }

  private refreshAll(timeMs: number): void {
    this.timeMs = timeMs;
    this.points.material.uniforms.uTime.value = (timeMs - this.originMs) / 1000;
    for (let i = 0; i < this.objects.length; i++) {
      this.refresh(i, timeMs);
    }
    this.cursor = 0;
    this.upload(0, this.objects.length);
  }

  private refresh(i: number, timeMs: number): void {
    const state = propagateAt(this.satrecs[i], this.objects[i].epochMs, timeMs);
    const alive = state ? 1 : 0;
    if (state) {
      toScene(state.position, this.position.array as Float32Array, i * 3);
      toScene(state.velocity, this.velocity.array as Float32Array, i * 3);
      this.time.array[i] = (timeMs - this.originMs) / 1000;
    }
    if (alive !== this.alive[i]) {
      this.alive[i] = alive;
      this.visible.array[i] = this.filter[i] & alive;
      this.visible.needsUpdate = true;
    }
  }

  private upload(start: number, count: number): void {
    const n = this.objects.length;
    for (const attribute of [this.position, this.velocity, this.time]) {
      if (this.partialUploads && count < n) {
        const size = attribute.itemSize;
        const head = Math.min(count, n - start);
        attribute.addUpdateRange(start * size, head * size);
        if (count > head) {
          attribute.addUpdateRange(0, (count - head) * size);
        }
      } else {
        attribute.clearUpdateRanges();
      }
      attribute.needsUpdate = true;
    }
  }
}

/** True when the unit sphere blocks the segment from `camera` to `p`. */
export function occluded(
  camera: { x: number; y: number; z: number },
  p: ArrayLike<number>
): boolean {
  const dx = p[0] - camera.x;
  const dy = p[1] - camera.y;
  const dz = p[2] - camera.z;
  const t = -(camera.x * dx + camera.y * dy + camera.z * dz) / (dx * dx + dy * dy + dz * dz);
  if (t <= 0 || t >= 1) {
    return false;
  }
  return Math.hypot(camera.x + t * dx, camera.y + t * dy, camera.z + t * dz) < 0.997;
}
