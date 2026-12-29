import { EARTH_RADIUS_KM, MU_KM3_S2 } from "@repo/orbit";

/** Gravitational parameter in Earth radii^3 / s^2. */
export const MU_SCENE = MU_KM3_S2 / EARTH_RADIUS_KM ** 3;

export const EARTH_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPosW = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const EARTH_FRAGMENT = /* glsl */ `
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform float uReady;
uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec3 n = normalize(vNormalW);
  vec3 view = normalize(cameraPosition - vPosW);
  float sun = dot(n, uSun);
  float day = smoothstep(-0.12, 0.22, sun);

  vec3 land = texture2D(uDay, vUv).rgb;
  float ocean = smoothstep(0.02, 0.16, land.b - land.r);
  land = mix(land, land * vec3(0.6, 0.95, 1.55) + vec3(0.0, 0.035, 0.1), 0.6 + 0.25 * ocean);
  vec3 lit = land * (0.35 + 1.05 * max(sun, 0.0));
  float glint = pow(max(dot(reflect(-uSun, n), view), 0.0), 28.0) * ocean;
  lit += vec3(0.35, 0.6, 0.85) * glint * 0.5;

  vec3 lights = texture2D(uNight, vUv).rgb;
  vec3 dark = land * vec3(0.07, 0.11, 0.24) + vec3(0.006, 0.014, 0.04) + vec3(1.0, 0.74, 0.42) * smoothstep(0.12, 0.75, lights.r) * 1.25;

  vec3 color = mix(dark, lit, day);
  color = mix(vec3(0.02, 0.07, 0.2) * (0.3 + day), color, uReady);

  float rim = pow(1.0 - max(dot(n, view), 0.0), 2.6);
  color += vec3(0.25, 0.68, 1.0) * rim * (0.12 + 0.95 * smoothstep(-0.35, 0.5, sun));
  gl_FragColor = vec4(color, 1.0);
}`;

export const ATMOSPHERE_VERTEX = /* glsl */ `
varying vec3 vPosW;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPosW = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

/** Glow falls off with how far the line of sight passes above the surface. */
export const ATMOSPHERE_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
uniform float uThickness;
varying vec3 vPosW;
void main() {
  vec3 ray = normalize(vPosW - cameraPosition);
  vec3 closest = cameraPosition - ray * dot(cameraPosition, ray);
  float height = (length(closest) - 1.0) / uThickness;
  float glow = pow(clamp(1.0 - height, 0.0, 1.0), 3.2) * step(-0.02, height);
  float sun = smoothstep(-0.55, 0.6, dot(normalize(closest), uSun));
  gl_FragColor = vec4(vec3(0.16, 0.5, 1.0) * glow * (0.1 + 0.8 * sun), 1.0);
}`;

/**
 * Each vertex holds the last SGP4 state and its time. Between refreshes the shader
 * advances it with a third-order Taylor step under two-body gravity, so motion is
 * smooth and stays within metres of SGP4 for the second or so until the next one.
 */
export const DEBRIS_VERTEX = /* glsl */ `
attribute vec3 aVelocity;
attribute float aTime;
attribute float aKind;
attribute float aVisible;
uniform float uTime;
uniform float uSize;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float dt = uTime - aTime;
  float r2 = dot(position, position);
  float k = ${MU_SCENE.toExponential(8)} / (r2 * sqrt(r2));
  vec3 acc = -k * position;
  vec3 jerk = -k * (aVelocity - 3.0 * dot(position, aVelocity) / r2 * position);
  vec3 p = position + dt * (aVelocity + dt * (0.5 * acc + dt * jerk / 6.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float near = clamp(3.2 / -mv.z, 0.55, 2.6);
  gl_PointSize = aVisible * uSize * uPixelRatio * near * mix(1.0, 1.35, aKind);
  vColor = mix(vec3(1.0, 0.72, 0.38), vec3(0.72, 0.9, 1.0), aKind);
  vAlpha = clamp(0.45 + 0.4 * near, 0.0, 1.0);
  if (aVisible < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const DEBRIS_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.35, 0.6, d);
  float halo = pow(max(1.0 - d, 0.0), 2.0) * 0.45;
  float a = (core + halo) * vAlpha;
  if (a < 0.02) discard;
  gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.25), a);
}`;

export const MARKER_VERTEX = /* glsl */ `
uniform float uPixelRatio;
uniform float uSize;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize * uPixelRatio;
}`;

export const MARKER_FRAGMENT = /* glsl */ `
uniform float uSize;
uniform vec3 uColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * uSize;
  float ring = 1.0 - smoothstep(0.6, 1.4, abs(d - uSize * 0.4));
  float dot_ = 1.0 - smoothstep(2.2, 3.4, d);
  float a = max(ring, dot_);
  if (a < 0.02) discard;
  gl_FragColor = vec4(uColor, a);
}`;

export const ORBIT_VERTEX = /* glsl */ `
attribute float aPhase;
varying float vPhase;
void main() {
  vPhase = aPhase;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const ORBIT_FRAGMENT = /* glsl */ `
varying float vPhase;
void main() {
  gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.66), vec3(0.45, 0.72, 1.0), vPhase), mix(1.0, 0.35, vPhase));
}`;

export const STAR_VERTEX = /* glsl */ `
attribute float aSize;
uniform float uPixelRatio;
varying float vSize;
void main() {
  vSize = aSize;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
  gl_PointSize = aSize * uPixelRatio;
}`;

/** Small stars are soft dots; the few large ones are four-point sparkles. */
export const STAR_FRAGMENT = /* glsl */ `
varying float vSize;
void main() {
  vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
  float d = length(q);
  float soft = pow(max(1.0 - d, 0.0), 1.8);
  float spike = max(1.0 - d, 0.0) * (0.02 / (q.x * q.y + 0.02));
  float sparkle = step(9.0, vSize);
  float a = mix(soft * 0.8, spike, sparkle);
  if (a < 0.02) discard;
  gl_FragColor = vec4(mix(vec3(0.86, 0.92, 1.0), vec3(0.62, 0.6, 1.0), sparkle * d), a);
}`;
