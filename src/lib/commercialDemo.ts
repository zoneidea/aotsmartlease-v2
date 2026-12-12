import type { DocumentData, SpaceStatus } from "@/types/editor";
import { blankFloorDocument, seedDocument } from "@/lib/seed";
import { defaultPlanLocation, getMockFloorPlan, isDefaultPlanLocation, locationId, type PlanLocation } from "@/lib/floorPlanApi";
import { editorRepository, storedFloorPlans } from "@/repositories/editorRepository";
import { spaceCodeKey } from "@/lib/spaceCodes";
import { z } from "zod";
import { alertSchema, buildingSchema, defaultAlerts, defaultBuildings, defaultRoles, defaultTerminals, defaultZones, roleSchema, seededLocations, terminalSchema, zoneSchema, type AlertRule, type Building, type RoleGroup, type Terminal, type Zone } from "./adminMaster";
import { prepareAudit, auditStorageKey, type AuditChange } from "./demoAudit";

export type ContractStatus = "Active" | "Expiring" | "Pending" | "Expired";
export type Tenant = {
  id: string; spaceCode: string; tenantName: string; shopName: string; contact: string;
  contractNumber: string; contractStatus: ContractStatus; startDate: string; endDate: string;
  rentalRate: number; areaSqm: number; remark: string; logoDataUrl?: string; minGuaranteeRate?: number;
  location?: PlanLocation;
};
export type DemoUser = { id: string; name: string; email: string; role: string; enabled: boolean; scope?: string };
export type AdminData = {
  users: DemoUser[]; defaultRate: number; expiryDays: number; companyName: string;
  roles: RoleGroup[]; zones: Zone[]; alerts: AlertRule[]; terminals: Terminal[]; buildings: Building[];
};

export function contractSpaceStatus(status: ContractStatus): SpaceStatus {
  if (status === "Pending") return "On Process";
  if (status === "Expired") return "Vacant";
  return "Occupied";
}

export { spaceCodeKey } from "@/lib/spaceCodes";

export function tenantMatchesLocation(tenant: Tenant, location: PlanLocation) {
  const { building, floor } = tenant.location ?? defaultPlanLocation;
  return building === location.building && floor === location.floor;
}

export function currentTenantsBySpace(tenants: Tenant[]) {
  const current = new Map<string, Tenant>();
  for (const tenant of tenants) {
    const code = spaceCodeKey(tenant.spaceCode);
    const previous = current.get(code);
    if (!previous || (previous.contractStatus === "Expired" && tenant.contractStatus !== "Expired")) current.set(code, tenant);
  }
  return current;
}

const TENANTS_KEY = "dmk-tenants-v1";
const ADMIN_KEY = "dmk-admin-v1";

export const seedTenants: Tenant[] = [
  { id: "tenant-r04", spaceCode: "R04", tenantName: "King Power Duty Free", shopName: "Travel Retail", contact: "02-535-1001", contractNumber: "DMK-2026-001", contractStatus: "Active", startDate: "2025-01-01", endDate: "2028-12-31", rentalRate: 980, minGuaranteeRate: 1450, areaSqm: 86, remark: "" },
  { id: "tenant-f09", spaceCode: "F09", tenantName: "Minor Food Group", shopName: "Quick Bites", contact: "02-535-1002", contractNumber: "DMK-2026-002", contractStatus: "Active", startDate: "2025-04-01", endDate: "2027-03-31", rentalRate: 760, minGuaranteeRate: 1850, areaSqm: 68, remark: "" },
  { id: "tenant-l02", spaceCode: "L02", tenantName: "Airport Lounge Co.", shopName: "Premium Lounge", contact: "02-535-1003", contractNumber: "DMK-2026-003", contractStatus: "Active", startDate: "2024-10-01", endDate: "2027-09-30", rentalRate: 1180, areaSqm: 92, remark: "" },
  { id: "tenant-b11", spaceCode: "B11", tenantName: "Siam Exchange", shopName: "Currency Exchange", contact: "02-535-1004", contractNumber: "DMK-2026-004", contractStatus: "Expiring", startDate: "2024-01-01", endDate: "2026-12-31", rentalRate: 840, minGuaranteeRate: 2100, areaSqm: 58, remark: "Renewal discussion in progress" },
  { id: "tenant-k17", spaceCode: "K17", tenantName: "S&P Syndicate", shopName: "Dining Point", contact: "02-535-1005", contractNumber: "DMK-2026-005", contractStatus: "Active", startDate: "2025-01-01", endDate: "2028-01-31", rentalRate: 720, areaSqm: 64, remark: "" },
  { id: "tenant-r18", spaceCode: "R18", tenantName: "Central Retail", shopName: "Retail Corner", contact: "02-535-1006", contractNumber: "DMK-2026-006", contractStatus: "Active", startDate: "2025-07-01", endDate: "2028-06-30", rentalRate: 930, areaSqm: 72, remark: "" },
  { id: "tenant-k20", spaceCode: "K20", tenantName: "Cafe Amazon", shopName: "Gate Café", contact: "02-535-1007", contractNumber: "DMK-2026-007", contractStatus: "Pending", startDate: "2026-12-01", endDate: "2029-11-30", rentalRate: 690, areaSqm: 61, remark: "Awaiting handover" },
  { id: "tenant-k6", spaceCode: "K6", tenantName: "McThai", shopName: "Snack Point", contact: "02-535-1008", contractNumber: "DMK-2026-008", contractStatus: "Active", startDate: "2025-01-01", endDate: "2027-12-31", rentalRate: 710, areaSqm: 52, remark: "" },
  { id: "tenant-k12", spaceCode: "K12", tenantName: "The Coffee Club", shopName: "Coffee Bar", contact: "02-535-1009", contractNumber: "DMK-2026-009", contractStatus: "Active", startDate: "2025-01-01", endDate: "2028-12-31", rentalRate: 750, areaSqm: 70, remark: "" },
  { id: "tenant-k31", spaceCode: "K31", tenantName: "AOT Service Partner", shopName: "Service Desk", contact: "02-535-1010", contractNumber: "DMK-2026-010", contractStatus: "Active", startDate: "2025-01-01", endDate: "2027-12-31", rentalRate: 600, areaSqm: 48, remark: "" },
];

