"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { fitView, zoomAt } from "@/lib/planView";
import type { Point, Size } from "@/types/editor";

const padding = 15;
const mouseStep = 1.2;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const offset = (next: Point, old: Point) => ({ x: next.x - old.x, y: next.y - old.y });
const translate = (pan: Point, delta: Point) => ({ x: pan.x + delta.x, y: pan.y + delta.y });
const arrows = { ArrowLeft: { x: 55, y: 0 }, ArrowRight: { x: -55, y: 0 }, ArrowUp: { x: 0, y: 55 }, ArrowDown: { x: 0, y: -55 } };
type Camera = ReturnType<typeof fitView>;

function limitPan(pan: number, viewport: number, content: number) {
  if (content <= viewport - 2 * padding) return (viewport - content) / 2;
  return Math.max(viewport - padding - content, Math.min(padding, pan));
}

function constrain(camera: Camera, size: Size, world: Size & Point): Camera {
  return {
    zoom: camera.zoom,
    pan: {
      x: limitPan(camera.pan.x + world.x * camera.zoom, size.width, world.width * camera.zoom) - world.x * camera.zoom,
      y: limitPan(camera.pan.y + world.y * camera.zoom, size.height, world.height * camera.zoom) - world.y * camera.zoom,
    },
  };
}

function focusView(size: Size, world: Size & Point, target: Size & Point) {
  const fit = fitView(size, world, padding);
  const focused = fitView(size, target, Math.min(60, size.width / 5, size.height / 5), Math.min(8, fit.zoom * 8));
  return constrain(focused.zoom >= fit.zoom ? focused : fit, size, world);
}

export function usePlanViewport({ width: worldWidth, height: worldHeight, x = 0, y = 0 }: Size & Partial<Point>) {
  const surface = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const start = useRef<Point | null>(null);
  const moved = useRef(false);
  const focusTarget = useRef<Size & Point | null>(null);
  const [dragging, setDragging] = useState(false);
  const [measured, setMeasured] = useState<Size>();
  const [camera, setCamera] = useState<Camera>();
  const world = useMemo(() => ({ width: worldWidth, height: worldHeight, x, y }), [worldWidth, worldHeight, x, y]);
  const size = measured ?? world;
  const fit = useMemo(() => fitView(size, world, padding), [size, world]);
  const view = camera ?? fit;
  const maxZoom = Math.min(8, fit.zoom * 8);

  useEffect(() => {
    const node = surface.current;
    if (!node) return;
    let previous: Size | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width < 1 || height < 1 || (width === previous?.width && height === previous.height)) return;
      previous = { width, height };
      setMeasured(previous);
      setCamera(focusTarget.current ? focusView(previous, world, focusTarget.current) : undefined);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [world]);

  const update = useCallback((change: (current: Camera) => Camera) => {
    focusTarget.current = null;
    setCamera(current => constrain(change(current ?? fit), size, world));
  }, [fit, size, world]);

  const zoomFrom = useCallback((current: Camera, anchor: Point, factor: number) =>
    zoomAt(current.zoom, current.pan, anchor, Math.max(fit.zoom, Math.min(maxZoom, current.zoom * factor))), [fit.zoom, maxZoom]);

  useEffect(() => {
    const node = surface.current;
    if (!node) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      if (event.shiftKey || (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY))) {
        update(current => ({ ...current, pan: translate(current.pan, { x: -(event.deltaX || event.deltaY) * factor, y: 0 }) }));
      } else {
        const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        const steps = Math.max(-3, Math.min(3, event.deltaY * factor / 100));
        update(current => zoomFrom(current, point, mouseStep ** -steps));
      }
    };
    // The map handles touch movement itself. Cancel native drag so the next tap can activate other controls.
    const touchMove = (event: TouchEvent) => { if (event.cancelable) event.preventDefault(); };
    node.addEventListener("wheel", wheel, { passive: false });
    node.addEventListener("touchmove", touchMove, { passive: false });
    return () => {
      node.removeEventListener("wheel", wheel);
      node.removeEventListener("touchmove", touchMove);
    };
  }, [update, zoomFrom]);

  const pointAt = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const markMoved = () => {
    if (!moved.current) setDragging(true);
    moved.current = true;
  };

  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button > 1 || pointers.current.size >= 2) return;
    const point = pointAt(event);
    if (!pointers.current.size) {
      moved.current = false;
      start.current = point;
    } else {
      markMoved();
    }
    pointers.current.set(event.pointerId, point);
    if (event.button === 1) event.preventDefault();
    (event.target as Element).setPointerCapture(event.pointerId);
  };

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const point = pointAt(event);
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size === 2) {
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)![1];
      const oldCenter = midpoint(previous, other);
      const center = midpoint(point, other);
      const factor = Math.max(1, distance(point, other)) / Math.max(1, distance(previous, other));
      update(current => {
        const next = zoomFrom(current, oldCenter, factor);
        return { ...next, pan: translate(next.pan, offset(center, oldCenter)) };
      });
      return;
    }
    const origin = moved.current ? previous : start.current ?? previous;
    if (!moved.current && distance(point, origin) < 4) return;
    markMoved();
    update(current => ({ ...current, pan: translate(current.pan, offset(point, origin)) }));
  };

  const stop = (event: PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId);
    if (!pointers.current.size) setDragging(false);
  };
  const preventDragClick = (event: MouseEvent<SVGSVGElement>) => {
    if (moved.current && event.detail > 0) { event.preventDefault(); event.stopPropagation(); }
  };
  const locate = (target: Size & Point) => {
    focusTarget.current = target;
    setCamera(focusView(size, world, target));
  };
  const changeZoom = (factor: number) => update(current => zoomFrom(current, { x: size.width / 2, y: size.height / 2 }, factor));
  const key = (event: KeyboardEvent<SVGSVGElement>) => {
    const arrow = arrows[event.key as keyof typeof arrows];
    if (arrow) update(current => ({ ...current, pan: translate(current.pan, arrow) }));
    else if (event.key === "+" || event.key === "=") changeZoom(1.4);
    else if (event.key === "-") changeZoom(1 / 1.4);
    else return;
    event.preventDefault();
  };

  return {
    surface, size, view, dragging, locate, changeZoom,
    reset: () => { focusTarget.current = null; setCamera(undefined); },
    zoomPercent: Math.round(view.zoom / fit.zoom * 100),
    canZoomIn: view.zoom < maxZoom, canZoomOut: view.zoom > fit.zoom,
    handlers: {
      onPointerDown: down, onPointerMove: move, onPointerUp: stop, onPointerCancel: stop,
      onLostPointerCapture: stop, onClickCapture: preventDragClick, onKeyDown: key,
    },
  };
}
