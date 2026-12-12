import type { Block, Point } from "@/types/editor";
import { pathData } from "./geometry";

export function blockOutline(geometry: Block["geometry"]): Point[] {
  const { type, width, height, cornerRadius, points } = geometry;
  if ((type === "curve" || type === "polygon") && points.length >= 3) return points;

  const r = type === "rounded" ? Math.min(cornerRadius, width / 2, height / 2) : 0;
  if (!r) return [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];

  const near = r * (1 - 0.5522847498);
  return [
    { x: r, y: 0, inX: near, inY: 0 },
    { x: width - r, y: 0, outX: width - near, outY: 0 },
    { x: width, y: r, inX: width, inY: near },
    { x: width, y: height - r, outX: width, outY: height - near },
    { x: width - r, y: height, inX: width - near, inY: height },
    { x: r, y: height, outX: near, outY: height },
    { x: 0, y: height - r, inX: 0, inY: height - near },
    { x: 0, y: r, outX: 0, outY: near },
  ];
}

function wallPath(a: Point, b: Point, lift: Point) {
  return pathData([
    { x: a.x, y: a.y, outX: a.outX, outY: a.outY },
    { x: b.x, y: b.y, inX: b.inX, inY: b.inY },
    { x: b.x + lift.x, y: b.y + lift.y, outX: b.inX === undefined ? undefined : b.inX + lift.x, outY: b.inY === undefined ? undefined : b.inY + lift.y },
    { x: a.x + lift.x, y: a.y + lift.y, inX: a.outX === undefined ? undefined : a.outX + lift.x, inY: a.outY === undefined ? undefined : a.outY + lift.y },
  ]);
}

export function planExtrusion(block: Block, minimumDepth: number) {
  const { width, height, rotation, extrusionHeight } = block.geometry;
  const points = blockOutline(block.geometry);
  const footprint = pathData(points);
  const shortSide = Math.min(width, height);
  const depth = extrusionHeight > 0 ? Math.min(shortSide * 0.46, Math.max(shortSide * 0.23, minimumDepth, extrusionHeight)) : 0;
  if (!depth) return { footprint, lift: { x: 0, y: 0 }, walls: [] };

  // In screen coordinates the roof always rises, including on rotated spaces.
  const angle = -rotation * Math.PI / 180;
  const x = depth * 0.42;
  const y = -depth;
  const lift = { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) };
  const winding = Math.sign(points.reduce((area, a, index) => {
    const b = points[(index + 1) % points.length];
    return area + a.x * b.y - a.y * b.x;
  }, 0));
  const walls = points.flatMap((a, index) => {
    const b = points[(index + 1) % points.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const facing = winding * (dx * lift.y - dy * lift.x);
    if (facing <= 1e-6) return [];
    const light = facing / (Math.hypot(dx, dy) * Math.hypot(x, y));
    return [{ d: wallPath(a, b, lift), shade: Math.round(-54 + 25 * light) }];
  });
  return { footprint, lift, walls };
}
