"use client";

import Image from "next/image";
import { CameraOff, Droplet, Fan, Snowflake, Zap } from "lucide-react";
import { useState } from "react";
import type { Tenant } from "@/lib/commercialDemo";
import type { ShopPhoto, SpaceInsights } from "@/lib/floorPlanMock";
import { changeSummary, type ContractHistoryEntry } from "@/lib/spaceContracts";
import type { SpaceChange } from "@/types/editor";
import { DetailRows } from "./SpaceDetails";
import { formatDate, money, quantity } from "./spaceData";

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const utilityTypes = {
  power: { icon: Zap, color: "#c64442", stroke: "3 2" },
  water: { icon: Droplet, color: "#007bb5", stroke: undefined },
  cooling: { icon: Snowflake, color: "#14745d", stroke: "6 2" },
  exhaust: { icon: Fan, color: "#bd6015", stroke: undefined },
};

export function ShopPreview({ photo }: { photo?: ShopPhoto }) {
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return <div className="floor-photo-empty"><CameraOff size={20}/>No storefront photo</div>;
  return <figure className="floor-photo">
    <Image src={photo.url} alt={photo.alt} width={960} height={540} unoptimized onError={() => setFailed(true)}/>
    <figcaption><strong>Sample storefront</strong><span><a href={photo.sourceUrl} target="_blank" rel="noreferrer">{photo.author}</a> · <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a></span></figcaption>
  </figure>;
}

export function RevenuePanel({ revenue = [], tenant }: { revenue?: SpaceInsights["revenue"]; tenant?: Tenant }) {
  const ordered = [...revenue].sort((a, b) => a.period.localeCompare(b.period));
  const year = ordered.at(-1)?.period.slice(0, 4);
  const yearRecords = ordered.filter(record => record.period.startsWith(year ?? ""));
  const total = yearRecords.reduce((sum, record) => sum + record.amountThb, 0);
  const chart = ordered.slice(-12);
  const max = Math.max(1, ...chart.map(record => record.amountThb));
  const monthlyRent = tenant ? money.format(tenant.areaSqm * tenant.rentalRate) : null;
  return <>
    {year && <div className="floor-metrics"><div><span>Monthly average</span><strong>{money.format(total / yearRecords.length)}</strong></div><div><span>{year} YTD · Demo</span><strong>{money.format(total)}</strong></div></div>}
    {tenant && <section className="floor-inset"><h3>Contract Rent Estimate</h3><DetailRows rows={[
      ["Rental rate", `${money.format(tenant.rentalRate)} / sqm`], ["Area", `${quantity.format(tenant.areaSqm)} sqm`], ["Monthly rent", monthlyRent],
    ]}/></section>}
    {chart.length ? <section className="floor-inset"><h3>Monthly Revenue · Demo</h3>
      <ul className="floor-revenue-chart" aria-label="Monthly revenue in Thai baht">
        {chart.map(record => <li key={record.period} title={`${record.period}: ${money.format(record.amountThb)}`}>
          <span className="sr-only">{record.period}: {money.format(record.amountThb)}</span>
          <span aria-hidden="true" className="floor-revenue-bar"><i style={{ height: `${100 * record.amountThb / max}%` }}/></span>
          <span aria-hidden="true">{monthLabel.format(new Date(`${record.period}-01T00:00:00Z`))}</span>
        </li>)}
      </ul>
    </section> : <p className="floor-card-note">No demo revenue entries for this space.</p>}
  </>;
}

export function UtilityPanel({ utility }: { utility?: SpaceInsights["utility"] }) {
  if (!utility?.systems.length) return <p className="floor-card-note">No utility records for this space.</p>;
  return <>
    <section className="floor-inset">
      <h3>Systems Layout · {quantity.format(utility.widthM)} × {quantity.format(utility.lengthM)} m</h3>
      <div className="floor-system-diagram">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Example utility routes within the space">
          <rect x="3" y="3" width="94" height="94" fill="#f8fbfe" stroke="#204762" strokeWidth="1.35" vectorEffect="non-scaling-stroke"/>
          {utility.systems.map(system => <polyline key={system.reference} fill="none" stroke={utilityTypes[system.kind].color} strokeDasharray={utilityTypes[system.kind].stroke}
            strokeWidth="1.65" vectorEffect="non-scaling-stroke" points={system.route.map(point => point.join(",")).join(" ")}/>)}
        </svg>
        <ul>{utility.systems.map(system => <li key={system.reference}><i style={{ background: utilityTypes[system.kind].color }}/>{system.name}</li>)}</ul>
      </div>
    </section>
    <ul className="floor-system-list">{utility.systems.map(system => {
      const { icon: Icon, color } = utilityTypes[system.kind];
      return <li key={system.reference}><Icon size={17} style={{ color }} aria-hidden="true"/><div><strong>{system.name}</strong>
        <small>{system.reference}{system.reading !== null && ` · ${quantity.format(system.reading)} ${system.unit ?? ""}`}</small></div>
        <span className="floor-system-status" data-system-status={system.status}>{system.status}</span>
      </li>;
    })}</ul>
  </>;
}

export function HistoryPanel({ entries }: { entries: ContractHistoryEntry[] }) {
  if (!entries.length) return <p className="floor-card-note">No lease records for this space.</p>;
  return <section className="floor-inset"><h3>Contract History</h3>
    <ul className="floor-lease-history">{entries.map(({ record, contractSpaceId, currentSpaceIds, history }) => <li key={record.id}>
      <div><strong>{record.tenantName}</strong><strong className="floor-history-rent">{money.format(record.monthlyRentThb)} / mo</strong></div>
      <small>{formatDate(record.startDate)} – {formatDate(record.endDate)}{record.contractNumber && ` · ${record.contractNumber}`}</small>
      <small>Space ID at signing: {contractSpaceId} · Current Space ID: {currentSpaceIds.join(", ") || "—"}</small>
      {history.map(change => <small key={change.id}>{changeSummary(change)} · {formatDate(change.occurredAt)} · {change.actor} · {change.reason}</small>)}
    </li>)}</ul>
  </section>;
}

export function SpaceMovementHistory({ changes }: { changes: SpaceChange[] }) {
  if (!changes.length) return null;
  return <section className="floor-inset"><h3>Merge / Split History</h3>
    <ul className="floor-lease-history">{changes.map(change => <li key={change.id}>
      <strong>{changeSummary(change)}</strong>
      <small>{formatDate(change.occurredAt)} · {change.actor} · {change.reason}</small>
    </li>)}</ul>
  </section>;
}
