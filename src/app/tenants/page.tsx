"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, CalendarClock, CameraOff, Download, Map as MapIcon, Pencil, Plus, Ruler, Search, Store, Trash2, Upload, Users, Wallet, X } from "lucide-react";
import DemoPageFrame from "@/components/DemoPageFrame";
import { useCommercialResource } from "@/lib/commercialClient";
import { spaceCodeKey, tenantMatchesLocation, type ContractStatus, type Tenant } from "@/lib/commercialDemo";
import { createBlockId } from "@/lib/seed";
import { prepareTenantLogo } from "@/lib/tenantLogo";
import type { DocumentData } from "@/types/editor";
import { planLocationQuery, type PlanLocation } from "@/lib/floorPlanApi";
import { downloadWorkspaceCsv } from "@/lib/workspaceCsv";
import type { ShopPhoto } from "@/lib/floorPlanMock";
import { terminalName } from "@/lib/adminMaster";

const statuses: ContractStatus[] = ["Active", "Expiring", "Pending", "Expired"];
const emptyTenant = (spaceCode: string, rate: number): Tenant => ({ id: "", spaceCode, tenantName: "", shopName: "", contact: "", contractNumber: "", contractStatus: "Pending", startDate: "", endDate: "", rentalRate: rate, areaSqm: 0, remark: "" });
const quantity = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const number = (value: number) => quantity.format(value);
const expiryBands = [
  { end: 30, label: "≤30d", tone: "critical" },
  { end: 60, label: "31–60d", tone: "warning" },
  { end: 90, label: "61–90d", tone: "notice" },
] as const;
const expiryBand = (days: number | null) => days !== null && days >= 0 ? expiryBands.find(band => days <= band.end) : undefined;
const zoningTone: Record<string, string> = { "F&B": "food", Retail: "retail", Bank: "bank", Lounge: "lounge", Service: "service" };
const shortDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : iso || "—";

function TenantLogo({ tenant, small = false, zoning }: { tenant: Tenant; small?: boolean; zoning?: string | null }) {
  const className = `tenant-logo ${small ? "small" : ""}`;
  return tenant.logoDataUrl
    ? <span className={className}><Image src={tenant.logoDataUrl} alt={`${tenant.shopName} logo`} width={small ? 28 : 42} height={small ? 28 : 42} unoptimized/></span>
    : <span className={`${className} placeholder ${zoningTone[zoning ?? ""] ?? ""}`} aria-hidden="true">{tenant.shopName.slice(0, 2).toUpperCase()}</span>;
}

function TenantStorefront({ photo, location, onEditLogo }: { photo?: ShopPhoto; location: string; onEditLogo: () => void }) {
  const [failed, setFailed] = useState(false);
  const visible = photo && !failed;
  return <figure className="tenant-storefront">
    <div className="tenant-storefront-frame">
      {visible ? <Image src={photo.url} alt={photo.alt} width={960} height={540} unoptimized onError={() => setFailed(true)}/> :
        <div className="tenant-photo-empty"><CameraOff size={19}/> No sample photo</div>}
      <div className="tenant-photo-overlay"><span>{location}</span>
        <button type="button" className="demo-secondary" aria-label="Manage shop logo" onClick={onEditLogo}><Upload size={12}/> Logo</button>
      </div>
    </div>
    {visible && <figcaption>Demo photo · <a href={photo.sourceUrl} target="_blank" rel="noreferrer">{photo.author}</a> · <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a></figcaption>}
  </figure>;
}

