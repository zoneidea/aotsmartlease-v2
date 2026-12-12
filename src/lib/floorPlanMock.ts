import { z } from "zod";

const photo = z.object({
  url: z.string().min(1), alt: z.string().min(1), author: z.string().min(1),
  sourceUrl: z.url(), license: z.string().min(1), licenseUrl: z.url(),
});
const utilitySystem = z.object({
  kind: z.enum(["power", "water", "cooling", "exhaust"]),
  name: z.string(), reference: z.string(), reading: z.number().nonnegative().nullable(), unit: z.string().nullable(),
  status: z.enum(["Normal", "Active", "Available", "Offline"]),
  route: z.array(z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)])).min(2),
});
const space = z.object({
  spaceId: z.string().min(1), photoId: z.string().optional(),
  revenue: z.array(z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), amountThb: z.number().nonnegative() })),
  utility: z.object({ widthM: z.number().positive(), lengthM: z.number().positive(), systems: z.array(utilitySystem) }).nullable(),
  leaseHistory: z.array(z.object({
    id: z.string().min(1), contractNumber: z.string(), tenantName: z.string(),
    startDate: z.iso.date(), endDate: z.iso.date(), monthlyRentThb: z.number().nonnegative(),
  })),
});

export const floorPlanMockSchema = z.object({
  schemaVersion: z.literal(1), demo: z.literal(true), currency: z.literal("THB"),
  buildingId: z.string().optional(), floorId: z.string().optional(),
  photos: z.record(z.string(), photo), photoByZoning: z.record(z.string(), z.string()), spaces: z.array(space),
});

export type FloorPlanMock = z.infer<typeof floorPlanMockSchema>;
export type SpaceInsights = z.infer<typeof space>;
export type ShopPhoto = z.infer<typeof photo>;
