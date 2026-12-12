import { describe, expect, it } from "vitest";
import { backgroundPlacement, fitView, gridStep, legacyCanvas, planBounds, planFrame, resolvePlanSize, spaceExtent, zoomAt } from "./planView";
import { seedDocument } from "./seed";

describe("reference drawing coordinates", () => {
  const doc = seedDocument();
  it("fits the native drawing inside a phone viewport without clipping", () => {
    const view = fitView({width: 360, height: 480}, doc.canvas!);
    expect(view.pan.x).toBeCloseTo(16);
    expect(doc.canvas!.width * view.zoom + view.pan.x).toBeCloseTo(344);
    expect(view.pan.y).toBeGreaterThan(0);
  });
  it("keeps the pointer anchored when zoom reaches the limit", () => {
    const view = zoomAt(4, {x: -100, y: 50}, {x: 300, y: 250}, 12);
    expect((300 - view.pan.x) / view.zoom).toBe(100);
    expect((250 - view.pan.y) / view.zoom).toBe(50);
  });
  it("preserves the image proportions after rotation and the placement of older uploads", () => {
    const bg = {...doc.background!, rotation: 90};
    const placed = backgroundPlacement(bg, doc.canvas!);
    expect(placed.width).toBeCloseTo(doc.canvas!.height);
    expect(placed.width / placed.height).toBeCloseTo(bg.width / bg.height);
    const legacy = backgroundPlacement({...bg, keepAspect: undefined}, legacyCanvas);
    expect(legacy).toMatchObject({...legacyCanvas, origin: {x: 0, y: 0}, offsetX: 0, offsetY: 0});
  });
  it("locates rotated spaces by their visible extent", () => {
    const block = doc.blocks[0], g = block.geometry;
    const extent = spaceExtent({...block, geometry: {...g, rotation: 90}});
    expect(extent.x).toBeCloseTo(g.x - g.height);
    expect(extent.width).toBeCloseTo(g.height);
    expect(extent.height).toBeCloseTo(g.width);
  });
  it("resizes an image without changing the world grid or the uploaded image pixels", () => {
    const frame = planFrame({ ...doc, background: { ...doc.background!, realSizeM: { width: 308, height: 92.8 } } });
    expect(frame).toMatchObject({ width: 3080, height: 928, origin: { x: 3080, y: 1392 } });
    expect(gridStep(100)).toEqual({ x: 10, y: 10 });
    expect(gridStep(1000)).toEqual({ x: 100, y: 100 });
  });
  it("keeps the current proportions for a single dimension and accepts two independent dimensions", () => {
    const current = { width: 80, height: 40 };
    expect(resolvePlanSize(current, 40)).toEqual({ width: 40, height: 20 });
    expect(resolvePlanSize(current, undefined, 25)).toEqual({ width: 50, height: 25 });
    expect(resolvePlanSize(current, 40, 30)).toEqual({ width: 40, height: 30 });
    expect(resolvePlanSize(current, undefined, 9000)).toBeNull();
  });
  it("uses the bounds and origin of the drawn outline without an uploaded image", () => {
    const frame = planFrame({ ...doc, background: null, outline: {
      points: [{ x: -20, y: 10 }, { x: 100, y: 10 }, { x: 100, y: 70 }, { x: 20, y: 45 }, { x: -20, y: 70 }],
      realSizeM: { width: 12, height: 3 },
    } });
    expect(planBounds(frame)).toEqual({ x: -20, y: 10, width: 120, height: 30 });
    expect(frame.points?.[3]).toEqual({ x: 40, y: 17.5 });
  });
});
