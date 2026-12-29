import { PerspectiveCamera } from "three";

const MIN_DISTANCE = 1.25;
const MAX_DISTANCE = 30;
const MAX_LATITUDE = 1.5;

/** Camera distance at which a unit sphere appears with `radius` as a fraction of the view height. */
export function distanceForRadius(radius: number, fovDegrees: number): number {
  const t = 0.5 / (radius * Math.tan((fovDegrees * Math.PI) / 360));
  return Math.sqrt(1 + t * t);
}

const damp = (from: number, to: number, rate: number, dt: number) =>
  to + (from - to) * Math.exp(-rate * dt);

/** Input-agnostic orbit controls: web pointers and native gestures both call rotate/zoom. */
export class OrbitCamera {
  readonly camera = new PerspectiveCamera(32, 1, 0.01, 200);
  private longitude = 0;
  private latitude = 0.35;
  private distance = 4;
  private targetDistance = 4;
  private spinLongitude = 0;
  private spinLatitude = 0;
  private shift = 0;
  private targetShift = 0;
  private turn: { longitude: number; latitude: number } | null = null;
  /** Radians per second of idle drift. */
  autoRotate = 0;

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Drag by pixels; speed scales so the ground stays roughly under the finger. */
  rotate(dx: number, dy: number, viewHeight: number): void {
    const surface = Math.max(this.distance - 1, 0.15);
    const k = (2 * surface * Math.tan((this.camera.fov * Math.PI) / 360)) / viewHeight;
    const step = Math.min(k, 0.008);
    this.turn = null;
    this.nudge(-dx * step, dy * step);
    this.spinLongitude = -dx * step * 30;
    this.spinLatitude = dy * step * 30;
  }

  /** Stops leftover momentum, e.g. when a new drag begins. */
  hold(): void {
    this.turn = null;
    this.spinLongitude = 0;
    this.spinLatitude = 0;
  }

  zoom(factor: number): void {
    this.targetDistance = Math.min(
      MAX_DISTANCE,
      Math.max(MIN_DISTANCE, 1 + (this.targetDistance - 1) * factor)
    );
  }

  /** `shift` moves the globe down by that fraction of the view height. */
  frame(distance: number, shift: number, immediate = false): void {
    this.targetDistance = distance;
    this.targetShift = shift;
    if (immediate) {
      this.distance = distance;
      this.shift = shift;
    }
  }

  lookFrom(longitude: number, latitude: number): void {
    this.longitude = longitude;
    this.latitude = latitude;
  }

  /** Glides to face a scene position. Any drag cancels it. */
  turnTo(x: number, y: number, z: number): void {
    const longitude = Math.atan2(-z, x);
    const delta = longitude - this.longitude;
    this.hold();
    this.turn = {
      longitude: this.longitude + Math.atan2(Math.sin(delta), Math.cos(delta)),
      latitude: Math.max(-1.2, Math.min(1.2, Math.asin(y / Math.hypot(x, y, z))))
    };
  }

  update(dt: number): void {
    if (this.turn) {
      this.longitude = damp(this.longitude, this.turn.longitude, 4, dt);
      this.latitude = damp(this.latitude, this.turn.latitude, 4, dt);
      if (Math.abs(this.longitude - this.turn.longitude) < 0.002) {
        this.turn = null;
      }
    }
    this.nudge(this.spinLongitude * dt + this.autoRotate * dt, this.spinLatitude * dt);
    this.spinLongitude = damp(this.spinLongitude, 0, 4, dt);
    this.spinLatitude = damp(this.spinLatitude, 0, 4, dt);
    this.distance = damp(this.distance, this.targetDistance, 4, dt);
    this.shift = damp(this.shift, this.targetShift, 4, dt);

    const { camera } = this;
    const c = Math.cos(this.latitude);
    camera.position.set(
      this.distance * c * Math.cos(this.longitude),
      this.distance * Math.sin(this.latitude),
      -this.distance * c * Math.sin(this.longitude)
    );
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    // Shift in clip space so the globe keeps its perspective when moved off-centre.
    camera.projectionMatrix.elements[9] += this.shift * 2;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  private nudge(dLongitude: number, dLatitude: number): void {
    this.longitude += dLongitude;
    this.latitude = Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, this.latitude + dLatitude));
  }
}
