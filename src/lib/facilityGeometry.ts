import { createBlockId } from "./seed";
import { facilitySymbols, type FacilitySymbol, type FacilityType } from "./facilitySymbols";
import type { Facility } from "@/types/editor";

type Position = { x: number; y: number };

export function signedDoubleArea(points: Position[]) {
  return points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length];
    return sum + a.x * b.y - b.x * a.y;
  }, 0);
}

function crossings(points: Position[], y: number) {
  const xs: number[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if ((a.y > y) !== (b.y > y)) xs.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
  });
  return xs.sort((a, b) => a - b);
}

export function containsFacilityPoint(points: Position[], { x, y }: Position) {
  return crossings(points, y).filter(crossing => crossing > x).length % 2 === 1;
}

function polygonCenter(points: Position[]) {
  const area = signedDoubleArea(points);
  const centroid = points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length];
    const weight = (a.x * b.y - b.x * a.y) / (3 * area);
    return { x: sum.x + (a.x + b.x) * weight, y: sum.y + (a.y + b.y) * weight };
  }, { x: 0, y: 0 });
  if (containsFacilityPoint(points, centroid)) return centroid;
  // A concave room's centroid can land outside it. Use the widest interior
  // interval on a scan line between vertex rows near the center.
  const rows = [...new Set(points.map(p => p.y))].sort((a, b) => a - b);
  const middle = Math.floor(rows.length / 2);
  const y = (rows[middle - 1] + rows[middle]) / 2;
  const xs = crossings(points, y);
  let start = xs[0], end = xs[1];
  for (let i = 2; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] - xs[i] > end - start) {
      start = xs[i];
      end = xs[i + 1];
    }
  }
  return { x: (start + end) / 2, y };
}

export function newFacility(type: FacilityType, iconType: FacilitySymbol, floorId: string, center: Position, size: number): Facility {
  return {
    id: createBlockId(), type, iconType, floorId,
    name: facilitySymbols[iconType].label,
    x: center.x - size / 2, y: center.y - size / 2, width: size, height: size,
    rotation: 0, labelVisible: true, details: "",
  };
}

export function facilityWithBoundary(facility: Facility, points: Position[]): Facility {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  const width = Math.max(...xs) - x, height = Math.max(...ys) - y;
  const normalized = points.map(p => ({ x: (p.x - x) / width, y: (p.y - y) / height }));
  return { ...facility, x, y, width, height, boundary: { points: normalized, icon: polygonCenter(normalized) } };
}

export function facilityIcon(facility: Facility) {
  const { boundary, width, height } = facility;
  if (!boundary) return { x: width / 2, y: height / 2, width, height };
  const size = Math.min(width, height) * .36;
  return { x: boundary.icon.x * width, y: boundary.icon.y * height, width: size, height: size };
}
