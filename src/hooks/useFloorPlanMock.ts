"use client";

import { useEffect, useState } from "react";
import { floorPlanMockSchema, type FloorPlanMock } from "@/lib/floorPlanMock";

export function useFloorPlanMock(buildingId = "terminal-2", floorId = "floor-1") {
  const [mock, setMock] = useState<FloorPlanMock>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({ buildingId, floorId });
        const response = await fetch("/api/mock/floor-plan/spaces?" + params, { signal: controller.signal });
        if (!response.ok) return;
        const result = floorPlanMockSchema.safeParse(await response.json());
        if (!controller.signal.aborted && result.success &&
          result.data.buildingId === buildingId && result.data.floorId === floorId) setMock(result.data);
      } catch {
        // The saved plan and contract details remain usable without the demo fixtures.
      }
    }
    void load();
    return () => controller.abort();
  }, [buildingId, floorId]);
  return mock?.buildingId === buildingId && mock.floorId === floorId ? mock : undefined;
}
