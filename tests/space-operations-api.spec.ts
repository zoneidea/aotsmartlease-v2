import { expect, test } from "@playwright/test";
import fixture from "../data/seed/space-lineage.json";

const path = "/api/mock/space-operations";
const details = { actor: "Demo Admin", reason: "Verify a design change" };

test("returns immutable signing IDs across merge, restoration and a different split", async ({ request }) => {
  const merged = await request.post(`${path}/merge`, { data: {
    ...details, scenario: "before", sourceSpaceIds: ["A-101", "B-102"],
  } });
  expect(merged.status()).toBe(200);
  const data = await merged.json();
  expect(data.change.before.map((space: { geometry: { type: string } }) => space.geometry.type)).toEqual(["rectangle", "polygon"]);
  expect(data.resultSpaceIds).toEqual(["N01"]);
  const area = await request.post(`${path}/space-history`, { data: { plan: data.plan, spaceId: "a-101" } });
  expect(await area.json()).toMatchObject({ status: "merged", currentSpaceIds: ["N01"] });
  const split = await request.post(`${path}/split`, { data: {
    ...details, plan: data.plan, sourceSpaceId: "N01", restoreOriginal: true,
  } });
  expect(split.status()).toBe(200);
  expect(await split.json()).toMatchObject({ resultSpaceIds: ["A-101", "B-102"], change: { restoresMergeId: data.change.id } });
  const repartitioned = await request.post(`${path}/split`, { data: {
    ...details, plan: data.plan, sourceSpaceId: "N01", pieces: fixture.newPieces,
  } });
  expect(repartitioned.status()).toBe(200);
  expect(await repartitioned.json()).toMatchObject({ resultSpaceIds: ["N02", "N03"] });

  for (const [scenario, currentSpaceIds] of [["merged", ["N01"]], ["restored", ["A-101"]], ["resplit", ["N02", "N03"]]] as const) {
    const history = await request.get(`${path}/contract-history?scenario=${scenario}&spaceId=A-101`);
    expect(history.status()).toBe(200);
    expect(await history.json()).toMatchObject({ contracts: [{ contractSpaceId: "A-101", currentSpaceIds }] });
  }
});

test("rejects a split that leaves a gap", async ({ request }) => {
  const reply = await request.post(`${path}/split`, { data: {
    ...details, scenario: "merged", sourceSpaceId: "N01",
    pieces: [
      [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 0, y: 20 }],
      [{ x: 40, y: 0 }, { x: 60, y: 0 }, { x: 40, y: 20 }],
    ],
  } });
  expect(reply.status()).toBe(422);
});
