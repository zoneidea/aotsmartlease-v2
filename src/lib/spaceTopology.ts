import clipping, { type MultiPolygon, type Polygon, type Ring } from "polygon-clipping";
import type { Block, Point } from "@/types/editor";
import { localSpaceBoundary, worldSpaceBoundary } from "./spaceCollision";

type Geometry = Block["geometry"];
export const areaTolerance = 0.00001;
const round = (number: number) => Math.round(number * 1e7) / 1e7;
const ring = (points: Point[]): Ring => points.map(({ x, y }) => [round(x), round(y)]);
const ringArea = (points: Ring) => {
  const [ox, oy] = points[0];
  return Math.abs(points.reduce((sum, [x, y], index) => {
    const [nx, ny] = points[(index + 1) % points.length];
    return sum + (x - ox) * (ny - oy) - (nx - ox) * (y - oy);
  }, 0)) / 2;
};
const area = (polygons: MultiPolygon) => polygons.reduce((sum, [outer, ...holes]) =>
  sum + ringArea(outer) - holes.reduce((total, hole) => total + ringArea(hole), 0), 0);

function asPolygon(points: Point[]): Polygon {
  const boundary = ring(points);
  if (boundary.length < 3 || boundary.length > 4096) throw new Error("Invalid space boundary.");
  const normalized = clipping.union([boundary]);
  if (normalized.length !== 1 || normalized[0].length !== 1 ||
    area(normalized) < 1 || Math.abs(ringArea(boundary) - area(normalized)) > areaTolerance) {
    throw new Error("A space must have one valid boundary with an area of at least 1 square plan unit.");
  }
  return normalized[0];
}

const footprint = (geometry: Geometry) => asPolygon(worldSpaceBoundary(geometry));
const coordinates = (polygon: Polygon): Point[] => polygon[0].slice(0, -1).map(([x, y]) => ({ x, y }));

export function combineBoundaries(polygons: Polygon[]) {
  if (polygons.length < 2) throw new Error("Select at least two spaces or pieces.");
  const combined = clipping.union(polygons[0], ...polygons.slice(1));
  if (polygons.reduce((sum, polygon) => sum + area([polygon]), 0) - area(combined) > areaTolerance) {
    throw new Error("Selected areas overlap.");
  }
  if (combined.length !== 1 || combined[0].length !== 1) {
    throw new Error("Areas must share edges and form one continuous footprint without gaps or holes.");
  }
  return combined[0];
}

export function mergeGeometry(blocks: Block[]): Geometry {
  const polygon = combineBoundaries(blocks.map(block => footprint(block.geometry)));
  return polygonGeometry(coordinates(polygon), blocks[0].geometry);
}

export function sameFootprint(a: Geometry, b: Geometry) {
  return area(clipping.xor(footprint(a), footprint(b))) <= areaTolerance;
}

export function footprintsIntersect(a: Geometry, b: Geometry) {
  return area(clipping.intersection(footprint(a), footprint(b))) > areaTolerance;
}

export function polygonGeometry(points: Point[], appearance: Geometry): Geometry {
  const boundary = coordinates(asPolygon(points));
  const x = Math.min(...boundary.map(point => point.x));
  const y = Math.min(...boundary.map(point => point.y));
  return {
    type: "polygon", x, y, width: Math.max(...boundary.map(point => point.x)) - x,
    height: Math.max(...boundary.map(point => point.y)) - y, rotation: 0,
    points: boundary.map(point => ({ x: point.x - x, y: point.y - y })),
    cornerRadius: 0, extrusionHeight: appearance.extrusionHeight,
  };
}

export function validatePartition(source: Geometry, pieces: Geometry[]) {
  const combined = combineBoundaries(pieces.map(footprint));
  if (area(clipping.xor(combined, footprint(source))) > areaTolerance) {
    throw new Error("Split pieces must cover the original space exactly.");
  }
}

export function clipLayout(source: Geometry, cells: readonly (readonly [number, number, number, number])[]): Geometry[] {
  const polygon = asPolygon(localSpaceBoundary(source));
  const points = coordinates(polygon);
  const left = Math.min(...points.map(point => point.x));
  const top = Math.min(...points.map(point => point.y));
  const width = Math.max(...points.map(point => point.x)) - left;
  const height = Math.max(...points.map(point => point.y)) - top;
  const angle = source.rotation * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return cells.flatMap(([x1, y1, x2, y2]) => {
    const x = left + width * x1, y = top + height * y1;
    const right = left + width * x2, bottom = top + height * y2;
    const clipped = clipping.intersection(polygon, [[ [x, y], [right, y], [right, bottom], [x, bottom] ]]);
    return clipped.map(piece => {
      if (piece.length !== 1) throw new Error("This split would produce a space with holes.");
      return polygonGeometry(coordinates(piece).map(point => ({
        x: source.x + point.x * cos - point.y * sin,
        y: source.y + point.x * sin + point.y * cos,
      })), source);
    });
  });
}
