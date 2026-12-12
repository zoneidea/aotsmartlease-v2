import { z } from "zod";
import fixture from "../../data/seed/floor-plan-insights.json";
import trendFixture from "../../data/seed/commercial-report.json";
import billingFixture from "../../data/seed/lease-billing.json";
import { contractSpaceStatus, currentTenantsBySpace, spaceCodeKey, tenantMatchesLocation, tenantSchema, type Tenant } from "./commercialDemo";
import { isDefaultPlanLocation } from "./floorPlanApi";
import { floorPlanMockSchema } from "./floorPlanMock";
import { knownSpaces, traceSpace } from "./spaceLineage";
import { contractHistory, floorContracts } from "./spaceContracts";
import { documentSchema } from "./validation";
import type { DocumentData } from "@/types/editor";

export const workspaceSchema = z.object({
  plans: z.array(documentSchema).min(1).max(100), tenants: z.array(tenantSchema).max(10000),
  expiryDays: z.number().int().min(1).max(365),
});
export const tenantChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), tenant: tenantSchema }),
  z.object({ action: z.literal("remove"), id: z.string().min(1) }),
]);
export type CommercialWorkspace = z.infer<typeof workspaceSchema>;
export type TenantChange = z.infer<typeof tenantChangeSchema>;

const insights = floorPlanMockSchema.parse(fixture);
const billing = z.record(z.string(), z.object({
  contractNumber: z.string(),
  deposit: z.object({ status: z.enum(["Paid", "Pending"]), months: z.number().int().positive() }),
  latestInvoice: z.object({ number: z.string(), status: z.enum(["Open", "Settled"]) }),
  fireSafetyValidUntil: z.iso.date(),
})).parse(billingFixture);
const bangkokDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" });
const earnsRent = (tenant: Tenant) => ["Active", "Expiring"].includes(tenant.contractStatus);
export const monthlyLeaseRent = (tenant: Tenant) => tenant.areaSqm * tenant.rentalRate;

export function leaseDaysUntilEnd(tenant: Tenant, asOf: string) {
  if (!tenant.endDate || !earnsRent(tenant)) return null;
  const days = (Date.parse(tenant.endDate) - Date.parse(asOf)) / 86_400_000;
  return Number.isFinite(days) ? days : null;
}

function directory(workspace: CommercialWorkspace, asOf = bangkokDate.format(new Date())) {
  const rows = workspace.plans.flatMap(plan => {
    const spaces = knownSpaces(plan);
    const location = { building: plan.meta.building, floor: plan.meta.floor };
    return workspace.tenants.filter(tenant => tenantMatchesLocation(tenant, location)).map(tenant => ({
      tenant, location, zoning: spaces.get(spaceCodeKey(tenant.spaceCode))?.zoning ?? null,
      daysUntilEnd: leaseDaysUntilEnd(tenant, asOf), monthlyRent: monthlyLeaseRent(tenant),
    }));
  });
  return { demo: true as const, asOf, rows, locations: workspace.plans.map(({ meta: { building, floor } }) => ({ building, floor })) };
}

export function tenantDirectory(workspace: CommercialWorkspace) {
  const base = directory(workspace);
  return { ...base, photos: insights.photos, rows: base.rows.map(row => {
    const sample = billing[row.tenant.id];
    return {
      ...row,
      photoId: insights.photoByZoning[row.zoning ?? "Others"] ?? "retail",
      billing: sample?.contractNumber === row.tenant.contractNumber ? sample : null,
    };
  }) };
}

