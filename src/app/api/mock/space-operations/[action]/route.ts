import { z } from "zod";
import { contractHistory } from "@/lib/spaceContracts";
import { assertSpaceIdentity, mergeSpaces, spaceHistory, splitSpaceGeometry } from "@/lib/spaceLineage";
import { lineageFixture, lineageScenarios } from "@/lib/spaceLineageMock";
import { documentSchema } from "@/lib/validation";

type Context = { params: Promise<{ action: string }> };
const scenarioSchema = z.enum(lineageScenarios);
const code = z.string().trim().min(1).max(100);
const point = z.object({ x: z.number().min(-1e6).max(1e6), y: z.number().min(-1e6).max(1e6) });
const contract = z.object({
  id: z.string().min(1), spaceCode: code, contractNumber: z.string(), tenantName: z.string(),
  startDate: z.union([z.iso.date(), z.literal("")]), endDate: z.union([z.iso.date(), z.literal("")]),
  monthlyRentThb: z.number().nonnegative(), status: z.string(),
});
const payload = z.object({ plan: documentSchema.optional(), scenario: scenarioSchema.optional() });
const mutation = payload.extend({
  actor: z.string().trim().min(1).max(100), reason: z.string().trim().min(1).max(500),
  reservedSpaceIds: z.array(code).max(25000).default([]),
});
const mergePayload = mutation.extend({ sourceSpaceIds: z.array(code).min(2).max(100) });
const splitPayload = mutation.extend({
  sourceSpaceId: code, restoreOriginal: z.literal(true).optional(),
  pieces: z.array(z.array(point).min(3).max(4096)).min(2).max(100).optional(),
}).refine(body => Boolean(body.restoreOriginal) !== Boolean(body.pieces), {
  message: "Provide either restoreOriginal or pieces.",
});
const historyPayload = payload.extend({ spaceId: code.optional(), contracts: z.array(contract).optional() });

function error(status: number, code: string, message: string) {
  return Response.json({ demo: true, error: { code, message } }, { status });
}

export async function GET(request: Request, { params }: Context) {
  const { action } = await params;
  if (!["fixtures", "space-history", "contract-history"].includes(action)) return error(404, "NOT_FOUND", "Unknown GET operation.");
  const query = new URL(request.url).searchParams;
  const scenario = scenarioSchema.safeParse(query.get("scenario") ?? "merged");
  if (!scenario.success) return error(400, "INVALID_SCENARIO", "Select before, merged, restored or resplit.");
  const { plan, contracts } = lineageFixture(scenario.data);
  if (action === "fixtures") return Response.json({ demo: true, scenario: scenario.data, plan, contracts });
  return respondHistory(action, plan, contracts, query.get("spaceId")?.trim());
}

function respondHistory(action: string, plan: ReturnType<typeof lineageFixture>["plan"], contracts: ReturnType<typeof contract.parse>[], spaceId?: string) {
  if (action === "space-history") {
    if (!spaceId) return error(400, "SPACE_ID_REQUIRED", "Enter the Space ID.");
    const result = spaceHistory(plan, spaceId);
    return result ? Response.json({ demo: true, ...result }) : error(404, "SPACE_NOT_FOUND", "Unknown Space ID.");
  }
  return Response.json({ demo: true, contracts: contractHistory(plan, contracts, spaceId) });
}

export async function POST(request: Request, { params }: Context) {
  const { action } = await params;
  if (!["merge", "split", "space-history", "contract-history"].includes(action)) return error(404, "NOT_FOUND", "Unknown POST operation.");
  try {
    const text = await request.text();
    if (text.length > 2_000_000) return error(413, "REQUEST_TOO_LARGE", "Send a plan without image bytes.");
    const input: unknown = JSON.parse(text);
    const schema = action === "merge" ? mergePayload : action === "split" ? splitPayload : historyPayload;
    const parsed = schema.parse(input);
    if (Boolean(parsed.plan) === Boolean(parsed.scenario)) return error(400, "PLAN_REQUIRED", "Provide either a plan or a demo scenario.");
    const demonstration = parsed.scenario && lineageFixture(parsed.scenario);
    const plan = parsed.plan ?? (demonstration || lineageFixture("before")).plan;
    assertSpaceIdentity(plan);
    if (action === "space-history" || action === "contract-history") {
      const history = historyPayload.parse(input);
      return respondHistory(action, plan, history.contracts ?? (demonstration ? demonstration.contracts : []), history.spaceId);
    }
    const result = action === "merge" ? (() => {
      const body = mergePayload.parse(input);
      return mergeSpaces(plan, body.sourceSpaceIds, body, body.reservedSpaceIds);
    })() : (() => {
      const body = splitPayload.parse(input);
      return splitSpaceGeometry(plan, body.sourceSpaceId, body.restoreOriginal ? { restore: true } : { pieces: body.pieces! }, body, body.reservedSpaceIds);
    })();
    return Response.json({ demo: true, ...result, sourceSpaceIds: result.change.before.map(space => space.spaceCode),
      resultSpaceIds: result.change.after.map(space => space.spaceCode) });
  } catch (cause) {
    if (cause instanceof SyntaxError || cause instanceof z.ZodError) {
      return error(400, "INVALID_REQUEST", cause instanceof z.ZodError ? cause.issues[0].message : "Invalid JSON.");
    }
    return error(422, "INVALID_SPACE_CHANGE", cause instanceof Error ? cause.message : "Could not process these spaces.");
  }
}
