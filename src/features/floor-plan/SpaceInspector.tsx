"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { Tenant } from "@/lib/commercialDemo";
import type { FloorPlanMock } from "@/lib/floorPlanMock";
import type { Block, SpaceChange } from "@/types/editor";
import type { ContractHistoryEntry } from "@/lib/spaceContracts";
import { planLocationQuery, type PlanLocation } from "@/lib/floorPlanApi";
import { LeaseFacts, SpaceContractAction, SpaceFacts, SpaceIdentity } from "./SpaceDetails";
import { HistoryPanel, RevenuePanel, ShopPreview, SpaceMovementHistory, UtilityPanel } from "./SpaceInsights";

const tabs = ["Detail", "Revenue", "Utility", "History"] as const;
type Tab = typeof tabs[number];

export default function SpaceInspector({ space, tenant, contracts, changes, mock, location, defaultRate, reload }: {
  space: Block; tenant?: Tenant; contracts: ContractHistoryEntry[]; changes: SpaceChange[]; mock?: FloorPlanMock; location: PlanLocation; defaultRate: number; reload: () => Promise<void>;
}) {
  const prefix = useId();
  const [tab, setTab] = useState<Tab>("Detail");
  const content = useRef<HTMLDivElement>(null);
  const insights = mock?.spaces.find(item => item.spaceId === space.id);
  const photo = mock?.photos[insights?.photoId ?? mock.photoByZoning[space.zoning]];
  const page = `/floor-plan/${encodeURIComponent(space.id)}${planLocationQuery(location)}`;
  useEffect(() => { content.current?.scrollTo(0, 0); }, [tab]);

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.indexOf(tab);
    const next = event.key === "ArrowRight" ? (index + 1) % tabs.length :
      event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length :
      event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    setTab(tabs[next]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return <>
    <SpaceIdentity space={space} tenant={tenant}/>
    <ShopPreview key={photo?.url ?? "no-photo"} photo={photo}/>
    <div className="floor-tabs" role="tablist" aria-label="Space information" onKeyDown={onTabKey}>
      {tabs.map(label => <button key={label} type="button" role="tab" id={`${prefix}-${label}-tab`} tabIndex={tab === label ? 0 : -1}
        aria-selected={tab === label} aria-controls={`${prefix}-${label}-panel`} onClick={() => setTab(label)}>{label}</button>)}
    </div>
    <div ref={content} className="floor-inspector-content">
      {tabs.map(label => <div className="floor-tab-panel" key={label} role="tabpanel" id={`${prefix}-${label}-panel`} tabIndex={0}
        aria-labelledby={`${prefix}-${label}-tab`} hidden={tab !== label}>
        {tab === label && (label === "Detail" ? <>
          <section className="floor-inset"><h3>Space Detail</h3><SpaceFacts space={space} tenant={tenant}/></section>
          <section className="floor-inset"><h3>Contract</h3>{tenant ? <LeaseFacts tenant={tenant}/> : <p className="floor-card-note">No contract is linked to this space.</p>}</section>
          {space.notes && <section className="floor-inset"><h3>Notes</h3><p className="floor-card-note">{space.notes}</p></section>}
        </> : <>
          {label === "Revenue" && <RevenuePanel revenue={insights?.revenue} tenant={tenant}/>}
          {label === "Utility" && <UtilityPanel utility={insights?.utility}/>}
          {label === "History" && <><SpaceMovementHistory changes={changes}/><HistoryPanel entries={contracts}/></>}
          <Link className="demo-secondary floor-full-section" href={`${page}#${label.toLowerCase()}`}>Open Full {label}<ExternalLink size={14}/></Link>
        </>)}
      </div>)}
    </div>
    <div className="floor-inspector-actions">
      <Link className="demo-primary" href={page}><ExternalLink size={15}/>Full Detail</Link>
      <SpaceContractAction space={space} tenant={tenant} location={location} defaultRate={defaultRate} refresh={reload}/>
    </div>
  </>;
}