function floorMetrics(plan: DocumentData, tenants: Tenant[]) {
  const active = currentTenantsBySpace(tenants);
  const inherited = new Map<string, Tenant>();
  const allocated = new Map<string, string>();
  for (const tenant of active.values()) {
    const current = traceSpace(plan, tenant.spaceCode).currentSpaces;
    if (current.length) allocated.set(tenant.id, current[0].zoning);
    if (tenant.contractStatus === "Expired") continue;
    for (const space of current) {
      const code = spaceCodeKey(space.spaceCode);
      const prior = inherited.get(code);
      if (!prior || prior.contractStatus === "Pending") inherited.set(code, tenant);
    }
  }
  const spaces = plan.blocks.map(space => {
    const key = spaceCodeKey(space.spaceCode);
    const tenant = inherited.get(key) ?? active.get(key);
    return { id: space.id, name: space.name, spaceCode: space.spaceCode, zoning: space.zoning,
      status: tenant ? contractSpaceStatus(tenant.contractStatus) : space.status,
      tenant: active.get(key) ?? null, building: plan.meta.building, floor: plan.meta.floor };
  });
  const occupied = spaces.filter(space => space.status === "Occupied").length;
  const inProcess = spaces.filter(space => space.status === "On Process").length;
  return { spaces, occupied, inProcess, vacant: spaces.length - occupied - inProcess, allocated };
}

export function commercialReport(workspace: CommercialWorkspace, asOf = bangkokDate.format(new Date())) {
  const { rows } = directory(workspace, asOf);
  const zonings = new Map<string, { zoning: string; area: number; rent: number }>();
  const metrics = workspace.plans.map(plan => {
    const { spaces, occupied, inProcess, vacant, allocated } = floorMetrics(plan, workspace.tenants.filter(t => tenantMatchesLocation(t, plan.meta)));
    return { plan, spaces, occupied, inProcess, vacant, allocated };
  });
  const occupied = metrics.reduce((sum, floor) => sum + floor.occupied, 0);
  const vacant = metrics.reduce((sum, floor) => sum + floor.vacant, 0);
  const spaces = metrics.flatMap(floor => floor.spaces);
  const allocatedRentRows = rows.filter(row => earnsRent(row.tenant) && metrics.some(floor => floor.allocated.has(row.tenant.id)));
  const area = allocatedRentRows.reduce((sum, row) => sum + row.tenant.areaSqm, 0);
  const rent = allocatedRentRows.reduce((sum, row) => sum + row.monthlyRent, 0);
  const guaranteed = allocatedRentRows.filter(row => row.tenant.minGuaranteeRate !== undefined);
  const guaranteedArea = guaranteed.reduce((sum, row) => sum + row.tenant.areaSqm, 0);
  const minGuaranteeAverage = guaranteedArea ?
    guaranteed.reduce((sum, row) => sum + row.tenant.areaSqm * (row.tenant.minGuaranteeRate ?? 0), 0) / guaranteedArea : null;
  for (const row of allocatedRentRows) {
    const zoning = metrics.map(floor => floor.allocated.get(row.tenant.id)).find(Boolean) ?? row.zoning ?? "Others";
    const totals = zonings.get(zoning) ?? { zoning, area: 0, rent: 0 };
    zonings.set(zoning, { ...totals, area: totals.area + row.tenant.areaSqm, rent: totals.rent + row.monthlyRent });
  }
  const expiry = [30, 60, 90].map(window => {
    const matches = rows.filter(row => row.daysUntilEnd !== null && row.daysUntilEnd >= 0 && row.daysUntilEnd <= window);
    return { window, count: matches.length, rent: matches.reduce((sum, row) => sum + row.monthlyRent, 0) };
  });
  const expiryBands = [{ from: 0, to: 30 }, { from: 31, to: 60 }, { from: 61, to: 90 }].map(({ from, to }) => {
    const leases = rows.filter(row => row.daysUntilEnd !== null && row.daysUntilEnd >= from && row.daysUntilEnd <= to)
      .sort((a, b) => (a.daysUntilEnd ?? 0) - (b.daysUntilEnd ?? 0));
    return { from, to, count: leases.length, rent: leases.reduce((sum, row) => sum + row.monthlyRent, 0),
      leases: leases.map(({ tenant }) => ({ spaceCode: tenant.spaceCode, shopName: tenant.shopName })) };
  });
  const hasTrend = workspace.plans.some(plan => isDefaultPlanLocation(plan.meta));
  const contracts = workspace.plans.flatMap(plan => {
    const records = floorContracts(plan, workspace.tenants.filter(tenant => tenantMatchesLocation(tenant, plan.meta)), isDefaultPlanLocation(plan.meta) ? insights : undefined);
    return contractHistory(plan, records).map(entry => ({ ...entry, location: { building: plan.meta.building, floor: plan.meta.floor } }));
  });
  const attention = rows.filter(({ tenant, daysUntilEnd }) => tenant.contractStatus === "Expiring" || tenant.contractStatus === "Pending" ||
    (daysUntilEnd !== null && daysUntilEnd >= 0 && daysUntilEnd <= workspace.expiryDays)).sort((a, b) => a.tenant.endDate.localeCompare(b.tenant.endDate));
  return { demo: true as const, asOf, rent, area, occupied, vacant, total: spaces.length, minGuaranteeAverage,
    occupancy: spaces.length ? Math.round(occupied / spaces.length * 100) : 0,
    spaces, rows, expiry, expiryBands, attention, contracts, zonings: [...zonings.values()].sort((a, b) => b.rent - a.rent),
    floors: metrics.map(({ plan, spaces, occupied, vacant, inProcess }) => ({
      building: plan.meta.building, floor: plan.meta.floor, total: spaces.length, occupied, vacant, inProcess,
    })),
    trend: hasTrend ? trendFixture.monthlyRevenue : [],
    trendYear: trendFixture.year,
    trendTargetThb: hasTrend ? trendFixture.monthlyTargetThb : null,
  };
}

