import { z } from "zod";
import { seedAdmin, seedTenants } from "@/lib/commercialDemo";
import { commercialReport, tenantDirectory, simulateTenantChange, tenantChangeSchema, workspaceSchema } from "@/lib/commercialWorkspace";
import { blankFloorDocument, seedDocument } from "@/lib/seed";

type Context = { params: Promise<{ resource: string }> };
const requestSchema = z.object({ workspace: workspaceSchema, change: tenantChangeSchema.optional() });
const jsonError = (status: number, code: string, message: string) =>
  Response.json({ demo: true, error: { code, message } }, { status });
const notFound = () => jsonError(404, "NOT_FOUND", "Unknown commercial mock resource.");

export async function GET(_request: Request, { params }: Context) {
  const { resource } = await params;
  if (resource !== "tenants" && resource !== "reports") return notFound();
  const workspace = {
    plans: [seedDocument(), blankFloorDocument("Terminal 2", "Floor 2")],
    tenants: seedTenants, expiryDays: seedAdmin.expiryDays,
  };
  return Response.json(resource === "tenants" ? tenantDirectory(workspace) : commercialReport(workspace));
}

export async function POST(request: Request, { params }: Context) {
  const { resource } = await params;
  if (!["tenants", "reports", "tenant-change"].includes(resource)) return notFound();
  try {
    const text = await request.text();
    if (text.length > 2_000_000) return jsonError(413, "SNAPSHOT_TOO_LARGE", "The demo snapshot exceeds 2,000,000 characters.");
    const { workspace, change } = requestSchema.parse(JSON.parse(text));
    if (resource === "tenants") return Response.json(tenantDirectory(workspace));
    if (resource === "reports") return Response.json(commercialReport(workspace));
    if (!change) return jsonError(400, "CHANGE_REQUIRED", "Provide a tenant change.");
    return Response.json(simulateTenantChange(workspace, change));
  } catch (cause) {
    if (cause instanceof z.ZodError || cause instanceof SyntaxError) {
      return jsonError(400, "INVALID_REQUEST", cause instanceof z.ZodError ? cause.issues[0].message : "Invalid JSON.");
    }
    return jsonError(422, "INVALID_CHANGE", cause instanceof Error ? cause.message : "Could not process the workspace.");
  }
}
