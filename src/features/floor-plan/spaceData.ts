import { commercialDemo, contractSpaceStatus, spaceCodeKey, tenantMatchesLocation, type Tenant } from "@/lib/commercialDemo";
import type { PlanLocation } from "@/lib/floorPlanApi";
import { z } from "zod";
import { traceSpace } from "@/lib/spaceLineage";
import { createBlockId } from "@/lib/seed";
import type { Block } from "@/types/editor";

export const spaceStatuses = ["Occupied", "Vacant", "On Process"] as const;
const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const thaiDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" });
export const money = new Intl.NumberFormat("en-TH", { style: "currency", currency: "THB", maximumFractionDigits: 2 });
export const quantity = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateLabel.format(date) : "—";
}

export function daysUntilExpiry(tenant?: Tenant) {
  if (!tenant?.endDate || (tenant.contractStatus !== "Active" && tenant.contractStatus !== "Expiring")) return null;
  const remaining = (Date.parse(tenant.endDate) - Date.parse(thaiDay.format(new Date()))) / 86_400_000;
  return Number.isFinite(remaining) ? Math.floor(remaining) : null;
}

export function displayedStatus(space: Block, tenant?: Tenant) {
  return tenant ? contractSpaceStatus(tenant.contractStatus) : space.status;
}

export type LeaseInput = Pick<Tenant, "tenantName" | "shopName" | "contact" | "contractNumber" | "startDate" | "endDate" | "rentalRate" | "areaSqm" | "remark">;

const isoDate = z.iso.date();

export async function issueDemoLease(location: PlanLocation, spaceId: string, value: LeaseInput) {
  const plan = await commercialDemo.loadDocument(location.building, location.floor);
  const space = plan.blocks.find(block => block.id === spaceId && block.visible);
  if (!space || space.status !== "Vacant") throw new Error("This space is no longer available for a contract.");
  const tenants = commercialDemo.loadTenants();
  if (tenants.some(tenant => tenantMatchesLocation(tenant, location) &&
    (spaceCodeKey(tenant.spaceCode) === spaceCodeKey(space.spaceCode) ||
      (tenant.contractStatus !== "Expired" && traceSpace(plan, tenant.spaceCode).currentSpaces.some(current => current.id === space.id))))) {
    throw new Error("A tenant record already exists for this space.");
  }
  const tenantName = value.tenantName.trim();
  const shopName = value.shopName.trim();
  const contractNumber = value.contractNumber.trim();
  if (!tenantName || !shopName || !contractNumber) throw new Error("Enter the tenant, shop, and contract number.");
  if (tenants.some(tenant => tenant.contractNumber.trim().toLowerCase() === contractNumber.toLowerCase())) {
    throw new Error("This contract number is already in use.");
  }
  if (!isoDate.safeParse(value.startDate).success || !isoDate.safeParse(value.endDate).success || value.endDate < value.startDate) {
    throw new Error("Enter both dates with the end date on or after the start date.");
  }
  if (!Number.isFinite(value.areaSqm) || value.areaSqm <= 0 || !Number.isFinite(value.rentalRate) || value.rentalRate < 0) {
    throw new Error("Enter a positive area and a non-negative rental rate.");
  }
  const lease: Tenant = {
    ...value, tenantName, shopName, contractNumber,
    id: createBlockId(), spaceCode: space.spaceCode, location, contractStatus: "Pending",
  };
  commercialDemo.saveTenants([...tenants, lease]);
}
