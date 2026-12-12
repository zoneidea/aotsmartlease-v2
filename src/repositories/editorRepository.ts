import type { DocumentData } from "@/types/editor";
import { defaultPlanLocation, locationId, type PlanLocation } from "@/lib/floorPlanApi";
import { documentSchema } from "@/lib/validation";
import { seedDocument } from "@/lib/seed";
import { spaceCodeKey } from "@/lib/spaceCodes";
import { assertPreservesSpaceHistory, assertSpaceIdentity, knownSpaces } from "@/lib/spaceLineage";
import { backgroundRepository } from "@/services/backgroundRepository";
import { recordAudit, type AuditChange } from "@/lib/demoAudit";

const KEY = "dmk-floorplan-document-v1";
const ACTIVE_KEY = "dmk-floorplan-active-location-v1";
const locationKey = ({ building, floor }: PlanLocation) => `${KEY}:${locationId(building)}:${locationId(floor)}`;
const assetKey = (location: PlanLocation) => "background:" + locationKey(location);
const sameLocation = (a: PlanLocation, b: PlanLocation) => a.building === b.building && a.floor === b.floor;
const different = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

function planAudit(previous: DocumentData | null, next: DocumentData): AuditChange[] {
  const target = `${next.meta.building} / ${next.meta.floor}`;
  const before = new Map(previous?.blocks.map(block => [block.id, block]));
  const after = new Map(next.blocks.map(block => [block.id, block]));
  const codes = [...next.blocks.filter(block => different(before.get(block.id), block)),
    ...(previous?.blocks ?? []).filter(block => !after.has(block.id))].map(block => block.spaceCode);
  const sections = (["background", "canvas", "outline", "facilities", "settings", "spaceChanges"] as const)
    .filter(key => different(previous?.[key], next[key]));
  const metadataChanged = previous && (previous.meta.projectName !== next.meta.projectName || previous.meta.version !== next.meta.version);
  const details = [...(codes.length ? [`Spaces: ${[...new Set(codes)].join(", ")}`] : []), ...sections,
    ...(metadataChanged ? ["plan metadata"] : [])];
  const published = next.meta.published && !previous?.meta.published;
  if (previous && !details.length && previous.meta.published === next.meta.published) return [];
  const changes: AuditChange[] = [{
    area: "Editor", action: published ? "Published floor plan" : "Saved floor plan", target, detail: details.join(" · ") || undefined,
  }];
  const priorEvents = new Map(previous?.spaceChanges?.map(change => [change.id, change]));
  for (const change of next.spaceChanges ?? []) {
    const prior = priorEvents.get(change.id);
    if (prior && !different(prior, change)) continue;
    changes.push({ area: "Editor", action: change.reverted ? "Reverted space change" : change.kind === "merge" ? "Merged spaces" : "Split space",
      target, detail: `${change.before.map(space => space.spaceCode).join(", ")} → ${change.after.map(space => space.spaceCode).join(", ")} · ${change.reason}` });
  }
  return changes;
}

function readDocument(key: string) {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const parsed = documentSchema.safeParse(JSON.parse(raw));
  return parsed.success ? parsed.data : null;
}

async function restoreBackground(data: DocumentData, legacy = false) {
  if (!data.background || data.background.dataUrl) return data;
  try {
    data.background.dataUrl = await backgroundRepository.load(assetKey(data.meta)) ??
      (legacy ? await backgroundRepository.load("current") : null) ?? "";
  } catch {
    // The plan geometry is still usable if browser image storage is unavailable.
  }
  return data;
}

async function saveLocation(data: DocumentData) {
  const slim = { ...data, background: data.background ? { ...data.background, dataUrl: "" } : null };
  if (data.background) await backgroundRepository.store(data.background.dataUrl || null, assetKey(data.meta));
  localStorage.setItem(locationKey(data.meta), JSON.stringify(slim));
  return slim;
}

export function storedFloorPlans() {
  const documents = new Map<string, DocumentData>();
  const read = (key: string) => {
    try {
      const doc = readDocument(key);
      if (doc) documents.set(locationKey(doc.meta), doc);
    } catch {
      // Other saved floors can still be checked if this entry cannot be decoded.
    }
  };

  // Prefer scoped documents over the legacy copy of the last saved floor.
  read(KEY);
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(KEY + ":")) read(key);
  }
  if (!documents.has(locationKey(defaultPlanLocation))) {
    documents.set(locationKey(defaultPlanLocation), seedDocument());
  }

  return [...documents.values()];
}

