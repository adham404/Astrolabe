"use client";

import { DebrisGlobe, distanceForRadius } from "@repo/globe";
import earthDay from "@repo/globe/assets/earth-day.jpg";
import earthNight from "@repo/globe/assets/earth-night.jpg";
import { createFilter, useViewer } from "@repo/store";
import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import { TextureLoader } from "three";

export interface Hover {
  index: number;
  x: number;
  y: number;
}

interface Props {
  exploring: boolean;
  onHover: (hover: Hover | null) => void;
  onSelect: (index: number) => void;
  onUnsupported: () => void;
}

const CLICK_TOLERANCE = 5;
const IDLE_SPIN = 0.02;
const HOVER_INTERVAL_MS = 120;

function frameGlobe(globe: DebrisGlobe, el: HTMLElement, exploring: boolean, immediate: boolean) {
  const aspect = el.clientWidth / el.clientHeight;
  const { fov } = globe.controls.camera;
  if (exploring) {
    const narrow = aspect < 0.8;
    globe.controls.frame(
      distanceForRadius(Math.min(0.29, 0.36 * aspect), fov),
      narrow ? -0.06 : 0,
      immediate
    );
  } else {
    const radius = Math.min(0.52, 0.56 * aspect);
    globe.controls.frame(distanceForRadius(radius, fov), radius - 0.08, immediate);
  }
}

export function GlobeCanvas({ exploring, onHover, onSelect, onUnsupported }: Readonly<Props>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const globeRef = useRef<DebrisGlobe | null>(null);
  // Listeners are attached once, so they read the latest props through a ref.
  const latest = useRef({ exploring, onHover, onSelect, onUnsupported });
  useEffect(() => {
    latest.current = { exploring, onHover, onSelect, onUnsupported };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const simNow = () => Date.now() + useViewer.getState().offsetMs;
    let globe: DebrisGlobe;
    try {
      globe = new DebrisGlobe({
        canvas,
        width: canvas.clientWidth,
        height: canvas.clientHeight,
        pixelRatio: Math.min(window.devicePixelRatio, 2),
        partialUploads: true,
        budgetMs: 3
      });
    } catch {
      latest.current.onUnsupported();
      return;
    }
    globeRef.current = globe;
    globe.faceTerminator(simNow());
    frameGlobe(globe, canvas, latest.current.exploring, true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const idleSpin = calm ? 0 : IDLE_SPIN;
    globe.controls.autoRotate = idleSpin;

    const loader = new TextureLoader();
    void Promise.all([loader.loadAsync(earthDay.src), loader.loadAsync(earthNight.src)]).then(
      ([day, night]) => {
        day.anisotropy = 8;
        globe.setTextures(day, night);
      },
      () => {
        // The globe stays a plain blue sphere; the debris is still correct.
      }
    );

    const applyFilter = () => globe.debris?.setFilter(createFilter(useViewer.getState()));
    if (useViewer.getState().objects.length > 0) {
      globe.setObjects(useViewer.getState().objects, simNow());
      applyFilter();
    }
    const unsubscribe = useViewer.subscribe((state, previous) => {
      if (state.objects !== previous.objects) {
        globe.setObjects(state.objects, simNow());
        applyFilter();
        globe.select(state.selected, simNow());
      } else if (state.selected !== previous.selected) {
        globe.select(state.selected, simNow());
        globe.reveal(state.selected);
        if (state.selected >= 0) {
          globe.controls.autoRotate = 0;
        }
      }
      if (
        state.scope !== previous.scope ||
        state.kinds !== previous.kinds ||
        state.watchlist !== previous.watchlist
      ) {
        applyFilter();
      }
    });

    const observer = new ResizeObserver(() => {
      globe.resize(canvas.clientWidth, canvas.clientHeight);
      frameGlobe(globe, canvas, latest.current.exploring, true);
    });
    observer.observe(canvas);

    let resting: { x: number; y: number } | null = null;
    let lastPick = 0;
    const setHover = (index: number) => {
      globe.hover(index);
      const at = globe.screenPosition(index);
      latest.current.onHover(at ? { index, x: at.x, y: at.y } : null);
      canvas.style.cursor = index >= 0 ? "pointer" : "grab";
    };

    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      globe.render(simNow(), (now - last) / 1000);
      last = now;
      // Objects move under a resting pointer, so look again a few times a second.
      if (resting && now - lastPick > HOVER_INTERVAL_MS) {
        lastPick = now;
        setHover(globe.pick(resting.x, resting.y, 12));
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    // --- Pointer input ---
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    const local = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const pinchSpan = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e));
      resting = null;
      moved = pointers.size > 1 ? Infinity : 0;
      globe.controls.hold();
      globe.controls.autoRotate = 0;
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      const previous = pointers.get(e.pointerId);
      if (!previous) {
        if (e.pointerType === "mouse") {
          resting = p;
          lastPick = performance.now();
          setHover(globe.pick(p.x, p.y, 12));
        }
        return;
      }
      const spanBefore = pointers.size === 2 ? pinchSpan() : 0;
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        globe.controls.zoom(spanBefore / Math.max(pinchSpan(), 1));
        return;
      }
      moved += Math.hypot(p.x - previous.x, p.y - previous.y);
      if (moved > CLICK_TOLERANCE) {
        setHover(-1);
        globe.controls.rotate(p.x - previous.x, p.y - previous.y, canvas.clientHeight);
      }
    };
    const up = (e: PointerEvent) => {
      const wasDown = pointers.delete(e.pointerId);
      if (wasDown && e.type === "pointerup" && moved <= CLICK_TOLERANCE) {
        const p = local(e);
        latest.current.onSelect(globe.pick(p.x, p.y, e.pointerType === "mouse" ? 12 : 24));
      }
      if (pointers.size === 0 && useViewer.getState().selected < 0) {
        globe.controls.autoRotate = idleSpin;
      }
    };
    const leave = () => {
      resting = null;
      setHover(-1);
    };
    const wheel = (e: WheelEvent) => {
      if (latest.current.exploring) {
        e.preventDefault();
        globe.controls.zoom(Math.exp(Math.max(-80, Math.min(80, e.deltaY)) * 0.003));
      }
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("wheel", wheel, { passive: false });

    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("wheel", wheel);
      globe.dispose();
      globeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (globeRef.current && canvasRef.current) {
      frameGlobe(globeRef.current, canvasRef.current, exploring, false);
    }
  }, [exploring]);

  const handleKey = (e: KeyboardEvent) => {
    const controls = globeRef.current?.controls;
    if (!controls || !canvasRef.current) {
      return;
    }
    const height = canvasRef.current.clientHeight;
    const step = height / 12;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => controls.rotate(step, 0, height),
      ArrowRight: () => controls.rotate(-step, 0, height),
      ArrowUp: () => controls.rotate(0, step, height),
      ArrowDown: () => controls.rotate(0, -step, height),
      "+": () => controls.zoom(0.8),
      "=": () => controls.zoom(0.8),
      "-": () => controls.zoom(1.25)
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      tabIndex={0}
      role="application"
      aria-label="3D globe of space debris. Arrow keys rotate, plus and minus zoom. Use search to select an object."
      onKeyDown={handleKey}
      className="absolute inset-0 size-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
    />
  );
}
