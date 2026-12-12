import { describe, expect, it } from "vitest";
import { planExtrusion } from "./planExtrusion";
import { seedBlock } from "./seed";

describe("floor plan block extrusion", () => {
  const tile = seedBlock("R04", "Retail", "Retail", "Vacant", "rectangle", 456, 1528, 176, 56, "#a7e4c3");

  it("keeps a fixed base and extrudes the front and left walls to an elevated roof", () => {
    const block = planExtrusion(tile, 26);
    expect(block.footprint).toBe("M 0 0 L 176 0 L 176 56 L 0 56 Z");
    expect(block.lift.x).toBeGreaterThan(0);
    expect(block.lift.y).toBeLessThan(0);
    expect(block.walls).toHaveLength(2);
    expect(block.walls[0].shade).not.toBe(block.walls[1].shade);
  });

  it("keeps the screen-space lift direction when the footprint rotates", () => {
    const block = planExtrusion({ ...tile, geometry: { ...tile.geometry, rotation: 90 } }, 26);
    expect(-block.lift.y).toBeGreaterThan(0);
    expect(block.lift.x).toBeLessThan(0);
    expect(block.walls).toHaveLength(2);
  });

  it("keeps rounded outlines and supports a flat space at zero extrusion", () => {
    const geometry = { ...tile.geometry, type: "rounded" as const };
    const raised = planExtrusion({ ...tile, geometry }, 26);
    expect(raised.footprint).toContain(" C ");
    expect(raised.walls.some(wall => wall.d.includes(" C "))).toBe(true);
    const flat = planExtrusion({ ...tile, geometry: { ...geometry, extrusionHeight: 0 } }, 26);
    expect(flat).toEqual({ footprint: raised.footprint, lift: { x: 0, y: 0 }, walls: [] });
  });
});
