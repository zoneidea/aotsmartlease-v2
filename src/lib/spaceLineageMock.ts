import fixture from "../../data/seed/space-lineage.json";
import type { Block, DocumentData, SpaceChange } from "@/types/editor";
import { blankFloorDocument, seedBlock } from "./seed";
import { mergeSpaces, splitSpaceGeometry } from "./spaceLineage";

export const lineageScenarios = ["before", "merged", "restored", "resplit"] as const;
export type LineageScenario = typeof lineageScenarios[number];

export function lineageFixture(scenario: LineageScenario) {
  const plan = blankFloorDocument(fixture.location.building, fixture.location.floor);
  const rectangle = seedBlock(fixture.rectangleCode, "Sample kiosk", "Retail", "Vacant", "rectangle", 0, 0, 60, 60, "#a7e4c3");
  const triangle = seedBlock(fixture.polygonCode, "Sample display", "Retail", "Vacant", "polygon", 60, 0, 60, 60, "#a7e4c3");
  triangle.geometry.points = [{ x: 0, y: 0 }, { x: 60, y: 30 }, { x: 0, y: 60 }];
  plan.blocks = [rectangle, triangle];
  if (scenario === "before") return { plan, contracts: fixture.contracts };
  const merge = mergeSpaces(plan, [fixture.rectangleCode, fixture.polygonCode], { actor: fixture.actor, reason: fixture.mergeReason });
  const merged = stableFixture(merge.plan);
  if (scenario === "merged") return { plan: merged, contracts: fixture.contracts };
  const split = splitSpaceGeometry(merged, merge.change.after[0].spaceCode,
    scenario === "restored" ? { restore: true } : { pieces: fixture.newPieces },
    { actor: fixture.actor, reason: scenario === "restored" ? fixture.restoreReason : fixture.resplitReason });
  return { plan: stableFixture(split.plan), contracts: fixture.contracts };
}

function stableFixture(plan: DocumentData): DocumentData {
  const stableBlock = (block: Block) => ({ ...block, id: block.spaceCode.toLowerCase() });
  const stableChange = (change: SpaceChange, index: number): SpaceChange => ({
    ...change, id: `demo-space-change-${index + 1}`, occurredAt: `2026-01-0${index + 1}T03:00:00Z`,
    before: change.before.map(stableBlock), after: change.after.map(stableBlock),
  });
  return { ...plan, blocks: plan.blocks.map(stableBlock), spaceChanges: plan.spaceChanges?.map(stableChange) };
}
