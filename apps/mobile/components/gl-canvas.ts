import type { ExpoWebGLRenderingContext } from "expo-gl";

/** The parts of an HTML canvas that three.js touches, backed by an expo-gl context. */
export function canvasFor(gl: ExpoWebGLRenderingContext): HTMLCanvasElement {
  return {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    clientWidth: gl.drawingBufferWidth,
    clientHeight: gl.drawingBufferHeight,
    style: {},
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getContext: () => gl
  } as unknown as HTMLCanvasElement;
}
