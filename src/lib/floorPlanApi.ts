import { documentSchema } from "@/lib/validation";
import type { DocumentData } from "@/types/editor";

export const locationId = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
export const defaultPlanLocation = { building: "Terminal 2", floor: "Floor 1" };
export type PlanLocation = typeof defaultPlanLocation;

export function isDefaultPlanLocation({ building, floor }: PlanLocation) {
  return building === defaultPlanLocation.building && floor === defaultPlanLocation.floor;
}

export function planLocationQuery(location: PlanLocation) {
  return isDefaultPlanLocation(location) ? "" : "?" + new URLSearchParams(location);
}

export function readPlanLocation(building?: string | null, floor?: string | null): PlanLocation {
  return { building: building?.trim() || defaultPlanLocation.building, floor: floor?.trim() || defaultPlanLocation.floor };
}

export async function getMockFloorPlan(building: string, floor: string): Promise<DocumentData | null> {
  const response = await fetch("/api/mock/floor-plans/" + locationId(building) + "/" + locationId(floor), {
    signal: AbortSignal.timeout(5_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load floor plan (" + response.status + ")");
  const plan = documentSchema.parse(await response.json());
  if (plan.meta.building !== building || plan.meta.floor !== floor) {
    throw new Error("Floor plan response does not match the requested location");
  }
  return plan;
}
