import { describe, expect, it } from "vitest";
import { seedBlock } from "./seed";
import { adjacentCopyPosition, slideSpace, spaceCanFit, spaceFootprint } from "./spaceCollision";

const rectangle = (x: number, y: number, width: number, height: number) =>
  seedBlock("A", "Shop", "Retail", "Vacant", "rectangle", x, y, width, height, "#a7e4c3").geometry;

describe("shop footprints", () => {
  it("allows a shared wall but rejects a crossing or enclosed footprint", () => {
    const obstacles = [spaceFootprint(rectangle(60, 0, 40, 80))];
    expect(spaceCanFit(rectangle(20, 20, 40, 20), obstacles)).toBe(true);
    expect(spaceCanFit(rectangle(20.01, 20, 40, 20), obstacles)).toBe(false);
    expect(spaceCanFit(rectangle(65, 15, 5, 5), obstacles)).toBe(false);
  });

  it("slides along a wall and catches fast drags before they cross it", () => {
    const origin = { x: 0, y: 10 };
    const moving = spaceFootprint(rectangle(origin.x, origin.y, 40, 20), "moving");
    const wall = spaceFootprint(rectangle(60, 0, 40, 80), "wall");
    const flush = slideSpace(moving, origin, origin, { x: 160, y: 40 }, [moving, wall]);
    expect(flush.x).toBeCloseTo(20);
    expect(flush.y).toBeCloseTo(40);
    expect(slideSpace(moving, origin, flush, { x: 0, y: 40 }, [moving, wall])).toEqual({ x: 0, y: 40 });
  });

  it("allows a shop in a concave cutout while protecting its edges", () => {
    const outline = [
      { x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 30 },
      { x: 30, y: 30 }, { x: 30, y: 80 }, { x: 0, y: 80 },
    ];
    const shape = spaceFootprint({ ...rectangle(0, 0, 80, 80), type: "polygon", points: outline });
    expect(spaceCanFit(rectangle(30, 30, 40, 40), [shape])).toBe(true);
    expect(spaceCanFit(rectangle(29, 30, 40, 40), [shape])).toBe(false);
  });

  it("checks rotated and rounded footprints and finds room for a duplicate", () => {
    const rotated = { ...rectangle(10, 0, 40, 20), rotation: 90 };
    const obstacles = [spaceFootprint(rotated)];
    expect(spaceCanFit(rectangle(-20, 5, 10, 10), obstacles)).toBe(true);
    expect(spaceCanFit(rectangle(-20, 5, 11, 10), obstacles)).toBe(false);
    expect(spaceCanFit({ ...rotated, ...adjacentCopyPosition(rotated, obstacles) }, obstacles)).toBe(true);
    const rounded = spaceFootprint({ ...rectangle(100, 100, 40, 40), type: "rounded" });
    expect(spaceCanFit(rectangle(100, 100, 3, 3), [rounded])).toBe(true);
    expect(spaceCanFit(rectangle(100, 100, 16, 16), [rounded])).toBe(false);
  });
});
