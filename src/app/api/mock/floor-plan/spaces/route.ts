import fixture from "../../../../../../data/seed/floor-plan-insights.json";
import { floorPlanMockSchema } from "@/lib/floorPlanMock";

export function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const buildingId = query.get("buildingId") ?? "terminal-2";
  const floorId = query.get("floorId") ?? "floor-1";
  if (buildingId !== "terminal-2" || !["floor-1", "floor-2"].includes(floorId)) {
    return Response.json({ error: { code: "FLOOR_NOT_FOUND", message: "No demo floor exists for this location." } }, { status: 404 });
  }
  const data = floorPlanMockSchema.parse(fixture);
  return Response.json({
    ...data,
    buildingId,
    floorId,
    spaces: floorId === "floor-1" ? data.spaces : [],
  });
}