function LogoPicker({ tenant, onChange, onError, processing, setProcessing }: { tenant: Tenant; onChange: (logoDataUrl?: string) => void; onError: (message: string) => void; processing: boolean; setProcessing: (value: boolean) => void }) {
  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setProcessing(true); onError("");
    try { onChange(await prepareTenantLogo(file)); }
    catch (cause) { onError(cause instanceof Error ? cause.message : "Could not add this logo."); }
    finally { input.value = ""; setProcessing(false); }
  };
  return <div className="tenant-logo-picker"><TenantLogo tenant={tenant}/><div><strong>Shop logo</strong><small>PNG, JPG, or WEBP · up to 5 MB. Saved with this tenant in your browser.</small><div className="tenant-logo-controls"><label className="demo-secondary"><Upload size={15}/>{processing ? "Processing…" : tenant.logoDataUrl ? "Replace logo" : "Upload logo"}<input aria-label="Shop logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} disabled={processing} hidden/></label>{tenant.logoDataUrl && <button className="demo-secondary" type="button" onClick={() => onChange(undefined)}>Remove logo</button>}</div></div></div>;
}

function TenantForm({ initial, spaces, usedCodes, onSave, onClose }: { initial: Tenant; spaces: DocumentData["blocks"]; usedCodes: string[]; onSave: (value: Tenant) => Promise<void>; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [processingLogo, setProcessingLogo] = useState(false);
  const edit = Boolean(initial.id);
  const set = <K extends keyof Tenant>(key: K, next: Tenant[K]) => setValue(current => ({ ...current, [key]: next }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!value.spaceCode || !value.tenantName.trim() || !value.shopName.trim()) { setError("Space, tenant name, and shop name are required."); return; }
    if (value.startDate && value.endDate && value.endDate < value.startDate) { setError("Contract end must be after its start."); return; }
    setSaving(true);
    try { await onSave({ ...value, id: value.id || createBlockId(), tenantName: value.tenantName.trim(), shopName: value.shopName.trim(), contractNumber: value.contractNumber.trim() }); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save tenant."); }
    finally { setSaving(false); }
  };
  return <div className="demo-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section className="demo-modal" role="dialog" aria-modal="true" aria-label={edit ? "Edit tenant" : "Add tenant"}><div className="demo-modal-header"><div><span className="eyebrow">TENANT DIRECTORY</span><h2>{edit ? "Edit tenant" : "Add new tenant"}</h2></div><button className="demo-icon-only" aria-label="Close" onClick={onClose}><X size={19}/></button></div><form onSubmit={submit}><LogoPicker tenant={value} onChange={logoDataUrl => set("logoDataUrl", logoDataUrl)} onError={setError} processing={processingLogo} setProcessing={setProcessingLogo}/><div className="demo-form-grid"><label>Space ID<select value={value.spaceCode} onChange={event => set("spaceCode", event.target.value)} disabled={edit} required><option value="">Select a space</option>{spaces.filter(space => space.spaceCode === value.spaceCode || !usedCodes.includes(space.spaceCode)).map(space => <option key={space.id} value={space.spaceCode}>{space.spaceCode} · {space.name} ({space.status})</option>)}</select></label><label>Contract status<select value={value.contractStatus} onChange={event => set("contractStatus", event.target.value as ContractStatus)}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label><label>Tenant name<input value={value.tenantName} onChange={event => set("tenantName", event.target.value)} required placeholder="Registered company"/></label><label>Shop name<input value={value.shopName} onChange={event => set("shopName", event.target.value)} required placeholder="Trading name"/></label><label>Contact<input value={value.contact} onChange={event => set("contact", event.target.value)} placeholder="Phone or email"/></label><label>Contract no.<input value={value.contractNumber} onChange={event => set("contractNumber", event.target.value)} placeholder="DMK-2026-..."/></label><label>Start date<input type="date" value={value.startDate} onChange={event => set("startDate", event.target.value)}/></label><label>End date<input type="date" value={value.endDate} onChange={event => set("endDate", event.target.value)}/></label><label>Rental rate (฿/sqm)<input type="number" min="0" value={value.rentalRate} onChange={event => set("rentalRate", Math.max(0, Number(event.target.value)))}/></label><label>Area (sqm)<input type="number" min="0" step="0.1" value={value.areaSqm} onChange={event => set("areaSqm", Math.max(0, Number(event.target.value)))}/></label><label className="span-two">Remark<textarea value={value.remark} onChange={event => set("remark", event.target.value)} rows={2}/></label></div>{error && <p className="demo-error" role="alert">{error}</p>}<div className="demo-modal-actions"><button type="button" className="demo-secondary" onClick={onClose}>Cancel</button><button type="submit" className="demo-primary" disabled={saving || processingLogo}>{saving ? "Saving…" : edit ? "Save changes" : "Add tenant"}</button></div></form></section></div>;
}

export default function TenantsPage() {
  const { result, snapshot, admin, loading, error, retry, changeTenant } = useCommercialResource("tenants");
  const [building, setBuilding] = useState("Terminal 2");
  const [floor, setFloor] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [zoning, setZoning] = useState("All zoning");
  const [expiry, setExpiry] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<Tenant | null>(null);
  const [notice, setNotice] = useState("");
  const [removing, setRemoving] = useState(false);

  const logos = new Map(snapshot?.tenants.map(tenant => [tenant.id, tenant.logoDataUrl]));
  const locations = result?.locations ?? [];
  const terminal = ({ building }: PlanLocation) => terminalName(building, admin.buildings, admin.terminals);
  const terminals = [...new Set([...admin.terminals.map(item => item.name), ...locations.map(terminal)])];
  const selectedTerminal = building === "all" || terminals.includes(building) ? building : terminals[0] ?? "all";
  const matchesTerminal = (location: PlanLocation) => selectedTerminal === "all" || terminal(location) === selectedTerminal;
  const floors = [...new Set(locations.filter(matchesTerminal).map(location => location.floor))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const selectedFloor = floors.includes(floor) ? floor : "";
  const matchesLocation = (location: PlanLocation) => matchesTerminal(location) && (!selectedFloor || location.floor === selectedFloor);
  const rows = (result?.rows ?? []).filter(row => matchesLocation(row.location));
  const scopedPlans = (snapshot?.plans ?? []).filter(plan => matchesLocation(plan.meta));
  const filtered = rows.filter(({ tenant, zoning: zone, location, daysUntilEnd }) =>
    (expiry === null || expiryBand(daysUntilEnd)?.end === expiry) &&
    (status === "All statuses" || tenant.contractStatus === status) && (zoning === "All zoning" || zoning === zone) &&
    `${tenant.spaceCode} ${tenant.tenantName} ${tenant.shopName} ${tenant.contractNumber} ${location.building} ${location.floor}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selectedRow = filtered.find(row => row.tenant.id === selectedId) ?? filtered[0];
  const selected = selectedRow && { ...selectedRow.tenant, logoDataUrl: logos.get(selectedRow.tenant.id) };
  const selectedPlan = selected && scopedPlans.find(plan => tenantMatchesLocation(selected, plan.meta));
  const selectedSpace = selected && selectedPlan?.blocks.find(space => spaceCodeKey(space.spaceCode) === spaceCodeKey(selected.spaceCode));
  const photo = selectedRow && result?.photos[selectedRow.photoId];
  const selectedBand = selectedRow && expiryBand(selectedRow.daysUntilEnd);
  const occupiedCodes = new Set(rows.filter(row => row.tenant.contractStatus !== "Expired").map(row => spaceCodeKey(row.tenant.spaceCode)));
  const available = scopedPlans.flatMap(plan => plan.blocks.filter(space => space.visible && space.status === "Vacant" && !occupiedCodes.has(spaceCodeKey(space.spaceCode))));
  const live = rows.filter(row => ["Active", "Expiring"].includes(row.tenant.contractStatus));
  const area = live.reduce((sum, row) => sum + row.tenant.areaSqm, 0);
  const rent = live.reduce((sum, row) => sum + row.monthlyRent, 0);
  const expiryCount = (end: number) => rows.filter(row => expiryBand(row.daysUntilEnd)?.end === end).length;
  const expiring = expiryCount(30);

  const save = async (tenant: Tenant) => {
    const existing = snapshot?.tenants.find(item => item.id === tenant.id);
    const plan = existing ? scopedPlans.find(item => tenantMatchesLocation(existing, item.meta)) :
      scopedPlans.find(item => item.blocks.some(space => spaceCodeKey(space.spaceCode) === spaceCodeKey(tenant.spaceCode)));
    if (!plan) throw new Error("Choose a space on a saved floor.");
    await changeTenant({ action: "save", tenant: { ...tenant, location: { building: plan.meta.building, floor: plan.meta.floor } } });
    setSelectedId(tenant.id);
    setNotice(existing ? "Tenant saved locally" : "Tenant added locally");
  };
  const remove = async (tenant: Tenant) => {
    const code = spaceCodeKey(tenant.spaceCode);
    if (selectedPlan?.spaceChanges?.some(event => [...event.before, ...event.after].some(space => spaceCodeKey(space.spaceCode) === code))) {
      setNotice("Contracts linked to Merge / Split history must be retained.");
      return;
    }
    if (!window.confirm(`Remove ${tenant.shopName} from ${tenant.spaceCode}?`)) return;
    setRemoving(true);
    try {
      await changeTenant({ action: "remove", id: tenant.id });
      setSelectedId(null);
      setNotice("Tenant removed locally");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Could not remove tenant."); }
    finally { setRemoving(false); }
  };
  const exportDirectory = () => downloadWorkspaceCsv([
    ["Space ID", "Shop", "Tenant", "Building", "Floor", "Zoning", "Area sqm", "Monthly rent THB", "Expiry", "Status"],
    ...filtered.map(({ tenant, location, zoning, monthlyRent }) => [
      tenant.spaceCode, tenant.shopName, tenant.tenantName, location.building, location.floor, zoning ?? "", tenant.areaSqm,
      monthlyRent, tenant.endDate, tenant.contractStatus,
    ]),
  ], "dmk-tenant-directory.csv");

  return <DemoPageFrame page="tenants" title="Tenants & Lease Contracts" subtitle="Tenant directory" icon={<Store size={17}/>}
    building={selectedTerminal === "all" ? "All terminals" : selectedTerminal}
    filters={<>
      <select aria-label="Filter by terminal" className="workspace-toolbar-filter" value={selectedTerminal} onChange={event => { setBuilding(event.target.value); setFloor(""); }}>
        <option value="all">All terminals</option>{terminals.map(terminal => <option key={terminal}>{terminal}</option>)}
      </select>
      <select aria-label="Filter by floor" className="workspace-toolbar-filter" value={selectedFloor} onChange={event => setFloor(event.target.value)} disabled={!floors.length}>
        <option value="">All Floors</option>{floors.map(level => <option key={level}>{level}</option>)}
      </select>
    </>}
    action={<div className="workspace-toolbar-actions">
      <button className="demo-secondary" onClick={exportDirectory} disabled={!result}><Download size={16}/> Export Directory</button>
      <button className="demo-primary" onClick={() => setForm(emptyTenant(available[0]?.spaceCode ?? "", admin.defaultRate))}
        disabled={!result || !available.length}><Plus size={16}/> New Lease Contract</button>
    </div>}>
    <h1 className="sr-only">Tenant directory</h1>
    {error && <div className="demo-card workspace-load-error"><span role="alert">{error}</span><button className="demo-secondary" onClick={retry}>Retry</button></div>}
    <div className="demo-kpis tenant-kpis">
      <div className="demo-kpi"><span className="kpi-icon"><Users size={19}/></span><span>Active tenants</span><strong>{live.length}</strong><small>{rows.length} {rows.length === 1 ? "lease record" : "lease records"}</small></div>
      <div className="demo-kpi"><span className="kpi-icon"><Ruler size={18}/></span><span>Contracted area</span><strong>{number(area)} <em>m²</em></strong><small>Active and expiring leases</small></div>
      <div className="demo-kpi tenant-kpi-expiry"><span className="kpi-icon"><CalendarClock size={19}/></span><span>Expiring ≤ 30 days</span><strong>{expiring}</strong><small>As of {shortDate(result?.asOf ?? "")} · Bangkok</small></div>
      <div className="demo-kpi tenant-kpi-rent"><span className="kpi-icon"><Wallet size={19}/></span><span>Estimated monthly rent</span><strong>{compact.format(rent)} <em>THB</em></strong><small>Contract area × rate</small></div>
    </div>
    <div className="tenant-layout tenant-workspace">
      <section className="demo-card tenant-list">
        <h2 className="sr-only">Leases by space</h2>
        <div className="tenant-directory-filters">
          <label className="demo-search"><Search size={16}/><input type="search" aria-label="Search tenants" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search shop, tenant, space ID…"/></label>
          <div className="tenant-filter-actions">
            <div className="tenant-expiry-filters" role="group" aria-label="Filter by lease expiry">
              <button type="button" aria-pressed={expiry === null} onClick={() => setExpiry(null)}>All ({rows.length})</button>
              {expiryBands.map(band => <button key={band.end} type="button" className={`tenant-expiry ${band.tone}`} aria-pressed={expiry === band.end}
                onClick={() => setExpiry(band.end)}>{band.label} ({expiryCount(band.end)})</button>)}
            </div>
            <select aria-label="Filter zoning" value={zoning} onChange={event => setZoning(event.target.value)}>
              <option value="All zoning">All Zoning</option>
              {[...new Set(rows.flatMap(row => row.zoning ? [row.zoning] : []))].map(item => <option key={item}>{item}</option>)}
            </select>
          </div>
        </div>
        <div className="demo-table-wrap"><table className="demo-table commercial-table">
          <thead><tr><th>Space</th><th>Shop / Tenant</th><th>Location</th><th>Zoning</th><th className="numeric">Area</th><th className="numeric">Monthly rent</th><th>Expiry</th><th>
            <select className="tenant-status-filter" aria-label="Filter contract status" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="All statuses">Status</option>
              {statuses.map(item => <option key={item} value={item}>{item === "Pending" ? "On Process" : item}</option>)}
            </select>
          </th></tr></thead>
          <tbody>{filtered.map(({ tenant, location, zoning: zone, monthlyRent, daysUntilEnd }) => <tr key={tenant.id} className={selected?.id === tenant.id ? "selected" : ""} onClick={() => setSelectedId(tenant.id)}>
            <td><button type="button" className="space-code" aria-pressed={selected?.id === tenant.id}>{tenant.spaceCode}</button></td>
            <td><span className="tenant-shop-cell"><TenantLogo tenant={{ ...tenant, logoDataUrl: logos.get(tenant.id) }} small zoning={zone}/><span><strong>{tenant.shopName}</strong><small>{tenant.tenantName}</small></span></span></td>
            <td className="nowrap">{location.building.replace(/^Terminal /, "T")} · {location.floor}</td><td><span className="tenant-zone">{zone ?? "—"}</span></td>
            <td className="numeric nowrap">{number(tenant.areaSqm)} m²</td><td className="numeric nowrap tenant-money">฿{number(monthlyRent)}</td>
            <td className="nowrap"><span className={`tenant-expiry ${expiryBand(daysUntilEnd)?.tone ?? (daysUntilEnd !== null && daysUntilEnd < 0 ? "critical" : "")}`} title={tenant.endDate || undefined}>
              {daysUntilEnd === null ? "—" : daysUntilEnd < 0 ? "Past due" : `${daysUntilEnd}d`}
            </span></td><td><span className={`contract-badge commercial-badge ${tenant.contractStatus.toLowerCase()}`}>{tenant.contractStatus === "Pending" ? "On Process" : tenant.contractStatus}</span></td>
          </tr>)}</tbody>
        </table>{!filtered.length && <div className="demo-empty">{loading ? "Loading demo leases…" : "No tenants match these filters."}</div>}</div>
      </section>
      <aside className="demo-card tenant-detail" aria-label="Selected lease">
        {selected && selectedRow ? <>
          <div className="tenant-inspector-heading">
            <TenantLogo tenant={selected} zoning={selectedRow.zoning}/>
            <div><h2>{selected.shopName}</h2><p>{selected.tenantName}{selectedRow.zoning && ` · ${selectedRow.zoning}`}</p></div>
            {selectedBand ?
              <span className={`tenant-expiry ${selectedBand.tone}`}>{selectedRow.daysUntilEnd}d left</span> :
              <span className={`contract-badge ${selected.contractStatus.toLowerCase()}`}>{selected.contractStatus === "Pending" ? "On Process" : selected.contractStatus}</span>}
          </div>
          <div className="tenant-inspector-body">
            <TenantStorefront key={photo?.url ?? "none"} photo={photo} location={`${selectedRow.location.building} · ${selectedRow.location.floor}`} onEditLogo={() => setForm(selected)}/>
            <section className="tenant-summary">
              <h3>Lease summary</h3>
              <dl>
                <div><dt>Space ID</dt><dd>{selected.spaceCode}</dd></div>
                <div><dt>Contract no.</dt><dd>{selected.contractNumber || "—"}</dd></div>
                <div><dt>Lease term</dt><dd>{shortDate(selected.startDate)} – {shortDate(selected.endDate)}</dd></div>
                <div><dt>Space size</dt><dd>{number(selected.areaSqm)} m²</dd></div>
                <div><dt>Rent / month</dt><dd className="tenant-money">฿{number(selectedRow.monthlyRent)}</dd></div>
                <div><dt>Contact</dt><dd>{selected.contact || "—"}</dd></div>
                {!selectedSpace && <div><dt>Space status</dt><dd>Historical space</dd></div>}
                {selected.remark && <div><dt>Remark</dt><dd>{selected.remark}</dd></div>}
              </dl>
            </section>
            <section className="tenant-summary">
              <h3>Compliance &amp; billing</h3>
              {selectedRow.billing ? <dl>
                <div><dt>Security deposit</dt><dd>{selectedRow.billing.deposit.status} ({selectedRow.billing.deposit.months} mo.)</dd></div>
                <div><dt>Last invoice</dt><dd>{selectedRow.billing.latestInvoice.number}<small>{selectedRow.billing.latestInvoice.status}</small></dd></div>
                <div><dt>Fire safety cert.</dt><dd>{selectedRow.billing.fireSafetyValidUntil < (result?.asOf ?? "") ? "Expired" : "Valid through"} {shortDate(selectedRow.billing.fireSafetyValidUntil)}</dd></div>
              </dl> : <p>No sample billing or compliance records.</p>}
            </section>
          </div>
          <div className="tenant-inspector-actions">
            <Link className="demo-primary" href={`/floor-plan/${encodeURIComponent(selected.spaceCode)}${planLocationQuery(selectedRow.location)}`}><ArrowUpRight size={16}/> Full Detail</Link>
            <button type="button" className="demo-secondary" onClick={() => setForm(selected)}><Pencil size={15}/> Edit Info</button>
            {selectedSpace?.visible && <Link className="demo-secondary" href={`/floor-plan${planLocationQuery(selectedRow.location)}#space=${encodeURIComponent(selectedSpace.id)}`}><MapIcon size={15}/> View on Plan</Link>}
            <button type="button" className="demo-secondary tenant-remove" aria-label="Remove tenant" disabled={removing} onClick={() => void remove(selected)}><Trash2 size={15}/> Remove</button>
          </div>
        </> : <div className="demo-empty">Choose a lease from the table to see its details.</div>}
      </aside>
    </div>
    {notice && <div className="toast" role="status" onClick={() => setNotice("")}>{notice}</div>}
    {form && <TenantForm initial={form} spaces={form.id ? selectedPlan?.blocks ?? [] : available} usedCodes={[]} onSave={save} onClose={() => setForm(null)}/>}
    <span className="sr-only">{result && !loading ? "Tenant data ready" : "Loading tenant data"}</span>
  </DemoPageFrame>;
}
