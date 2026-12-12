import { blankFloorDocument, seedDocument } from "@/lib/seed";
import { documentSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ buildingId: string; floorId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { buildingId, floorId } = await params;
  if (buildingId !== "terminal-2" || !["floor-1", "floor-2"].includes(floorId)) {
    return Response.json({ error: { code: "FLOOR_PLAN_NOT_FOUND", message: "No demo floor plan exists for this location." } }, { status: 404 });
  }

  const plan = floorId === "floor-1"
    ? seedDocument()
    : blankFloorDocument("Terminal 2", "Floor 2");
  return Response.json(documentSchema.parse(plan));
}
