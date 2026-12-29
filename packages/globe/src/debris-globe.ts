import { sampleOrbit, siderealTime, sunDirection } from "@repo/orbit";
import type { DebrisObject } from "@repo/orbit";
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Line,
  Matrix4,
  Mesh,
  OneFactor,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector3,
  WebGLRenderer,
  ZeroFactor
} from "three";

import { DebrisField, occluded } from "./debris-field";
import { createEarthGeometry, toScene } from "./frame";
import { OrbitCamera } from "./orbit-camera";
import {
  ATMOSPHERE_FRAGMENT,
  ATMOSPHERE_VERTEX,
  EARTH_FRAGMENT,
  EARTH_VERTEX,
  MARKER_FRAGMENT,
  MARKER_VERTEX,
  ORBIT_FRAGMENT,
  ORBIT_VERTEX,
  STAR_FRAGMENT,
  STAR_VERTEX
} from "./shaders";

const ATMOSPHERE_THICKNESS = 0.14;
const ORBIT_STEPS = 256;
const STAR_COUNT = 900;

export interface GlobeOptions {
  canvas: HTMLCanvasElement;
  /** Supplied by expo-gl; browsers create their own. */
  context?: WebGL2RenderingContext;
  width: number;
  height: number;
  pixelRatio: number;
  partialUploads: boolean;
  /** CPU time per frame for orbit refreshes. */
  budgetMs: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  hidden: boolean;
}

/** The whole scene, independent of React and of the platform it draws on. */
export class DebrisGlobe {
  readonly controls = new OrbitCamera();
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly earth: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly sun = new Vector3(1, 0, 0);
  private readonly selectedMarker: Points<BufferGeometry, ShaderMaterial>;
  private readonly hoveredMarker: Points<BufferGeometry, ShaderMaterial>;
  private readonly viewProjection = new Matrix4();
  private readonly scratch = new Vector3();
  private readonly position = [0, 0, 0];
  private field: DebrisField | null = null;
  private orbit: Line<BufferGeometry, ShaderMaterial> | null = null;
  private orbitTimeMs = 0;
  private selected = -1;
  private hovered = -1;
  private width: number;
  private height: number;

  constructor(private readonly options: GlobeOptions) {
    const { canvas, context, width, height, pixelRatio } = options;
    this.width = width;
    this.height = height;
    this.renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(pixelRatio);

    this.earth = new Mesh(
      createEarthGeometry(128, 64),
      new ShaderMaterial({
        vertexShader: EARTH_VERTEX,
        fragmentShader: EARTH_FRAGMENT,
        uniforms: {
          uDay: { value: null },
          uNight: { value: null },
          uReady: { value: 0 },
          uSun: { value: this.sun }
        }
      })
    );
    const atmosphere = new Mesh(
      new SphereGeometry(1 + ATMOSPHERE_THICKNESS, 96, 48),
      new ShaderMaterial({
        vertexShader: ATMOSPHERE_VERTEX,
        fragmentShader: ATMOSPHERE_FRAGMENT,
        uniforms: { uSun: { value: this.sun }, uThickness: { value: ATMOSPHERE_THICKNESS } },
        side: BackSide,
        transparent: true,
        depthWrite: false,
        // Adds light without raising alpha, so the page behind the canvas shows through.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor
      })
    );
    this.selectedMarker = createMarker(26, [1, 0.86, 0.6], pixelRatio);
    this.hoveredMarker = createMarker(18, [1, 1, 1], pixelRatio);
    this.scene.add(
      createStars(pixelRatio),
      this.earth,
      atmosphere,
      this.selectedMarker,
      this.hoveredMarker
    );
    this.resize(width, height);
  }

  get debris(): DebrisField | null {
    return this.field;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.controls.resize(width, height);
  }

  setTextures(day: Texture, night: Texture): void {
    const { uniforms } = this.earth.material;
    uniforms.uDay.value = day;
    uniforms.uNight.value = night;
    uniforms.uReady.value = 1;
  }

  setObjects(objects: readonly DebrisObject[], timeMs: number): void {
    if (this.field) {
      this.scene.remove(this.field.points);
      this.field.dispose();
    }
    this.select(-1, timeMs);
    this.hovered = -1;
    this.field = new DebrisField(
      objects,
      timeMs,
      this.options.pixelRatio,
      this.options.partialUploads
    );
    this.scene.add(this.field.points);
  }

  /** Starts the camera where the day-night line is in view. */
  faceTerminator(timeMs: number): void {
    const sun = sunDirection(timeMs);
    this.controls.lookFrom(Math.atan2(sun.y, sun.x) + 0.7, 0.38);
  }

