import type { Block, Point } from "@/types/editor";
import { blockOutline } from "./planExtrusion";

type Geometry = Block["geometry"];
type Bounds = { left: number; top: number; right: number; bottom: number };
type Convex = { points: Point[]; axes: Point[] };
type Footprint = { id?: string; parts: Convex[]; bounds: Bounds };
type Hit = { time: number; axis: Point };
const epsilon = 1e-7;
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const minus = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y });
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function flattenCurve(output: Point[], a: Point, b: Point, c: Point, d: Point, depth = 0) {
  const excess = Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y) +
    Math.hypot(d.x - c.x, d.y - c.y) - Math.hypot(d.x - a.x, d.y - a.y);
  const length = Math.hypot(d.x - a.x, d.y - a.y);
  const deviation = Math.max(Math.abs(cross(a, d, b)), Math.abs(cross(a, d, c))) / Math.max(1, length);
  if (depth === 9 || (excess <= 0.2 && deviation <= 0.2)) { output.push(d); return; }
  const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d);
  const first = midpoint(ab, bc), second = midpoint(bc, cd), centre = midpoint(first, second);
  flattenCurve(output, a, ab, first, centre, depth + 1);
  flattenCurve(output, centre, second, cd, d, depth + 1);
}

function convexParts(points: Point[], bounds: Bounds): Point[][] {
  const clean = points.filter((point, i) => {
    const next = points[(i + 1) % points.length];
    return Math.hypot(point.x - next.x, point.y - next.y) > epsilon;
  });
  const vertices = clean.filter((point, i) => Math.abs(cross(clean[(i + clean.length - 1) % clean.length], point, clean[(i + 1) % clean.length])) > epsilon);
  const area = vertices.reduce((sum, point, i) => sum + cross({ x: 0, y: 0 }, point, vertices[(i + 1) % vertices.length]), 0);
  if (area < 0) vertices.reverse();
  if (vertices.length >= 3 && vertices.every((point, i) => cross(vertices[(i + vertices.length - 1) % vertices.length], point, vertices[(i + 1) % vertices.length]) >= 0)) {
    return [vertices];
  }
  const triangles: Point[][] = [];
  while (vertices.length > 3) {
    const ear = vertices.findIndex((b, i) => {
      const a = vertices[(i + vertices.length - 1) % vertices.length], c = vertices[(i + 1) % vertices.length];
      return cross(a, b, c) > epsilon && !vertices.some(point => point !== a && point !== b && point !== c &&
        cross(a, b, point) >= -epsilon && cross(b, c, point) >= -epsilon && cross(c, a, point) >= -epsilon);
    });
    if (ear < 0) break;
    triangles.push([vertices[(ear + vertices.length - 1) % vertices.length], vertices[ear], vertices[(ear + 1) % vertices.length]]);
    vertices.splice(ear, 1);
  }
  if (vertices.length === 3) return [...triangles, vertices];
  // Older imported outlines can self-intersect. Reserve their bounding area.
  return [[{ x: bounds.left, y: bounds.top }, { x: bounds.right, y: bounds.top },
    { x: bounds.right, y: bounds.bottom }, { x: bounds.left, y: bounds.bottom }]];
}

export function localSpaceBoundary(geometry: Geometry): Point[] {
  const outline = blockOutline(geometry);
  const sampled: Point[] = [outline[0]];
  outline.forEach((from, index) => {
    const to = outline[(index + 1) % outline.length];
    if (from.outX !== undefined || to.inX !== undefined) {
      flattenCurve(sampled, from, { x: from.outX ?? from.x, y: from.outY ?? from.y },
        { x: to.inX ?? to.x, y: to.inY ?? to.y }, to);
    } else {
      sampled.push(to);
    }
  });
  sampled.pop();
  return sampled;
}

export function worldSpaceBoundary(geometry: Geometry): Point[] {
  const { x, y, rotation } = geometry;
  const angle = rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  return localSpaceBoundary(geometry).map(point => ({ x: x + point.x * cos - point.y * sin, y: y + point.x * sin + point.y * cos }));
}

