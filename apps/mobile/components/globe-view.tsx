import { DebrisGlobe, distanceForRadius } from "@repo/globe";
import earthDay from "@repo/globe/assets/earth-day.jpg";
import earthNight from "@repo/globe/assets/earth-night.jpg";
import { createFilter, useViewer } from "@repo/store";
import { GLView } from "expo-gl";
import type { ExpoWebGLRenderingContext } from "expo-gl";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { PixelRatio, StyleSheet, View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import { simNow } from "@/lib/sim-time";

import { canvasFor } from "./gl-canvas";
import { loadTexture } from "./load-texture";

const TAP_RADIUS = 26;
const IDLE_SPIN = 0.02;

/** Native 3D globe. `active` pauses drawing while another tab is in front. */
export function GlobeView({ active }: Readonly<{ active: boolean }>) {
  const globeRef = useRef<DebrisGlobe | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const size = useRef({ width: 1, height: 1 });
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => () => cleanup.current?.(), []);

  const frame = (globe: DebrisGlobe) => {
    const { width, height } = size.current;
    const radius = Math.min(0.29, (0.4 * width) / height);
    globe.controls.frame(distanceForRadius(radius, globe.controls.camera.fov), 0.02, true);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    size.current = { width, height };
    if (globeRef.current) {
      globeRef.current.resize(width, height);
      frame(globeRef.current);
    }
  };

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    cleanup.current?.();
    // Layout may not have been reported yet, so measure from the drawing buffer itself.
    const pixelRatio = PixelRatio.get();
    const width = gl.drawingBufferWidth / pixelRatio;
    const height = gl.drawingBufferHeight / pixelRatio;
    size.current = { width, height };
    const globe = new DebrisGlobe({
      canvas: canvasFor(gl),
      context: gl,
      width,
      height,
      pixelRatio,
      partialUploads: false,
      budgetMs: 4
    });
    globeRef.current = globe;
    globe.faceTerminator(simNow());
    globe.controls.autoRotate = IDLE_SPIN;
    frame(globe);

    let disposed = false;
    void Promise.all([loadTexture(earthDay), loadTexture(earthNight)]).then(
      ([day, night]) => {
        if (!disposed) {
          globe.setTextures(day, night);
        }
      },
      () => {
        // The globe stays a plain blue sphere; the debris is still correct.
      }
    );

    const applyFilter = () => globe.debris?.setFilter(createFilter(useViewer.getState()));
    const showObjects = () => {
      const { objects, selected } = useViewer.getState();
      if (objects.length > 0) {
        globe.setObjects(objects, simNow());
        applyFilter();
        globe.select(selected, simNow());
      }
    };
    showObjects();
    const unsubscribe = useViewer.subscribe((state, previous) => {
      if (state.objects !== previous.objects) {
        showObjects();
      } else if (state.selected !== previous.selected) {
        globe.select(state.selected, simNow());
        globe.reveal(state.selected);
        globe.controls.autoRotate = state.selected < 0 ? IDLE_SPIN : 0;
      }
      if (
        state.scope !== previous.scope ||
        state.kinds !== previous.kinds ||
        state.watchlist !== previous.watchlist
      ) {
        applyFilter();
      }
    });

    let request = 0;
    let last = Date.now();
    const loop = () => {
      const now = Date.now();
      if (activeRef.current) {
        globe.render(simNow(), (now - last) / 1000);
        gl.endFrameEXP();
      }
      last = now;
      request = requestAnimationFrame(loop);
    };
    loop();

    cleanup.current = () => {
      disposed = true;
      cancelAnimationFrame(request);
      unsubscribe();
      globe.dispose();
      globeRef.current = null;
      cleanup.current = null;
    };
  }, []);

  const gesture = useMemo(() => {
    let previous = { x: 0, y: 0 };
    let scale = 1;
    const pan = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .onBegin(() => {
        previous = { x: 0, y: 0 };
        globeRef.current?.controls.hold();
      })
      .onUpdate((e) => {
        const { controls } = globeRef.current ?? {};
        if (controls) {
          controls.autoRotate = 0;
          controls.rotate(
            e.translationX - previous.x,
            e.translationY - previous.y,
            size.current.height
          );
        }
        previous = { x: e.translationX, y: e.translationY };
      });
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onBegin(() => {
        scale = 1;
      })
      .onUpdate((e) => {
        globeRef.current?.controls.zoom(scale / e.scale);
        scale = e.scale;
      });
    const tap = Gesture.Tap()
      .runOnJS(true)
      .onEnd((e) => {
        useViewer.getState().select(globeRef.current?.pick(e.x, e.y, TAP_RADIUS) ?? -1);
      });
    return Gesture.Race(tap, Gesture.Simultaneous(pan, pinch));
  }, []);

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={StyleSheet.absoluteFill}
        onLayout={onLayout}
        accessible
        accessibilityLabel="3D globe of space debris. Use search to select an object."
      >
        <GLView style={StyleSheet.absoluteFill} msaaSamples={4} onContextCreate={onContextCreate} />
      </View>
    </GestureDetector>
  );
}