  select(index: number, timeMs: number): void {
    this.selected = index;
    if (this.orbit) {
      this.scene.remove(this.orbit);
      this.orbit.geometry.dispose();
      this.orbit.material.dispose();
      this.orbit = null;
    }
    if (index < 0 || !this.field) {
      return;
    }
    const samples = sampleOrbit(
      this.field.objects[index],
      this.field.satrecs[index],
      timeMs,
      ORBIT_STEPS
    );
    if (samples.length < 2) {
      return;
    }
    const positions = new Float32Array(samples.length * 3);
    samples.forEach((p, i) => {
      toScene(p, positions, i * 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute(
      "aPhase",
      new BufferAttribute(
        Float32Array.from(samples, (_, i) => i / (samples.length - 1)),
        1
      )
    );
    this.orbit = new Line(
      geometry,
      new ShaderMaterial({
        vertexShader: ORBIT_VERTEX,
        fragmentShader: ORBIT_FRAGMENT,
        transparent: true,
        depthWrite: false
      })
    );
    this.orbit.frustumCulled = false;
    this.orbitTimeMs = timeMs;
    this.scene.add(this.orbit);
  }

  /** Turns the globe so that an object behind the Earth comes into view. */
  reveal(index: number): void {
    if (this.field && this.screenPosition(index)?.hidden) {
      this.field.positionOf(index, this.position);
      this.controls.turnTo(this.position[0], this.position[1], this.position[2]);
    }
  }

  hover(index: number): void {
    this.hovered = index;
  }

  /** Object under a point given in CSS pixels / layout points, or -1. */
  pick(x: number, y: number, radius: number): number {
    if (!this.field) {
      return -1;
    }
    return this.field.pick(
      (x / this.width) * 2 - 1,
      1 - (y / this.height) * 2,
      this.viewProjection,
      this.controls.camera.position,
      this.width,
      this.height,
      radius
    );
  }

  screenPosition(index: number): ScreenPoint | null {
    if (!this.field || index < 0) {
      return null;
    }
    this.field.positionOf(index, this.position);
    this.scratch.fromArray(this.position).applyMatrix4(this.viewProjection);
    return {
      x: ((this.scratch.x + 1) / 2) * this.width,
      y: ((1 - this.scratch.y) / 2) * this.height,
      hidden: occluded(this.controls.camera.position, this.position)
    };
  }

  render(timeMs: number, dtSeconds: number): void {
    const sun = sunDirection(timeMs);
    this.sun.set(sun.x, sun.z, -sun.y);
    this.earth.rotation.y = siderealTime(timeMs);

    this.controls.update(Math.min(dtSeconds, 0.1));
    const { camera } = this.controls;
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    this.field?.update(timeMs, this.options.budgetMs);
    // The path drifts slowly (precession, drag), and jumps when the user scrubs time.
    if (this.selected >= 0 && Math.abs(timeMs - this.orbitTimeMs) > 60_000) {
      this.select(this.selected, timeMs);
    }
    this.placeMarker(this.selectedMarker, this.selected);
    this.placeMarker(this.hoveredMarker, this.hovered === this.selected ? -1 : this.hovered);
    this.renderer.render(this.scene, camera);
  }

  dispose(): void {
    this.field?.dispose();
    this.scene.traverse((node) => {
      if (node instanceof Mesh || node instanceof Points || node instanceof Line) {
        node.geometry.dispose();
        (node.material as ShaderMaterial).dispose();
      }
    });
    const { uDay, uNight } = this.earth.material.uniforms;
    (uDay.value as Texture | null)?.dispose();
    (uNight.value as Texture | null)?.dispose();
    this.renderer.dispose();
  }

  private placeMarker(marker: Points, index: number): void {
    marker.visible = index >= 0 && this.field !== null && this.field.isAlive(index);
    if (marker.visible && this.field) {
      this.field.positionOf(index, this.position);
      marker.position.fromArray(this.position);
    }
  }
}

function createMarker(size: number, color: [number, number, number], pixelRatio: number) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(3), 3));
  const marker = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: MARKER_VERTEX,
      fragmentShader: MARKER_FRAGMENT,
      uniforms: {
        uSize: { value: size },
        uColor: { value: new Vector3(...color) },
        uPixelRatio: { value: pixelRatio }
      },
      transparent: true,
      depthWrite: false
    })
  );
  marker.frustumCulled = false;
  marker.renderOrder = 2;
  marker.visible = false;
  return marker;
}

/** Decorative starfield from a fixed seed, so web and mobile show the same sky. */
function createStars(pixelRatio: number): Points {
  let seed = 1957;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const position = new Float32Array(STAR_COUNT * 3);
  const size = new Float32Array(STAR_COUNT);
  for (let i = 0; i < STAR_COUNT; i++) {
    const z = random() * 2 - 1;
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    position.set([r * Math.cos(a), z, r * Math.sin(a)], i * 3);
    const roll = random();
    size[i] = roll > 0.985 ? 16 + random() * 14 : 1.6 + roll ** 5 * 4.5;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aSize", new BufferAttribute(size, 1));
  const stars = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      uniforms: { uPixelRatio: { value: pixelRatio } },
      transparent: true,
      depthWrite: false
    })
  );
  stars.frustumCulled = false;
  stars.renderOrder = -1;
  return stars;
}