export function otherFloorSpaceCodes(location: PlanLocation) {
  const codes = new Map<string, PlanLocation>();
  for (const doc of storedFloorPlans()) {
    if (locationKey(doc.meta) === locationKey(location)) continue;
    const { building, floor } = doc.meta;
    for (const code of knownSpaces(doc).keys()) codes.set(code, { building, floor });
  }
  return codes;
}

export function spaceCodeConflict(code: string, otherFloors: ReadonlyMap<string, PlanLocation>) {
  const location = otherFloors.get(spaceCodeKey(code));
  return location ? `Space ID "${code.trim()}" is already used on ${location.building} / ${location.floor}.` : null;
}

export function assertUniqueSpaceCodes(doc: DocumentData) {
  assertSpaceIdentity(doc);
  const otherFloors = otherFloorSpaceCodes(doc.meta);
  for (const block of knownSpaces(doc).values()) {
    const conflict = spaceCodeConflict(block.spaceCode, otherFloors);
    if (conflict) throw new Error(conflict);
  }
}

async function writePlan<T>(write: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request(KEY, write) : write();
}

export const editorRepository = {
  async load(building = defaultPlanLocation.building, floor = defaultPlanLocation.floor): Promise<DocumentData | null> {
    try {
      const location = { building, floor };
      const saved = readDocument(locationKey(location));
      if (saved && sameLocation(saved.meta, location)) return await restoreBackground(saved);
      const legacy = readDocument(KEY);
      return legacy && sameLocation(legacy.meta, location) ? await restoreBackground(legacy, true) : null;
    } catch {
      return null;
    }
  },

  async loadLast(): Promise<DocumentData | null> {
    try {
      const active = JSON.parse(localStorage.getItem(ACTIVE_KEY) ?? "null");
      if (typeof active?.building === "string" && typeof active.floor === "string") {
        const saved = await this.load(active.building, active.floor);
        if (saved) return saved;
      }
      const legacy = readDocument(KEY);
      if (legacy) return await this.load(legacy.meta.building, legacy.meta.floor);
    } catch {
      // Fall back to the default floor if the location pointer is invalid.
    }
    return this.load();
  },

  save: (data: DocumentData, rememberLocation = true) => writePlan(async () => {
    const parsed = documentSchema.parse(data);
    assertUniqueSpaceCodes(parsed);
    const previous = await editorRepository.load(parsed.meta.building, parsed.meta.floor);
    if (previous) assertPreservesSpaceHistory(previous, parsed);
    let legacy: DocumentData | null = null;
    try { legacy = readDocument(KEY); } catch { /* Ignore invalid legacy JSON. */ }
    if (rememberLocation && legacy && !sameLocation(legacy.meta, parsed.meta) && !readDocument(locationKey(legacy.meta))) {
      await saveLocation(await restoreBackground(legacy, true));
    }
    const slim = await saveLocation(parsed);
    if (rememberLocation) {
      localStorage.setItem(KEY, JSON.stringify(slim));
      const { building, floor } = parsed.meta;
      localStorage.setItem(ACTIVE_KEY, JSON.stringify({ building, floor }));
    }
    recordAudit(...planAudit(previous, parsed));
  }),

  clear: (building = defaultPlanLocation.building, floor = defaultPlanLocation.floor, replacement?: DocumentData) => writePlan(async () => {
    const location = { building, floor };
    const previous = await editorRepository.load(building, floor);
    if (previous?.spaceChanges?.length) throw new Error("Reset is disabled for a floor with Merge / Split history.");
    if (replacement) assertUniqueSpaceCodes(replacement);
    await backgroundRepository.store(null, assetKey(location));
    localStorage.removeItem(locationKey(location));
    try {
      const legacy = readDocument(KEY);
      if (legacy && sameLocation(legacy.meta, location)) localStorage.removeItem(KEY);
    } catch {
      localStorage.removeItem(KEY);
    }
    try {
      const active = JSON.parse(localStorage.getItem(ACTIVE_KEY) ?? "null");
      if (active && sameLocation(active, location)) localStorage.removeItem(ACTIVE_KEY);
    } catch {
      localStorage.removeItem(ACTIVE_KEY);
    }
    recordAudit({ area: "Editor", action: "Reset floor plan", target: `${building} / ${floor}` });
  }),
};
