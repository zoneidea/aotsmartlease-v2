import { describe, expect, it } from "vitest";
import { blankFloorDocument, seedBlock } from "./seed";
import { contractHistory } from "./spaceContracts";
import { assertSpaceIdentity, mergeSpaces, reconcileSpaceHistory, spaceHistory, splitSpaceGeometry } from "./spaceLineage";
import { lineageFixture } from "./spaceLineageMock";
import { splitLayouts } from "./spacePartition";
import { clipLayout, mergeGeometry, sameFootprint, validatePartition } from "./spaceTopology";

const rectangle = (code: string, x: number, y: number) => seedBlock(code, "Kiosk", "Retail", "Vacant", "rectangle", x, y, 40, 40, "#a7e4c3");
const detail = { actor: "Demo Admin", reason: "Combine the spaces" };

describe("space changes", () => {
  it("merges a rectangle and polygon and preserves signed contract IDs", () => {
    const { plan, contracts } = lineageFixture("merged");
    expect(plan.blocks.map(b => b.spaceCode)).toEqual(["N01"]);
    expect(plan.spaceChanges?.[0].before.map(b => b.geometry.type)).toEqual(["rectangle", "polygon"]);
    expect(spaceHistory(plan, "a-101")).toMatchObject({ status: "merged", currentSpaceIds: ["N01"] });
    expect(contractHistory(plan, contracts, "A-101")).toMatchObject([{ contractSpaceId: "A-101", currentSpaceIds: ["N01"] }]);
  });

  it("restores the original IDs for exact pieces and issues fresh IDs for a different split", () => {
    const { plan, contracts } = lineageFixture("restored");
    expect(plan.blocks.map(b => b.spaceCode)).toEqual(["A-101", "B-102"]);
    expect(contractHistory(plan, contracts, "B-102")).toMatchObject([{ contractSpaceId: "B-102", currentSpaceIds: ["B-102"] }]);
    const { plan: newSplit } = lineageFixture("resplit");
    expect(newSplit.blocks.map(b => b.spaceCode)).toEqual(["N02", "N03"]);
    expect(contractHistory(newSplit, contracts, "B-102")).toMatchObject([{ contractSpaceId: "B-102", currentSpaceIds: ["N02", "N03"] }]);
    const { plan: merged } = lineageFixture("merged");
    const original = merged.spaceChanges![0].before;
    const restored = splitSpaceGeometry(merged, "N01", { geometries: original.map(space => space.geometry).reverse() }, detail);
    expect(restored.change.after.map(space => space.spaceCode)).toEqual(["B-102", "A-101"]);
  });

  it("rejects gaps, point contact, overlaps and a hole while allowing an L shape", () => {
    const left = rectangle("X", 0, 0);
    expect(() => mergeGeometry([left, rectangle("Y", 41, 0)])).toThrow(/continuous/);
    expect(() => mergeGeometry([left, rectangle("Y", 40, 40)])).toThrow(/continuous/);
    expect(() => mergeGeometry([left, rectangle("Y", 39, 0)])).toThrow(/overlap/);
    expect(mergeGeometry([left, rectangle("Y", 40, 0), rectangle("Z", 0, 40)]).points).toHaveLength(6);
    const surrounding = Array.from({ length: 9 }, (_, i) => rectangle(`R${i}`, i % 3 * 40, Math.floor(i / 3) * 40)).filter((_, i) => i !== 4);
    expect(() => mergeGeometry(surrounding)).toThrow(/holes/);
  });

  it("validates layouts on rotated and rounded footprints and rejects incomplete splits", () => {
    const source = rectangle("X", 40, 60).geometry;
    source.rotation = 35;
    source.type = "rounded";
    expect(() => validatePartition(source, clipLayout(source, splitLayouts.columns.cells))).not.toThrow();
    const gap = clipLayout(source, [[0, 0, 0.4, 1], [0.6, 0, 1, 1]]);
    expect(() => validatePartition(source, gap)).toThrow();
    expect(sameFootprint(source, { ...source, x: 45 })).toBe(false);
  });

  it("reserves archived IDs after undo and follows the prior active space", () => {
    const plan = blankFloorDocument("Terminal 2", "Floor 2");
    plan.blocks = [rectangle("X", 0, 0), rectangle("Y", 40, 0)];
    const merged = mergeSpaces(plan, ["X", "Y"], detail, ["n01"]);
    const undone = reconcileSpaceHistory(merged.plan, plan);
    expect(spaceHistory(undone, "X")).toMatchObject({ currentSpaceIds: ["X"], history: [{ reverted: true }] });
    expect(mergeSpaces(undone, ["X", "Y"], detail, ["N01"]).change.after[0].spaceCode).toBe("N03");
    expect(() => assertSpaceIdentity({ ...undone, blocks: [...plan.blocks, rectangle("N02", 80, 0)] })).toThrow(/history/);
  });
});
