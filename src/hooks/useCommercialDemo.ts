"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { commercialDemo, seedAdmin, seedTenants, tenantMatchesLocation, type AdminData, type Tenant } from "@/lib/commercialDemo";
import { blankFloorDocument, seedDocument } from "@/lib/seed";
import { isDefaultPlanLocation } from "@/lib/floorPlanApi";
import type { DocumentData } from "@/types/editor";
import type { AuditChange } from "@/lib/demoAudit";

export function useCommercialDemo(building = "Terminal 2", floor = "Floor 1") {
  const [document, setDocument] = useState<DocumentData>(seedDocument);
  const [tenants, setTenants] = useState<Tenant[]>(seedTenants);
  const [admin, setAdmin] = useState<AdminData>(seedAdmin);
  const [loaded, setLoaded] = useState(false);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    const currentRequest = ++requestId.current;
    const [doc, tenantData, adminData] = await Promise.all([
      commercialDemo.loadDocument(building, floor),
      Promise.resolve(commercialDemo.loadTenants({ building, floor })),
      Promise.resolve(commercialDemo.loadAdmin()),
    ]);
    if (currentRequest !== requestId.current) return;
    setDocument(doc); setTenants(tenantData); setAdmin(adminData); setLoaded(true);
  }, [building, floor]);
  useEffect(() => {
    void reload();
    window.addEventListener("focus", reload);
    const onStorage = (event: StorageEvent) => { if (event.key === "dmk-admin-v1") void reload(); };
    window.addEventListener("storage", onStorage);
    return () => {
      requestId.current += 1;
      window.removeEventListener("focus", reload);
      window.removeEventListener("storage", onStorage);
    };
  }, [reload]);

  const location = { building, floor };
  const matchesLocation = document.meta.building === building && document.meta.floor === floor;
  const saveTenants = (next: Tenant[]) => {
    const otherFloors = commercialDemo.loadTenants().filter(tenant => !tenantMatchesLocation(tenant, location));
    commercialDemo.saveTenants([...otherFloors, ...next]);
    setTenants(next);
  };
  const saveAdmin = (next: AdminData, change: Omit<AuditChange, "area">) => {
    setAdmin(commercialDemo.saveAdmin(next, change));
  };
  const saveDocument = async (next: DocumentData) => { await commercialDemo.saveDocument(next); setDocument(next); };
  return {
    document: matchesLocation ? document : blankFloorDocument(building, floor),
    tenants: matchesLocation && (loaded || isDefaultPlanLocation(location)) ? tenants : [],
    admin, ready: loaded && matchesLocation, reload, saveTenants, saveAdmin, saveDocument,
  };
}
