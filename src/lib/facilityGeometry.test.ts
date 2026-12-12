import { describe, expect, it } from "vitest";
import { containsFacilityPoint, facilityIcon, facilityWithBoundary, newFacility } from "./facilityGeometry";
import { seedDocument } from "./seed";
import { documentSchema } from "./validation";

describe("facility data and geometry", () => {
  it("keeps a symbol inside a concave room and scales it with the room", () => {
    const restroom = newFacility("restroom", "restroom-accessible", "Floor 1", { x: 0, y: 0 }, 40);
    const room = facilityWithBoundary(restroom, [
      { x: 10, y: 20 }, { x: 110, y: 20 }, { x: 110, y: 50 },
      { x: 40, y: 50 }, { x: 40, y: 120 }, { x: 10, y: 120 },
    ]);
    expect(room).toMatchObject({ x: 10, y: 20, width: 100, height: 100 });
    expect(containsFacilityPoint(room.boundary!.points, room.boundary!.icon)).toBe(true);
    const initial = facilityIcon(room);
    const resized = facilityIcon({ ...room, width: 200, height: 200 });
    expect(resized.x).toBeCloseTo(initial.x * 2);
    expect(resized.y).toBeCloseTo(initial.y * 2);
  });

  it("round-trips valid facilities, rejects mismatched symbols, and accepts older layouts", () => {
    const doc = seedDocument();
    expect(documentSchema.parse(doc).facilities).toBeUndefined();
    const atm = { ...newFacility("atm", "atm", "Floor 1", { x: 100, y: 100 }, 40), bank: "Demo Bank" };
    expect(documentSchema.parse({ ...doc, facilities: [atm] }).facilities).toEqual([atm]);
    expect(documentSchema.safeParse({ ...doc, facilities: [{ ...atm, iconType: "lift" }] }).success).toBe(false);
    expect(documentSchema.safeParse({ ...doc, facilities: [{ ...atm, id: doc.blocks[0].id }] }).success).toBe(false);
  });
});