export const seedAdmin: AdminData = {
  companyName: "DMK Airport Commercial Space Management", defaultRate: 700, expiryDays: 90,
  roles: defaultRoles, zones: defaultZones, alerts: defaultAlerts, terminals: defaultTerminals, buildings: defaultBuildings,
  users: [
    { id: "user-admin", name: "Demo Admin", email: "admin@dmk.demo", role: "Admin", enabled: true },
    { id: "user-editor", name: "Space Planner", email: "planner@dmk.demo", role: "Editor", enabled: true },
    { id: "user-viewer", name: "Commercial Viewer", email: "viewer@dmk.demo", role: "Viewer", enabled: true },
  ],
};

export const tenantSchema: z.ZodType<Tenant> = z.object({
  id: z.string(), spaceCode: z.string(), tenantName: z.string(), shopName: z.string(), contact: z.string(),
  contractNumber: z.string(), contractStatus: z.enum(["Active", "Expiring", "Pending", "Expired"]),
  startDate: z.string(), endDate: z.string(), rentalRate: z.number().nonnegative(), areaSqm: z.number().nonnegative(),
  remark: z.string(), logoDataUrl: z.string().optional(), minGuaranteeRate: z.number().nonnegative().optional(),
  location: z.object({ building: z.string(), floor: z.string() }).optional(),
});
const adminSchema: z.ZodType<AdminData> = z.object({
  companyName: z.string().trim().min(1), defaultRate: z.number().nonnegative(), expiryDays: z.number().int().min(1).max(365),
  roles: z.array(roleSchema).min(1).default(defaultRoles),
  zones: z.array(zoneSchema).min(1).default(defaultZones),
  alerts: z.array(alertSchema).default(defaultAlerts),
  terminals: z.array(terminalSchema).default(defaultTerminals),
  buildings: z.array(buildingSchema).default(defaultBuildings),
  users: z.array(z.object({
    id: z.string(), name: z.string().trim().min(1), email: z.string().trim().min(1),
    role: z.string().min(1), enabled: z.boolean(), scope: z.string().optional(),
  })),
});

function readLocal<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    const parsed = schema.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"));
    if (parsed.success) return parsed.data;
  } catch {
    // Unavailable or malformed browser storage falls back to the demo seed.
  }
  return structuredClone(fallback);
}
const tenantsSchema = z.array(tenantSchema);
const loadTenants = () => readLocal(TENANTS_KEY, tenantsSchema, seedTenants);
const loadAdmin = () => readLocal(ADMIN_KEY, adminSchema, seedAdmin);
const compareName = (value: string) => value.trim().toLowerCase();

function unique(values: string[], label: string) {
  if (new Set(values).size !== values.length) throw new Error(`Each ${label} must be unique.`);
}

export function adminUsage() {
  const plans = storedFloorPlans();
  const zones = new Map<string, number>();
  for (const plan of plans) {
    const seen = new Set<string>();
    for (const block of [...plan.blocks, ...(plan.spaceChanges ?? []).flatMap(change => [...change.before, ...change.after])]) {
      const zone = compareName(block.zoning);
      const key = JSON.stringify([zone, block.id]);
      if (seen.has(key)) continue;
      seen.add(key);
      zones.set(zone, (zones.get(zone) ?? 0) + 1);
    }
  }
  const locations = [...seededLocations, ...plans.map(plan => plan.meta), ...loadTenants().map(tenant => tenant.location ?? defaultPlanLocation)];
  return {
    plans,
    zoneCount: (zone: string) => zones.get(compareName(zone)) ?? 0,
    locationInUse: (building: string, floor?: string) => locations.some(location =>
      location.building === building && (floor === undefined || location.floor === floor)),
  };
}

