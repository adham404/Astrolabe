import { EARTH_E2, EARTH_RADIUS_KM } from "@repo/orbit";
import type { Vec3 } from "@repo/orbit";
import { BufferAttribute, SphereGeometry } from "three";

/**
 * The scene uses the inertial TEME frame that SGP4 outputs, in Earth radii.
 * Three.js is Y-up, so TEME (x, y, z) maps to scene (x, z, -y).
 * The Earth mesh is rotated about Y by sidereal time to line the ground up with it.
 */
export function toScene(p: Vec3, out: Float32Array | number[], offset = 0): void {
  out[offset] = p.x / EARTH_RADIUS_KM;
  out[offset + 1] = p.z / EARTH_RADIUS_KM;
  out[offset + 2] = -p.y / EARTH_RADIUS_KM;
}

/**
 * WGS-84 ellipsoid whose V coordinate is geodetic latitude, matching equirectangular
 * imagery. A plain sphere would put coastlines up to 21 km out of place.
 */
export function createEarthGeometry(widthSegments: number, heightSegments: number): SphereGeometry {
  const geometry = new SphereGeometry(1, widthSegments, heightSegments);
  const position = geometry.getAttribute("position") as BufferAttribute;
  // On the unit sphere the vertex position is also the geodetic surface normal.
  for (let i = 0; i < position.count; i++) {
    const nx = position.getX(i);
    const ny = position.getY(i);
    const nz = position.getZ(i);
    const n = 1 / Math.sqrt(1 - EARTH_E2 * ny * ny);
    position.setXYZ(i, n * nx, n * (1 - EARTH_E2) * ny, n * nz);
  }
  position.needsUpdate = true;
  geometry.computeBoundingSphere();
  return geometry;
}