export function spaceFootprint(geometry: Geometry, id?: string): Footprint {
  const points = worldSpaceBoundary(geometry);
  const bounds = points.reduce((box, point) => ({
    left: Math.min(box.left, point.x), top: Math.min(box.top, point.y),
    right: Math.max(box.right, point.x), bottom: Math.max(box.bottom, point.y),
  }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
  const parts = convexParts(points, bounds).map(polygon => ({
    points: polygon,
    axes: polygon.map((a, i) => {
      const edge = minus(polygon[(i + 1) % polygon.length], a);
      const length = Math.hypot(edge.x, edge.y);
      return length > epsilon ? { x: -edge.y / length, y: edge.x / length } : { x: 1, y: 0 };
    }),
  }));
  return { id, bounds, parts };
}

function projected(points: Point[], axis: Point) {
  let min = Infinity, max = -Infinity;
  for (const point of points) {
    const value = dot(point, axis);
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { min, max };
}

function boundsMeet(a: Bounds, b: Bounds, shift: Point, delta: Point = { x: 0, y: 0 }) {
  return a.right + shift.x + Math.max(0, delta.x) > b.left + epsilon &&
    a.left + shift.x + Math.min(0, delta.x) < b.right - epsilon &&
    a.bottom + shift.y + Math.max(0, delta.y) > b.top + epsilon &&
    a.top + shift.y + Math.min(0, delta.y) < b.bottom - epsilon;
}

function sweep(a: Convex, b: Convex, shift: Point, delta: Point): Hit | undefined {
  let entry = -Infinity, exit = Infinity;
  let normal: Point | undefined;
  for (const axis of [...a.axes, ...b.axes]) {
    const moving = projected(a.points, axis), fixed = projected(b.points, axis);
    const offset = dot(shift, axis), speed = dot(delta, axis);
    const gapIn = fixed.min - moving.max - offset;
    const gapOut = fixed.max - moving.min - offset;
    if (Math.abs(speed) <= epsilon) {
      if (gapIn >= -epsilon || gapOut <= epsilon) return;
      continue;
    }
    const near = Math.min(gapIn / speed, gapOut / speed);
    if (near > entry) { entry = near; normal = axis; }
    exit = Math.min(exit, Math.max(gapIn / speed, gapOut / speed));
    if (entry >= exit - epsilon) return;
  }
  if (entry < -epsilon || entry >= 1 || exit <= epsilon || !normal) return;
  return { time: Math.max(0, entry), axis: normal };
}

export function footprintsOverlap(a: Footprint, b: Footprint, shift = { x: 0, y: 0 }): boolean {
  return boundsMeet(a.bounds, b.bounds, shift) && a.parts.some(part => b.parts.some(other =>
    [...part.axes, ...other.axes].every(axis => {
      const moving = projected(part.points, axis), fixed = projected(other.points, axis);
      const offset = dot(shift, axis);
      return moving.max + offset > fixed.min + epsilon && moving.min + offset < fixed.max - epsilon;
    })));
}

export function spaceCanFit(geometry: Geometry, obstacles: Footprint[], id?: string) {
  const moving = spaceFootprint(geometry);
  return !obstacles.some(other => (id === undefined || other.id !== id) && footprintsOverlap(moving, other));
}

export function slideSpace(moving: Footprint, origin: Point, from: Point, target: Point, obstacles: Footprint[]): Point {
  let position = from;
  let delta = minus(target, from);
  for (let contact = 0; contact < 3 && Math.hypot(delta.x, delta.y) > epsilon; contact++) {
    const shift = minus(position, origin);
    let hit: Hit | undefined;
    for (const other of obstacles) {
      if ((moving.id !== undefined && other.id === moving.id) || !boundsMeet(moving.bounds, other.bounds, shift, delta) || footprintsOverlap(moving, other, shift)) continue;
      for (const part of moving.parts) for (const fixed of other.parts) {
        const next = sweep(part, fixed, shift, delta);
        if (next && (!hit || next.time < hit.time)) hit = next;
      }
    }
    if (!hit) return { x: position.x + delta.x, y: position.y + delta.y };
    position = { x: position.x + delta.x * hit.time, y: position.y + delta.y * hit.time };
    const inward = dot(delta, hit.axis);
    delta = { x: (delta.x - hit.axis.x * inward) * (1 - hit.time), y: (delta.y - hit.axis.y * inward) * (1 - hit.time) };
  }
  return position;
}

export function adjacentCopyPosition(geometry: Geometry, obstacles: Footprint[]): Point {
  const moving = spaceFootprint(geometry);
  const { x, y } = geometry;
  const { left, right, top, bottom } = moving.bounds;
  const candidates = obstacles.flatMap(({ bounds }) => [
    { x: bounds.right - left, y: 0 }, { x: 0, y: bounds.bottom - top },
    { x: bounds.left - right, y: 0 }, { x: 0, y: bounds.top - bottom },
  ]).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  const shift = candidates.find(candidate => !obstacles.some(other => footprintsOverlap(moving, other, candidate)));
  return { x: x + (shift?.x ?? 24), y: y + (shift?.y ?? 24) };
}

export function overlapWarnings(blocks: Block[]) {
  const visible = blocks.filter(block => block.visible).map(block => ({ code: block.spaceCode, footprint: spaceFootprint(block.geometry) }));
  return visible.flatMap((a, i) => visible.slice(i + 1).filter(b => footprintsOverlap(a.footprint, b.footprint))
    .map(b => `${a.code} overlaps ${b.code}`));
}
