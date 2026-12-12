import type { Background, Block, DocumentData, Point, Size } from "@/types/editor";
import { localPoints } from "./geometry";

export const legacyCanvas = { width: 1040, height: 650 };
export const planUnitsPerMetre = 10;
export const clampZoom = (value: number) => Math.min(8, Math.max(0.01, value));

export function fitView(viewport: Size, target: Size & Partial<Point>, padding = 16, maxZoom = 8) {
  const zoom = clampZoom(Math.min(maxZoom,
    Math.max(1, viewport.width - 2 * padding) / target.width,
    Math.max(1, viewport.height - 2 * padding) / target.height,
  ));
  return {
    zoom,
    pan: {
      x: viewport.width / 2 - ((target.x ?? 0) + target.width / 2) * zoom,
      y: viewport.height / 2 - ((target.y ?? 0) + target.height / 2) * zoom,
    },
  };
}

export function zoomAt(zoom: number, pan: Point, anchor: Point, requested: number) {
  const next = clampZoom(requested);
  const factor = next / zoom;
  return { zoom: next, pan: { x: anchor.x - (anchor.x - pan.x) * factor, y: anchor.y - (anchor.y - pan.y) * factor } };
}

export function spaceExtent(block: Block) {
  const g = block.geometry;
  const a = g.rotation * Math.PI / 180;
  const points = localPoints(block).flatMap(p => [
    p, { x: p.inX ?? p.x, y: p.inY ?? p.y }, { x: p.outX ?? p.x, y: p.outY ?? p.y },
  ]).map(p => ({ x: g.x + p.x * Math.cos(a) - p.y * Math.sin(a), y: g.y + p.x * Math.sin(a) + p.y * Math.cos(a) }));
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(1, Math.max(...xs) - x), height: Math.max(1, Math.max(...ys) - y) };
}

export function backgroundPlacement(bg: NonNullable<Background>, world: Size) {
  if (bg.realSizeM) {
    const width = bg.realSizeM.width * planUnitsPerMetre;
    const height = bg.realSizeM.height * planUnitsPerMetre;
    return bg.keepAspect
      ? { width, height, origin: { x: world.width / 2, y: world.height / 2 }, offsetX: width / 2, offsetY: height / 2 }
      : { width, height, origin: { x: 0, y: 0 }, offsetX: 0, offsetY: 0 };
  }
  if (!bg.keepAspect) return { ...world, origin: { x: 0, y: 0 }, offsetX: 0, offsetY: 0 };
  const angle = bg.rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
  const scale = Math.min(world.width / (bg.width * cos + bg.height * sin), world.height / (bg.width * sin + bg.height * cos));
  const width = bg.width * scale, height = bg.height * scale;
  return { width, height, origin: { x: world.width / 2, y: world.height / 2 }, offsetX: width / 2, offsetY: height / 2 };
}

export const scalePresets = [50, 100, 200, 500, 1000] as const;
export const gridMetres = (scale: number) => Math.max(0.01, scale / 100);

export function resolvePlanSize(current: Size, width?: number, height?: number): Size | null {
  if (width === undefined && height === undefined) return null;
  const ratio = current.width / current.height;
  const next = { width: width ?? height! * ratio, height: height ?? width! / ratio };
  return [next.width, next.height].every(value => Number.isFinite(value) && value >= 0.01 && value <= 10_000) ? next : null;
}

export function planFrame(doc: DocumentData) {
  const world = doc.canvas ?? legacyCanvas;
  const image = doc.background;
  if (image?.visible) {
    const placement = backgroundPlacement(image, world);
    return {
      ...placement, origin: { x: placement.origin.x + image.x, y: placement.origin.y + image.y },
      rotation: image.rotation, points: undefined,
    };
  }
  const outline = doc.outline;
  if (outline) {
    const origin = { x: Math.min(...outline.points.map(p => p.x)), y: Math.min(...outline.points.map(p => p.y)) };
    const sourceWidth = Math.max(...outline.points.map(p => p.x)) - origin.x;
    const sourceHeight = Math.max(...outline.points.map(p => p.y)) - origin.y;
    const width = outline.realSizeM ? outline.realSizeM.width * planUnitsPerMetre : sourceWidth;
    const height = outline.realSizeM ? outline.realSizeM.height * planUnitsPerMetre : sourceHeight;
    return {
      origin, offsetX: 0, offsetY: 0, rotation: 0, width, height,
      points: outline.points.map(p => ({ x: (p.x - origin.x) * width / sourceWidth, y: (p.y - origin.y) * height / sourceHeight })),
    };
  }
  return { ...world, origin: { x: 0, y: 0 }, offsetX: 0, offsetY: 0, rotation: 0, points: undefined };
}

type PlanFrame = ReturnType<typeof planFrame>;

export function gridStep(scale: number): Point {
  const step = gridMetres(scale) * planUnitsPerMetre;
  return { x: step, y: step };
}

function rotate(point: Point, degrees: number): Point {
  const radians = degrees * Math.PI / 180;
  return { x: point.x * Math.cos(radians) - point.y * Math.sin(radians), y: point.x * Math.sin(radians) + point.y * Math.cos(radians) };
}

function toWorld(frame: PlanFrame, point: Point): Point {
  const vector = rotate({ x: point.x - frame.offsetX, y: point.y - frame.offsetY }, frame.rotation);
  return { x: vector.x + frame.origin.x, y: vector.y + frame.origin.y };
}

export function planBounds(frame: PlanFrame) {
  const corners = [{ x: 0, y: 0 }, { x: frame.width, y: 0 }, { x: frame.width, y: frame.height }, { x: 0, y: frame.height }]
    .map(point => toWorld(frame, point));
  const x = Math.min(...corners.map(point => point.x));
  const y = Math.min(...corners.map(point => point.y));
  return { x, y, width: Math.max(...corners.map(point => point.x)) - x, height: Math.max(...corners.map(point => point.y)) - y };
}
