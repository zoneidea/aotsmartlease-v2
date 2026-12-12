"use client";

import { useEffect, useMemo, useState } from "react";
import { useCommercialDemo } from "@/hooks/useCommercialDemo";
import type { CommercialWorkspace, TenantChange, commercialReport, tenantDirectory, simulateTenantChange } from "./commercialWorkspace";
import { commercialDemo, tenantMatchesLocation, type Tenant } from "./commercialDemo";
import { storedFloorPlans } from "@/repositories/editorRepository";
import { blankFloorDocument } from "./seed";
import { registeredLocations, seededLocations } from "./adminMaster";

type Results = {
  tenants: ReturnType<typeof tenantDirectory>;
  reports: ReturnType<typeof commercialReport>;
  "tenant-change": ReturnType<typeof simulateTenantChange>;
};

function withoutLogo(tenant: Tenant) {
  return { ...tenant, logoDataUrl: undefined };
}

async function request<K extends keyof Results>(resource: K, workspace: CommercialWorkspace, change?: TenantChange, signal?: AbortSignal): Promise<Results[K]> {
  const response = await fetch(`/api/mock/commercial/${resource}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspace, change }), signal,
  });
  const result = await response.json();
  if (!response.ok || result?.demo !== true) throw new Error(result?.error?.message || "Could not load demo commercial data.");
  return result as Results[K];
}

export function useCommercialResource<K extends "tenants" | "reports">(resource: K) {
  const { document, tenants, admin, ready, reload } = useCommercialDemo();
  const [retry, setRetry] = useState(0);
  const snapshot = useMemo(() => {
    if (!ready) return null;
    const plans = [document, ...storedFloorPlans().filter(plan => plan.meta.building !== document.meta.building || plan.meta.floor !== document.meta.floor)];
    for (const { building, floor } of [...seededLocations, ...registeredLocations(admin.buildings)]) {
      if (!plans.some(plan => plan.meta.building === building && plan.meta.floor === floor)) {
        plans.push(blankFloorDocument(building, floor));
      }
    }
    const savedTenants = [...tenants, ...commercialDemo.loadTenants().filter(tenant => !tenantMatchesLocation(tenant, document.meta))];
    const workspace = { plans: plans.map(plan => ({ ...plan, background: null })), tenants: savedTenants.map(withoutLogo), expiryDays: admin.expiryDays };
    return { plans, tenants: savedTenants, workspace };
  }, [document, tenants, admin.expiryDays, admin.buildings, ready]);
  const [result, setResult] = useState<Results[K]>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!snapshot) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void request(resource, snapshot.workspace, undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) { setResult(data); setLoading(false); }
    }).catch(cause => {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Could not load demo commercial data.");
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [snapshot, resource, retry]);

  const changeTenant = async (change: TenantChange) => {
    if (!snapshot) throw new Error("Wait for the demo workspace to load.");
    const latest = commercialDemo.loadTenants();
    const reply = await request("tenant-change", { ...snapshot.workspace, tenants: latest.map(withoutLogo) },
      change.action === "save" ? { ...change, tenant: withoutLogo(change.tenant) } : change);
    if (reply.statusChange) {
      const { id, spaceCode, status } = reply.statusChange;
      const plan = await commercialDemo.loadDocument(reply.location.building, reply.location.floor);
      if (!plan.blocks.some(space => space.id === id && space.spaceCode === spaceCode)) {
        throw new Error("This space changed. Reload the workspace and try again.");
      }
      await commercialDemo.saveDocument({ ...plan, meta: { ...plan.meta, updatedAt: new Date().toISOString() },
        blocks: plan.blocks.map(space => space.id === id ? { ...space, status } : space) });
    }
    const records = latest.filter(tenant => tenant.id !== reply.previousId);
    if (reply.tenant && change.action === "save") {
      const next = { ...reply.tenant, logoDataUrl: change.tenant.logoDataUrl };
      const index = latest.findIndex(tenant => tenant.id === next.id);
      if (index >= 0) records.splice(index, 0, next);
      else records.push(next);
    }
    commercialDemo.saveTenants(records);
    await reload();
  };
  return { result, snapshot, admin, error, loading, changeTenant, retry: () => setRetry(value => value + 1) };
}
