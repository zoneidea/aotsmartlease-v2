"use client";

import { BellRing, Building2, Layers3, Map as MapIcon, RotateCcw, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import AppChrome from "@/components/AppChrome";
import { useCommercialDemo } from "@/hooks/useCommercialDemo";
import { useFloorPlanMock } from "@/hooks/useFloorPlanMock";
import type { SpaceStatus, Zoning } from "@/types/editor";
import FloorPlanMap from "./FloorPlanMap";
import SpaceInspector from "./SpaceInspector";
import { daysUntilExpiry, displayedStatus, spaceStatuses } from "./spaceData";
import { locationId, readPlanLocation, type PlanLocation } from "@/lib/floorPlanApi";
import { currentTenantsBySpace, spaceCodeKey } from "@/lib/commercialDemo";
import { contractHistory, floorContracts } from "@/lib/spaceContracts";
import { knownSpaces, spaceHistory, traceSpace } from "@/lib/spaceLineage";
import { registeredLocations, terminalName } from "@/lib/adminMaster";
import { useAdminMaster } from "@/hooks/useAdminMaster";

const panes = ["Map", "Details", "Filters"] as const;

export default function FloorPlanViewer() {
  const [locationPreference, setLocationPreference] = useState<PlanLocation | null>(null);
  const building = locationPreference?.building ?? "Terminal 2";
  const floor = locationPreference?.floor ?? "Floor 1";
  const { document: plan, tenants, ready, reload } = useCommercialDemo(building, floor);
  const { admin, savedLocations } = useAdminMaster();
  const mock = useFloorPlanMock(locationId(building), locationId(floor));
  const [pane, setPane] = useState<typeof panes[number]>("Map");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SpaceStatus | null>(null);
  const [zone, setZone] = useState<Zoning | null>(null);
  const [expiry, setExpiry] = useState<number | null>(null);
  const tenantsByCode = useMemo(() => currentTenantsBySpace(tenants), [tenants]);
  const contracts = useMemo(() => floorContracts(plan, tenants, mock), [plan, tenants, mock]);
  const aliases = useMemo(() => {
    const values = new Map<string, string[]>();
    for (const [code] of knownSpaces(plan)) {
      for (const space of traceSpace(plan, code).currentSpaces) {
        values.set(space.id, [...(values.get(space.id) ?? []), code]);
      }
    }
    return values;
  }, [plan]);
  useEffect(() => {
    const readLink = () => {
      const id = new URLSearchParams(window.location.hash.slice(1)).get("space");
      setSelectedId(id);
      const query = new URLSearchParams(window.location.search);
      if (id || query.has("building") || query.has("floor")) {
        setLocationPreference(readPlanLocation(query.get("building"), query.get("floor")));
      }
    };
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, []);

  const locations = [...registeredLocations(admin.buildings), ...savedLocations];
  const buildings = [...new Set([...admin.buildings.map(item => item.name), ...locations.map(item => item.building), building])];
  const floorsFor = (name: string) => [...new Set(locations.filter(item => item.building === name).map(item => item.floor))];
  const floors = [...new Set([...floorsFor(building), floor])];
  const hasPlan = locations.some(item => item.building === building && item.floor === floor) || Boolean(ready && plan.meta.updatedAt);
  const zones = new Map(admin.zones.map(item => [item.name, item]));
  for (const block of plan.blocks) {
    if (!zones.has(block.zoning)) zones.set(block.zoning, { name: block.zoning, fill: block.fillColor, edge: block.borderColor });
  }
  const alerts = admin.alerts.filter(rule => rule.enabled).sort((a, b) => a.days - b.days);
  const selectedExpiry = alerts.some(rule => rule.days === expiry) ? expiry : null;
  const lastAlert = alerts.at(-1);
  const spaces = (hasPlan ? plan.blocks : []).filter(block => block.visible).map(block => {
    const tenant = tenantsByCode.get(spaceCodeKey(block.spaceCode));
    return { block, tenant, status: displayedStatus(block, tenant), days: ready ? daysUntilExpiry(tenant) : null };
  });
  const matches = spaces.filter(space =>
    (!status || status === space.status) && (!zone || zone === space.block.zoning) &&
    (!selectedExpiry || (space.days !== null && space.days >= 0 && space.days <= selectedExpiry)) &&
    `${space.block.spaceCode} ${space.block.name} ${space.tenant?.shopName ?? ""} ${space.tenant?.tenantName ?? ""} ${aliases.get(space.block.id)?.join(" ") ?? ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  );
  const selected = matches.find(item => item.block.id === selectedId) ?? matches[0];
  const expiryCount = (days: number) => spaces.filter(space => space.days !== null && space.days >= 0 && space.days <= days).length;
  const location = `${building} · ${floor}`;
  const clear = () => { setQuery(""); setStatus(null); setZone(null); setExpiry(null); };
  const select = (id: string) => { setSelectedId(id); setPane("Details"); };
  const changeLocation = (next: Partial<PlanLocation>) => {
    setLocationPreference({ building, floor, ...next });
    setSelectedId(null);
    setPane("Map");
  };

  return <main className="app floor-workspace floor-viewer">
    <AppChrome active="viewer" building={terminalName(building, admin.buildings, admin.terminals)}/>
    <header className="floor-page-bar">
      <div className="floor-page-title">
        <span className="floor-page-icon"><MapIcon size={19}/></span><h1>Floor Plan Viewer</h1>
        <div className="floor-location-controls" role="group" aria-label="Floor plan location">
          <label className="floor-select"><span>Building</span><select value={building} onChange={event => {
            const next = event.target.value;
            const available = floorsFor(next);
            changeLocation({ building: next, floor: available.includes(floor) ? floor : available[0] ?? "Floor 1" });
          }}>
            {buildings.map(item => <option key={item}>{item}</option>)}
          </select></label>
          <label className="floor-select"><span>Floor</span><select value={floor} onChange={event => changeLocation({ floor: event.target.value })}>
            {floors.map(item => <option key={item}>{item}</option>)}
          </select></label>
        </div>
      </div>
      <div className="floor-summary">
        <span className="floor-status" data-status="Occupied">{spaces.filter(item => item.status === "Occupied").length} Occupied</span>
        <span className="floor-status" data-status="Vacant">{spaces.filter(item => item.status === "Vacant").length} Vacant</span>
        {lastAlert && <span className="floor-expiry" style={{ borderColor: lastAlert.color, backgroundColor: lastAlert.color + "16" }}>{expiryCount(lastAlert.days)} Expiring ≤{lastAlert.days}d</span>}
      </div>
    </header>
    <div className="floor-mobile-panes" role="group" aria-label="Floor plan panels">
      {panes.map(name => <button key={name} className="floor-chip" type="button" aria-pressed={pane === name} aria-controls="floor-view-layout" onClick={() => setPane(name)}>{name}</button>)}
    </div>
    <div id="floor-view-layout" className="floor-view-layout" data-pane={pane}>
      <aside className="floor-filters" aria-label="Floor plan filters">
        <div className="floor-card floor-search-card">
          <label className="floor-search"><Search size={16}/><input type="search" aria-label="Search spaces" placeholder="Search space, shop, tenant…" value={query} onChange={event => setQuery(event.target.value)}/></label>
          {query.trim() && matches.length > 0 && <ul className="floor-search-results">{matches.map(item => <li key={item.block.id}><button type="button" aria-pressed={selected?.block.id === item.block.id} onClick={() => select(item.block.id)}><strong>{item.block.spaceCode}</strong>{item.tenant?.shopName || item.block.name}</button></li>)}</ul>}
        </div>
        <section className="floor-card floor-filter-card">
          <h2><BellRing size={16}/>Contract Expiry Alerts</h2>
          <div className="floor-expiry-filters">
            <button className="floor-filter-all" type="button" aria-pressed={selectedExpiry === null} onClick={() => setExpiry(null)}>All contracts <strong>{spaces.filter(space => space.tenant).length}</strong></button>
            {alerts.map(rule => <button className="floor-expiry" type="button" title={rule.label} key={rule.id}
              aria-pressed={selectedExpiry === rule.days} style={{ borderColor: rule.color, backgroundColor: rule.color + "16" }}
              onClick={() => setExpiry(selectedExpiry === rule.days ? null : rule.days)}>Expiring ≤ {rule.days} days <strong>{expiryCount(rule.days)}</strong></button>)}
          </div>
        </section>
        <section className="floor-card floor-filter-card">
          <h2><Building2 size={16}/>Space Status</h2>
          <div className="floor-status-filters">
            <button className="floor-chip" type="button" aria-pressed={status === null} onClick={() => setStatus(null)}>All status</button>
            {spaceStatuses.map(value => <button className="floor-chip" data-status={value} type="button" key={value} aria-pressed={status === value} onClick={() => setStatus(status === value ? null : value)}><i/>{value}</button>)}
          </div>
        </section>
        <section className="floor-card floor-filter-card floor-zone-card">
          <h2><Layers3 size={16}/>Zoning / Business Type</h2>
          <div className="floor-zone-filters">
            <button type="button" className="floor-chip" aria-pressed={zone === null} onClick={() => setZone(null)}>All</button>
            {[...zones.values()].map(value => <button type="button" className="floor-chip" key={value.name} aria-pressed={zone === value.name} onClick={() => setZone(zone === value.name ? null : value.name)}><i className="floor-zone-swatch" style={{ background: value.fill, borderColor: value.edge }}/>{value.name}</button>)}
          </div>
          <button type="button" className="demo-secondary floor-reset" onClick={clear}><RotateCcw size={14}/>Reset filters</button>
        </section>
      </aside>

      <section className="floor-card floor-map-card" aria-label="Floor plan map">
        {hasPlan ? <FloorPlanMap key={location} plan={plan} blocks={matches.map(item => item.block)} tenants={ready ? tenantsByCode : new Map()} zones={zones} alerts={alerts}
          selected={selected?.block} onSelect={select} onLocate={setSelectedId}/> : <>
          <header className="floor-map-heading"><h2>{location}</h2></header>
          <div className="floor-map-stage floor-map-unavailable" role="status"><MapIcon size={28}/><p>No floor plan is saved for this location.</p></div>
        </>}
        <div className="floor-legend"><strong>Zoning</strong>{[...zones.values()].map(value => <span key={value.name}><i className="floor-zone-swatch" style={{ background: value.fill, borderColor: value.edge }}/>{value.name}</span>)}</div>
      </section>

      <aside className="floor-card floor-inspector" aria-label="Selected space details">
        {!ready ? <p className="floor-card-note">Loading space details…</p> : selected ?
          <SpaceInspector key={location + selected.block.id} space={selected.block} tenant={selected.tenant} mock={mock} location={{ building, floor }}
            contracts={contractHistory(plan, contracts, selected.block.spaceCode)}
            changes={spaceHistory(plan, selected.block.spaceCode)?.history ?? []}
            defaultRate={admin.defaultRate} reload={reload}/>
          : <div className="floor-inspector-empty"><MapIcon size={28}/><h2>{hasPlan && !plan.blocks.length ? "Empty floor" : "Select a space"}</h2><p>{hasPlan ? plan.blocks.length ? "Clear your filters to see the spaces on this floor." : "No spaces have been added to this floor yet." : "Choose a location with a saved floor plan."}</p></div>}
      </aside>
    </div>
    <footer className="status-bar floor-viewer-footer"><span>DEMO DATA · Browser local workspace</span><span>{matches.length} of {spaces.length} visible spaces</span></footer>
  </main>;
}