function saveWithAudit(key: string, value: unknown, changes: AuditChange[]) {
  const audit = changes.length ? prepareAudit(changes) : null;
  const previous = localStorage.getItem(key);
  localStorage.setItem(key, JSON.stringify(value));
  try {
    if (audit) localStorage.setItem(auditStorageKey, audit);
  } catch (error) {
    if (previous === null) localStorage.removeItem(key);
    else localStorage.setItem(key, previous);
    throw error;
  }
}

function validateAdmin(next: AdminData, previous: AdminData) {
  unique(next.roles.map(role => role.id), "role ID");
  unique(next.roles.map(role => compareName(role.name)), "role name");
  unique(next.users.map(user => user.id), "user ID");
  unique(next.users.map(user => compareName(user.email)), "email");
  unique(next.zones.map(zone => compareName(zone.name)), "zone name");
  unique(next.alerts.map(rule => String(rule.days)), "alert threshold");
  unique(next.alerts.map(rule => rule.id), "alert ID");
  unique(next.terminals.map(terminal => compareName(terminal.name)), "terminal name");
  unique(next.terminals.map(terminal => terminal.id), "terminal ID");
  unique(next.buildings.map(building => compareName(building.code)), "building code");
  unique(next.buildings.map(building => locationId(building.name)), "building location");
  unique(next.buildings.map(building => building.id), "building ID");
  if (next.users.some(user => !next.roles.some(role => role.id === user.role))) throw new Error("Assign an existing role to each user.");
  if (next.terminals.some(terminal => compareName(terminal.name) === "all")) throw new Error("Choose a terminal name other than All.");
  for (const building of next.buildings) {
    if (!/[a-z0-9]/i.test(building.name) || building.floors.some(floor => !/[a-z0-9]/i.test(floor))) {
      throw new Error("Include a letter A–Z or number in building and floor names.");
    }
    if (!next.terminals.some(terminal => terminal.id === building.terminalId)) throw new Error("Each building requires a terminal.");
    unique(building.floors.map(locationId), "floor location");
  }
  const usage = adminUsage();
  for (const zone of previous.zones) {
    if (usage.zoneCount(zone.name) && !next.zones.some(item => item.name === zone.name)) throw new Error(`${zone.name} is used by a floor plan or its history.`);
  }
  for (const building of previous.buildings) {
    const replacement = next.buildings.find(item => item.id === building.id);
    if (!replacement && (building.floors.length || usage.locationInUse(building.name))) throw new Error(`${building.name} has floors or is in use.`);
    if (replacement && replacement.name !== building.name && usage.locationInUse(building.name)) throw new Error("A building with a plan or lease cannot be renamed.");
    if (building.floors.some(floor => !replacement?.floors.includes(floor) && usage.locationInUse(building.name, floor))) {
      throw new Error("A floor with a plan or lease cannot be removed.");
    }
  }
}

export const commercialDemo = {
  loadTenants: (location?: PlanLocation) => {
    const records = loadTenants();
    return location ? records.filter(tenant => tenantMatchesLocation(tenant, location)) : records;
  },
  saveTenants: (value: Tenant[]) => {
    const before = new Map(loadTenants().map(tenant => [tenant.id, tenant]));
    const after = new Map(value.map(tenant => [tenant.id, tenant]));
    const changes: AuditChange[] = [];
    for (const [id, tenant] of after) {
      const original = before.get(id);
      const fields = Object.keys(tenant).filter(key => JSON.stringify(tenant[key as keyof Tenant]) !== JSON.stringify(original?.[key as keyof Tenant]));
      if (!original || fields.length) changes.push({ area: "Tenants", action: original ? "Updated lease" : "Created lease",
        target: tenant.contractNumber || tenant.spaceCode, detail: original ? fields.join(", ") : tenant.spaceCode });
    }
    for (const [id, tenant] of before) {
      if (!after.has(id)) changes.push({ area: "Tenants", action: "Removed lease", target: tenant.contractNumber || tenant.spaceCode });
    }
    saveWithAudit(TENANTS_KEY, value, changes);
  },
  resetTenants: () => localStorage.removeItem(TENANTS_KEY),
  loadAdmin,
  saveAdmin: (value: AdminData, change: Omit<AuditChange, "area">) => {
    const before = loadAdmin();
    const next = adminSchema.parse(value);
    validateAdmin(next, before);
    if (JSON.stringify(before) !== JSON.stringify(next)) saveWithAudit(ADMIN_KEY, next, [{ ...change, area: "Admin" }]);
    return next;
  },
  loadDocument: async (building = "Terminal 2", floor = "Floor 1"): Promise<DocumentData> => {
    const saved = await editorRepository.load(building, floor);
    if (saved) return saved;
    try {
      const mock = await getMockFloorPlan(building, floor);
      if (mock) return mock;
    } catch {
      // Local demo data remains available if the mock API is offline.
    }
    return isDefaultPlanLocation({ building, floor }) ? seedDocument() : blankFloorDocument(building, floor);
  },
  saveDocument: (document: DocumentData) => editorRepository.save(document, false),
};