export function simulateTenantChange(workspace: CommercialWorkspace, change: TenantChange) {
  const previous = workspace.tenants.find(tenant => tenant.id === (change.action === "save" ? change.tenant.id : change.id));
  if (!previous && change.action === "remove") throw new Error("This tenant no longer exists.");
  const next = change.action === "save" ? { ...change.tenant, contractNumber: change.tenant.contractNumber.trim() } : undefined;
  const identity = previous ?? next!;
  const plan = workspace.plans.find(plan => tenantMatchesLocation(identity, plan.meta));
  if (!plan) throw new Error("This floor could not be found.");
  const key = spaceCodeKey(identity.spaceCode);
  const current = plan.blocks.find(space => spaceCodeKey(space.spaceCode) === key);
  if (!previous && !current) throw new Error("Choose an active space on this floor.");
  if (!next && plan.spaceChanges?.some(event => [...event.before, ...event.after].some(space => spaceCodeKey(space.spaceCode) === key))) {
    throw new Error("Contracts linked to Merge / Split history must be retained.");
  }
  if (next) {
    if (!next.id.trim() || !next.tenantName.trim() || !next.shopName.trim() ||
      (next.startDate && !z.iso.date().safeParse(next.startDate).success) ||
      (next.endDate && !z.iso.date().safeParse(next.endDate).success) ||
      (next.startDate && next.endDate && next.startDate > next.endDate)) throw new Error("Review the tenant information and lease dates.");
    if (previous && (spaceCodeKey(previous.spaceCode) !== spaceCodeKey(next.spaceCode) || !tenantMatchesLocation(next, plan.meta))) {
      throw new Error("A saved contract keeps its original space and floor.");
    }
    if (next.contractNumber && workspace.tenants.some(tenant => tenant.id !== next.id &&
      spaceCodeKey(tenant.contractNumber) === spaceCodeKey(next.contractNumber))) throw new Error("This contract number is already in use.");
    if (!previous && workspace.tenants.some(tenant => tenantMatchesLocation(tenant, plan.meta) && tenant.contractStatus !== "Expired" &&
      traceSpace(plan, tenant.spaceCode).currentSpaces.some(space => spaceCodeKey(space.spaceCode) === key))) {
      throw new Error("An existing contract is linked to this space.");
    }
  }
  const location = { building: plan.meta.building, floor: plan.meta.floor };
  const remaining = workspace.tenants.filter(tenant => tenant.id !== previous?.id);
  const status = next ? contractSpaceStatus(next.contractStatus) :
    remaining.some(tenant => tenantMatchesLocation(tenant, location) && spaceCodeKey(tenant.spaceCode) === key && earnsRent(tenant)) ? "Occupied" : "Vacant";
  return {
    demo: true as const, tenant: next ?? null, previousId: previous?.id ?? null, location,
    statusChange: current ? { id: current.id, spaceCode: current.spaceCode, status } : null,
  };
}
