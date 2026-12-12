"use client";

import Link from "next/link";
import { ArrowLeft, CalendarDays, FileText, MapPin, Receipt, Store } from "lucide-react";
import { useEffect } from "react";
import AppChrome from "@/components/AppChrome";
import { useCommercialDemo } from "@/hooks/useCommercialDemo";
import { useFloorPlanMock } from "@/hooks/useFloorPlanMock";
import { locationId, planLocationQuery, type PlanLocation } from "@/lib/floorPlanApi";
import { spaceCodeKey } from "@/lib/commercialDemo";
import { contractHistory, floorContracts } from "@/lib/spaceContracts";
import { knownSpaces, spaceHistory, traceSpace } from "@/lib/spaceLineage";
import { LeaseFacts, SpaceContractAction, SpaceFacts, SpaceIdentity } from "./SpaceDetails";
import { HistoryPanel, RevenuePanel, ShopPreview, SpaceMovementHistory, UtilityPanel } from "./SpaceInsights";

export default function FullSpaceDetail({ spaceId, planLocation }: { spaceId: string; planLocation: PlanLocation }) {
  const { building, floor } = planLocation;
  const { document: plan, tenants, admin, ready, reload } = useCommercialDemo(building, floor);
  const mock = useFloorPlanMock(locationId(building), locationId(floor));
  const space = Array.from(knownSpaces(plan).values()).find(block => block.id === spaceId || spaceCodeKey(block.spaceCode) === spaceCodeKey(spaceId));
  const active = space && plan.blocks.some(block => block.id === space.id && block.visible);
  const records = space ? tenants.filter(item => spaceCodeKey(item.spaceCode) === spaceCodeKey(space.spaceCode)) : [];
  const tenant = records.find(record => record.contractStatus !== "Expired") ?? records[0];
  const insights = mock?.spaces.find(item => item.spaceId === space?.id);
  const contracts = space ? contractHistory(plan, floorContracts(plan, tenants, mock), space.spaceCode) : [];
  const lineage = space && spaceHistory(plan, space.spaceCode);
  const backTo = space && traceSpace(plan, space.spaceCode).currentSpaces[0];
  const photo = space && mock?.photos[insights?.photoId ?? mock.photoByZoning[space.zoning]];
  const location = `${plan.meta.building} · ${plan.meta.floor}`;
  const facilities = plan.facilities?.filter(item => item.floorId === plan.meta.floor) ?? [];
  useEffect(() => {
    if (!ready) return;
    const section = window.location.hash.slice(1);
    if (["revenue", "utility", "history"].includes(section)) window.document.getElementById(section)?.scrollIntoView();
  }, [ready, mock, spaceId, building, floor]);

  return <main className="app floor-workspace floor-detail-page">
    <AppChrome active="viewer" building={plan.meta.building}/>
    <header className="floor-page-bar floor-detail-bar">
      <Link className="demo-secondary" href={`/floor-plan${planLocationQuery(planLocation)}${backTo ? `#space=${encodeURIComponent(backTo.id)}` : ""}`}><ArrowLeft size={16}/>Back to Floor Plan</Link>
      <div className="floor-page-title"><h1>Full Space Detail{ready && space ? ` · ${space.spaceCode}` : ""}</h1><span className="floor-location">{location}</span></div>
      {ready && space && (active || tenant) && <SpaceContractAction key={location + space.id} space={space} tenant={tenant} location={planLocation} defaultRate={admin.defaultRate} refresh={reload}/>}
    </header>
    {!ready ? <p className="floor-detail-message" role="status">Loading space details…</p> : !space ? <p className="floor-detail-message" role="status">This space is unavailable on the current floor plan.</p> :
      <div className="floor-detail-grid">
        <section className="floor-card floor-detail-card">
          <SpaceIdentity space={space} tenant={tenant}/>
          <ShopPreview key={photo?.url ?? "no-photo"} photo={photo}/>
          <div className="floor-location-panel"><MapPin size={25}/><div><strong>{location}</strong><p>Space {space.spaceCode} · {space.zoning}</p></div></div>
          {tenant?.remark && <p className="floor-card-note">{tenant.remark}</p>}
        </section>
        <section id="revenue" className="floor-card floor-detail-card floor-insights-card">
          <h2><Receipt size={19}/>Revenue Overview</h2>
          <RevenuePanel revenue={insights?.revenue} tenant={tenant}/>
        </section>
        <section id="utility" className="floor-card floor-detail-card floor-insights-card">
          <h2><MapPin size={19}/>Utility Systems</h2>
          <UtilityPanel utility={insights?.utility}/>
          <h3 className="floor-facility-heading">Floor Facilities</h3>
          {facilities.length ? <ul className="floor-facilities">{facilities.map(item => <li key={item.id}><strong>{item.name}</strong>{item.details && <span>{item.details}</span>}</li>)}</ul>
            : <p className="floor-card-note">No facilities are marked on this floor.</p>}
        </section>
        <section className="floor-card floor-detail-card">
          <h2><Store size={19}/>Space Detail</h2>
          <SpaceFacts space={space} tenant={tenant} location={location}/>
          {space.notes && <p className="floor-card-note">{space.notes}</p>}
          {space.tags.length > 0 && <ul className="floor-tags" aria-label="Space tags">{space.tags.map((tag, index) => <li key={`${tag}-${index}`}>{tag}</li>)}</ul>}
        </section>
        <section className="floor-card floor-detail-card">
          <h2><FileText size={19}/>Contract & Rent Calculation</h2>
          {tenant ? <LeaseFacts tenant={tenant} total/> : <p className="floor-card-note">No contract is linked to this space.</p>}
        </section>
        <section id="history" className="floor-card floor-detail-card floor-insights-card">
          <h2><CalendarDays size={19}/>Lease History</h2>
          {lineage && !active && <p className="floor-card-note">{lineage.status === "merged" ? "Merged space" : "Superseded space"} · Current Space ID: {lineage.currentSpaceIds.join(", ") || "—"}</p>}
          <SpaceMovementHistory changes={lineage?.history ?? []}/>
          <HistoryPanel entries={contracts}/>
        </section>
      </div>}
    <footer className="floor-footer"><span>DEMO DATA · Browser local workspace</span></footer>
  </main>;
}
