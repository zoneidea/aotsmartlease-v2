"use client";

import Image from "next/image";
import { FilePlus2, FileText, Printer, Store, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Tenant } from "@/lib/commercialDemo";
import type { Block } from "@/types/editor";
import { daysUntilExpiry, displayedStatus, formatDate, issueDemoLease, money, quantity, type LeaseInput } from "./spaceData";
import type { PlanLocation } from "@/lib/floorPlanApi";

export function DetailRows({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="floor-data">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>;
}

export function SpaceIdentity({ space, tenant, title: Title = "h2" }: { space: Block; tenant?: Tenant; title?: "h1" | "h2" }) {
  const status = displayedStatus(space, tenant);
  return <div className="floor-identity">
    <span className="floor-logo">{tenant?.logoDataUrl ? <Image src={tenant.logoDataUrl} alt="" width={44} height={44} unoptimized/> : <Store size={23} aria-hidden="true"/>}</span>
    <div><Title>{tenant?.shopName || space.name || space.spaceCode}</Title><p>{[tenant?.tenantName, space.spaceCode, space.zoning].filter(Boolean).join(" · ")}</p></div>
    <span className="floor-status" data-status={status}>{status}</span>
  </div>;
}

export function SpaceFacts({ space, tenant, location }: { space: Block; tenant?: Tenant; location?: string }) {
  const rows: [string, ReactNode][] = [
    ["Space ID", space.spaceCode],
    ["Tenant", tenant?.tenantName],
    ["Shop", tenant?.shopName || space.name],
    ["Contact", tenant?.contact],
    ["Area", tenant?.areaSqm ? `${quantity.format(tenant.areaSqm)} sqm` : null],
    ["Business type", space.zoning],
  ];
  if (location) rows.splice(1, 0, ["Location", location]);
  return <DetailRows rows={rows}/>;
}

export function LeaseFacts({ tenant, total = false }: { tenant: Tenant; total?: boolean }) {
  const days = daysUntilExpiry(tenant);
  const rows: [string, ReactNode][] = [
    ["Contract no.", tenant.contractNumber],
    ["Contract status", <span key="status" className={`contract-badge ${tenant.contractStatus.toLowerCase()}`}>{tenant.contractStatus}</span>],
    ["Term", `${formatDate(tenant.startDate)} – ${formatDate(tenant.endDate)}`],
    ["Rental rate", `${money.format(tenant.rentalRate)} / sqm`],
    ["Days remaining", days === null ? null : days < 0 ? "Past end date" : `${days} days`],
  ];
  if (total) rows.push(["Estimated monthly rent", <strong key="estimate">{money.format(tenant.rentalRate * tenant.areaSqm)}</strong>]);
  return <DetailRows rows={rows}/>;
}

function LeaseForm({ space, location, defaultRate, onIssued, close }: { space: Block; location: PlanLocation; defaultRate: number; onIssued: () => void; close: () => void }) {
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    const field = (name: keyof LeaseInput) => String(form.get(name) ?? "").trim();
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      await issueDemoLease(location, space.id, {
        tenantName: field("tenantName"), shopName: field("shopName"), contact: field("contact"),
        contractNumber: field("contractNumber"), startDate: field("startDate"), endDate: field("endDate"),
        rentalRate: Number(field("rentalRate")), areaSqm: Number(field("areaSqm")), remark: field("remark"),
      });
      onIssued();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not issue the demo contract.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  return <form onSubmit={submit}>
    <div className="floor-dialog-body">
      <p className="floor-card-note">This demo contract is saved in this browser with Pending status.</p>
      <div className="demo-form-grid">
        <label>Tenant name<input name="tenantName" required/></label>
        <label>Shop name<input name="shopName" required/></label>
        <label>Contract number<input name="contractNumber" required/></label>
        <label>Contact<input name="contact"/></label>
        <label>Start date<input name="startDate" type="date" required/></label>
        <label>End date<input name="endDate" type="date" required/></label>
        <label>Rental rate (฿/sqm)<input name="rentalRate" type="number" min="0" step="0.01" defaultValue={defaultRate} required/></label>
        <label>Area (sqm)<input name="areaSqm" type="number" min="0.01" step="0.01" required/></label>
        <label className="span-two">Remarks<textarea name="remark" rows={2}/></label>
      </div>
      {error && <p className="demo-error" role="alert">{error}</p>}
    </div>
    <div className="floor-dialog-actions"><button type="button" className="demo-secondary" onClick={close} disabled={saving}>Cancel</button><button type="submit" className="demo-primary" disabled={saving}>{saving ? "Saving…" : "Issue demo contract"}</button></div>
  </form>;
}

export function SpaceContractAction({ space, tenant, location, defaultRate, refresh }: { space: Block; tenant?: Tenant; location: PlanLocation; defaultRate: number; refresh: () => Promise<void> }) {
  const [action, setAction] = useState<"issue" | "view" | null>(null);
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const canIssue = space.status === "Vacant" && !tenant;
  const close = () => { dialog.current?.close(); setAction(null); };
  useEffect(() => {
    if (action && !dialog.current?.open) dialog.current?.showModal();
  }, [action]);
  const issued = () => {
    close();
    setNotice("Demo contract issued locally.");
    void refresh();
  };
  return <>
    {tenant ? <button type="button" className="demo-secondary" onClick={() => setAction("view")}><FileText size={16}/>View Contract</button>
      : <button type="button" className="demo-secondary" disabled={!canIssue} onClick={() => setAction("issue")}><FilePlus2 size={16}/>Issue Contract</button>}
    {notice && <span className="sr-only" role="status">{notice}</span>}
    {action && <dialog ref={dialog} className={`floor-dialog ${action === "view" ? "lease-print" : ""}`} aria-labelledby="lease-title" onClose={() => setAction(null)}>
      <div className="floor-dialog-heading"><div><span className="demo-inline-badge">DEMO DATA</span><h2 id="lease-title">{action === "issue" ? "Issue demo contract" : "Demo lease record"}</h2><p>{space.spaceCode} · {tenant?.shopName || space.name}</p></div><button className="floor-close" type="button" aria-label="Close" onClick={close}><X size={19}/></button></div>
      {action === "issue" ? <LeaseForm space={space} location={location} defaultRate={defaultRate} onIssued={issued} close={close}/> : tenant && <>
        <div className="floor-dialog-body"><SpaceFacts space={space} tenant={tenant}/><LeaseFacts tenant={tenant} total/>{tenant.remark && <p className="floor-card-note">{tenant.remark}</p>}</div>
        <div className="floor-dialog-actions"><button type="button" className="demo-primary" onClick={() => window.print()}><Printer size={16}/>Print / Save PDF</button></div>
      </>}
    </dialog>}
  </>;
}
