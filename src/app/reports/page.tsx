"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowDownAZ, ArrowUpAz, BarChart3, FileSpreadsheet, FileText, Search } from "lucide-react";
import DemoPageFrame from "@/components/DemoPageFrame";
import { useCommercialResource } from "@/lib/commercialClient";
import { spaceCodeKey } from "@/lib/commercialDemo";
import { defaultPlanLocation, planLocationQuery, type PlanLocation } from "@/lib/floorPlanApi";
import { changeSummary } from "@/lib/spaceContracts";
import { downloadWorkspaceCsv } from "@/lib/workspaceCsv";

const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const months = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const thb = (amount: number) => `฿${format.format(amount)}`;
const locationKey = ({ building, floor }: PlanLocation) => JSON.stringify([building, floor]);
const shortDate = (date?: string) => date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(2, 4)}` : date || "—";
const zoneStyles: Record<string, { color: string; label: string }> = {
  Retail: { color: "#04785d", label: "Retail & Duty Free" },
  "F&B": { color: "#f4b51b", label: "Food & Beverage (F&B)" },
  Lounge: { color: "#14b8a6", label: "Executive Lounges" },
  Service: { color: "#0ea5e9", label: "Service & Telecom" },
  Bank: { color: "#ec4899", label: "Banking & FX" },
  Others: { color: "#8495a9", label: "Others" },
};
const expiryLabels = [
  { tone: "critical", label: "Critical · Expiring ≤30 days" },
  { tone: "warning", label: "Warning · Expiring 31–60 days" },
  { tone: "notice", label: "Notice · Expiring 61–90 days" },
];

function ReportKpi({ label, value, unit, note, badge, tone = "blue" }: {
  label: string; value: string; unit: string; note: string; badge?: string; tone?: "blue" | "positive" | "critical";
}) {
  return <div className={`demo-card report-metric report-metric-${tone}`}>
    <div className="report-metric-head"><span>{label}</span>{badge && <span className="report-metric-badge">{badge}</span>}</div>
    <div className="report-metric-value"><strong>{value}</strong>{value !== "—" && <span>{unit}</span>}</div>
    <small>{note}</small>
  </div>;
}

function CardTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="dashboard-card-title"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>;
}

function RevenueChart({ data, target }: { data: { period: string; amountThb: number }[]; target: number | null }) {
  const width = 640, height = 202, left = 52, right = 12, top = 15, bottom = 28;
  const inner = height - top - bottom;
  const step = (width - left - right) / data.length;
  const barWidth = Math.min(45, step * .56);
  const max = Math.ceil(Math.max(target ?? 0, ...data.map(row => row.amountThb), 1) / 1_500_000) * 1_500_000;
  const y = (amount: number) => top + inner * (1 - amount / max);
  return <div role="group" aria-label="Monthly sample revenue" className="report-chart">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Recorded sample revenue by month${target ? ` and a ${thb(target)} target` : ""}`}>
      {[0, 1, 2, 3].map(tick => {
        const amount = max / 3 * tick;
        return <g key={tick}><line x1={left} x2={width - right} y1={y(amount)} y2={y(amount)} className={tick === 0 ? "chart-baseline" : "chart-gridline"}/>
          <text className="chart-axis" x={left - 8} y={y(amount) + 3} textAnchor="end">{compact.format(amount)}</text></g>;
      })}
      {target !== null && <line data-testid="revenue-target" x1={left} x2={width - right} y1={y(target)} y2={y(target)} className="chart-target"/>}
      {data.map(({ period, amountThb }, index) => {
        const x = left + step * (index + .5);
        const barY = y(amountThb);
        return <g key={period}>
          <title>{period} · {thb(amountThb)}</title>
          <path className={index === data.length - 1 ? "chart-bar chart-bar-current" : "chart-bar"}
            d={`M ${x - barWidth / 2} ${y(0)} V ${barY + 5} q 0 -5 5 -5 h ${barWidth - 10} q 5 0 5 5 V ${y(0)} Z`}/>
          <text className="chart-value" x={x} y={barY - 6} textAnchor="middle">{compact.format(amountThb)}</text>
          <text className="chart-axis" x={x} y={y(0) + 18} textAnchor="middle">{months.format(new Date(`${period}-01T00:00:00Z`))}</text>
        </g>;
      })}
    </svg>
  </div>;
}

export default function ReportsPage() {
  const { result: report, snapshot, error, loading, retry } = useCommercialResource("reports");
  const [period, setPeriod] = useState("ytd");
  const [contractQuery, setContractQuery] = useState("");
  const [detailQuery, setDetailQuery] = useState("");
  const [zone, setZone] = useState("");
  const [ascending, setAscending] = useState(true);
  const defaultFloor = locationKey(defaultPlanLocation);
  const [detailFloor, setDetailFloor] = useState(defaultFloor);
  const year = report?.trendYear ?? 2026;
  const trend = (report?.trend ?? []).filter(row => period === "12m" ||
    (row.period.startsWith(`${year}-`) && (period !== "q1" || row.period.slice(5) <= "03")));
  const latest = trend.at(-1);
  const previous = trend.at(-2);
  const growth = latest && previous?.amountThb ? (latest.amountThb / previous.amountThb - 1) * 100 : null;
  const target = report?.trendTargetThb ?? null;
  const trendLabel = trend.length ? `${months.format(new Date(`${trend[0].period}-01T00:00:00Z`))} – ${months.format(new Date(`${trend.at(-1)!.period}-01T00:00:00Z`))} ${year}` : `FY ${year}`;
  const expiring = report?.expiry.find(item => item.window === 90);
  const logos = new Map(snapshot?.tenants.map(tenant => [tenant.id, tenant.logoDataUrl]));
  const matchingContracts = (report?.contracts ?? []).filter(entry =>
    entry.relatedSpaceIds.some(code => code.includes(spaceCodeKey(contractQuery))));
  const detailRows = (report?.spaces ?? []).filter(space =>
    (!detailFloor || locationKey(space) === detailFloor) && (!zone || space.zoning === zone) &&
    `${space.spaceCode} ${space.name} ${space.tenant?.shopName ?? ""} ${space.tenant?.tenantName ?? ""} ${space.tenant?.contractNumber ?? ""}`
      .toLowerCase().includes(detailQuery.trim().toLowerCase()))
    .sort((a, b) => (ascending ? 1 : -1) * a.spaceCode.localeCompare(b.spaceCode, undefined, { numeric: true }));

  const resetFilters = () => { setDetailQuery(""); setZone(""); setDetailFloor(defaultFloor); setAscending(true); };
  const exportSpaces = () => downloadWorkspaceCsv([
    ["Space ID", "Space name", "Building", "Floor", "Zoning", "Space status", "Tenant", "Shop", "Contract status", "Area sqm", "Rate THB/sqm", "Min guarantee THB/sqm", "Estimated monthly rent THB"],
    ...detailRows.map(space => {
      const tenant = space.tenant;
      return [space.spaceCode, space.name, space.building, space.floor, space.zoning, space.status, tenant?.tenantName ?? "", tenant?.shopName ?? "",
        tenant?.contractStatus ?? "", tenant?.areaSqm ?? "", tenant?.rentalRate ?? "", tenant?.minGuaranteeRate ?? "",
        tenant && ["Active", "Expiring"].includes(tenant.contractStatus) ? tenant.areaSqm * tenant.rentalRate : ""];
    }),
  ], "dmk-commercial-report.csv");
  const exportContracts = () => downloadWorkspaceCsv([
    ["Building", "Floor", "Contract", "Tenant", "Space ID at signing", "Current Space IDs", "Merge / Split history"],
    ...matchingContracts.map(({ location, record, contractSpaceId, currentSpaceIds, history }) => [
      location.building, location.floor, record.contractNumber, record.tenantName, contractSpaceId, currentSpaceIds.join(", "),
      history.map(change => `${change.occurredAt} | ${change.actor} | ${change.reason} | ${changeSummary(change)}`).join("\n"),
    ]),
  ], "dmk-contract-space-history.csv");

  return <DemoPageFrame page="reports" title="Report & Analytics" subtitle="Commercial revenue and occupancy" icon={<BarChart3 size={17}/>}
    filters={
      <select className="workspace-toolbar-filter" aria-label="Select reporting period" value={period} onChange={event => setPeriod(event.target.value)}>
        <option value="ytd">FY {year} · Jan – Jul (YTD)</option><option value="q1">FY {year} · Jan – Mar</option><option value="12m">Last 12 Months</option>
      </select>
    }
    action={<div className="workspace-toolbar-actions">
      <button className="demo-secondary report-excel" aria-label="Export CSV" disabled={!report} onClick={exportSpaces}><FileSpreadsheet size={16}/> Export Excel CSV</button>
      <button className="demo-primary" disabled={!report} onClick={() => window.print()}><FileText size={16}/> Export PDF</button>
    </div>}>
    <h1 className="sr-only">Report &amp; Analytics</h1>
    <nav className="report-jumps" aria-label="Report sections">
      <a href="#monthly-revenue" onClick={() => setPeriod("12m")}>12M Revenue</a>
      <a href="#occupancy">Occupancy</a><a href="#revenue-detail">Zoning &amp; Tenant</a>
      <a href="#expiry-exposure">Expiring 30/60/90d</a>
    </nav>
    {error && <div className="demo-card workspace-load-error"><span role="alert">{error}</span><button className="demo-secondary" onClick={retry}>Retry</button></div>}
    <div className="report-metrics">
      <ReportKpi label="Total Revenue (Monthly)" value={latest ? compact.format(latest.amountThb) : "—"} unit="THB"
        note="Recorded sample revenue" tone={growth !== null && growth < 0 ? "critical" : "positive"}
        badge={growth === null ? undefined : `${growth >= 0 ? "+" : ""}${format.format(growth)}%`}/>
      <ReportKpi label="Average Rental Rate" value={report?.area ? format.format(report.rent / report.area) : "—"} unit="THB/m²"
        note={report?.minGuaranteeAverage != null ? `Avg min guarantee: ${format.format(report.minGuaranteeAverage)} THB/m²` : "Weighted by leased area"}/>
      <ReportKpi label="Occupancy Rate" value={report ? `${report.occupancy}%` : "—"} unit=""
        note={`${report?.occupied ?? 0} occupied · ${report?.vacant ?? 0} vacant`} badge={report ? `${report.total} spaces` : undefined} tone="positive"/>
      <ReportKpi label="Expiring Contracts (≤90d)" value={expiring ? compact.format(expiring.rent) : "—"} unit="THB/mo" tone="critical"
        note={`${report?.expiryBands[0]?.count ?? 0} critical within 30 days`} badge={expiring ? `${expiring.count} ${expiring.count === 1 ? "lease" : "leases"}` : undefined}/>
    </div>
    <div className="report-panels report-panels-financial">
      <section id="monthly-revenue" className="demo-card dashboard-card workspace-report-section">
        <CardTitle title={`Monthly Lease Revenue Trend (${period === "12m" ? "Last 12 months" : trendLabel})`}
          description={target === null ? "Recorded sample amounts" : `Sample billed revenue vs ${compact.format(target)} THB monthly target`}
          action={<div className="report-legend-key"><span><i/> Actual</span>{target !== null && <span><i/> Target</span>}</div>}/>
        {trend.length ? <RevenueChart data={trend} target={target}/> :
          <div className="demo-empty">{loading ? "Loading sample revenue…" : "No sample months for this period."}</div>}
      </section>
      <section id="zoning-yield" className="demo-card dashboard-card workspace-report-section">
        <CardTitle title="Revenue & Yield by Business Zoning" description="Estimated monthly rent from signed leases"
          action={<a className="report-card-link" href="#revenue-detail">Full Report →</a>}/>
        <div className="dashboard-zoning">{(report?.zonings ?? []).map(row => {
          const style = zoneStyles[row.zoning] ?? { ...zoneStyles.Others, label: row.zoning };
          const share = report?.rent ? Math.round(row.rent / report.rent * 100) : 0;
          return <div className="dashboard-zone" key={row.zoning}>
            <div><strong><i style={{ background: style.color }}/>{style.label}</strong><span>{compact.format(row.rent)} ฿ ({share}%)</span></div>
            <div className="dashboard-zone-track" aria-hidden="true"><i style={{ width: `${share}%`, background: style.color }}/></div>
          </div>;
        })}</div>
        {report && !report.zonings.length && <div className="demo-empty">No active or expiring mapped leases.</div>}
      </section>
    </div>
    <div className="report-panels report-panels-operational">
      <section id="occupancy" className="demo-card dashboard-card workspace-report-section">
        <CardTitle title="Occupancy by status · Building & floor"
          action={<Link href="/floor-plan" className="report-card-link">Full Report →</Link>}/>
        <div className="demo-table-wrap dashboard-occupancy"><table className="demo-table commercial-table">
          <thead><tr><th>Zone / floor</th><th className="numeric">Spaces</th><th className="numeric">Occupied</th><th className="numeric">On process</th><th className="numeric">Vacant</th><th className="numeric">Occupancy %</th></tr></thead>
          <tbody>{(report?.floors ?? []).map(floor => <tr key={locationKey(floor)}>
            <td>{floor.building} · {floor.floor}</td><td className="numeric">{floor.total}</td><td className="numeric report-positive">{floor.occupied}</td>
            <td className="numeric report-warning">{floor.inProcess}</td><td className="numeric">{floor.vacant}</td>
            <td className="numeric report-emphasis">{floor.total ? `${format.format(floor.occupied / floor.total * 100)}%` : "—"}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      <section id="expiry-exposure" className="demo-card dashboard-card workspace-report-section">
        <CardTitle title="Contract Expiry Exposure (30 / 60 / 90 Days)"
          action={<Link href="/tenants" className="report-card-link">Full Report →</Link>}/>
        <div className="dashboard-expiry">{(report?.expiryBands ?? []).map((bucket, i) => <div className={`dashboard-expiry-band ${expiryLabels[i].tone}`} key={bucket.to}>
          <div><strong>{expiryLabels[i].label}</strong><small>{bucket.leases.map(lease => `${lease.spaceCode} (${lease.shopName})`).join(", ") || "No contracts"}</small></div>
          <div><strong>{thb(bucket.rent)} / mo</strong><small>{bucket.count} {bucket.count === 1 ? "contract" : "contracts"}</small></div>
        </div>)}</div>
      </section>
    </div>
    <section id="revenue-detail" className="demo-card dashboard-card workspace-report-section">
      <CardTitle title="Tenant, Contract & Concession Revenue Report" description="Shop logo, contact, business type, fixed rate, minimum guarantee and lease term"
        action={<div className="demo-filters dashboard-filters">
          <label className="demo-search"><Search size={16}/><input type="search" aria-label="Search revenue report" placeholder="Search shop, Space ID, contract" value={detailQuery} onChange={event => setDetailQuery(event.target.value)}/></label>
          <select aria-label="Report floor" value={detailFloor} onChange={event => setDetailFloor(event.target.value)}><option value="">All floors</option>
            {(report?.floors ?? []).map(floor => <option key={locationKey(floor)} value={locationKey(floor)}>{floor.building} · {floor.floor}</option>)}
          </select>
          <select aria-label="Report zoning" value={zone} onChange={event => setZone(event.target.value)}><option value="">All Business Types</option>
            {[...new Set((report?.spaces ?? []).map(space => space.zoning))].sort().map(key => <option key={key}>{key}</option>)}
          </select>
          <button type="button" className="demo-secondary" aria-label={ascending ? "Sort Z to A" : "Sort A to Z"} onClick={() => setAscending(value => !value)}>
            {ascending ? <ArrowDownAZ size={16}/> : <ArrowUpAz size={16}/>} {ascending ? "A–Z" : "Z–A"}
          </button><button type="button" className="demo-secondary" onClick={resetFilters}>Reset</button>
        </div>}/>
      <div className="demo-table-wrap"><table className="demo-table commercial-table dashboard-detail-table">
        <thead><tr><th>Space ID</th><th>Logo &amp; Shop Name</th><th>Tenant &amp; Contact</th><th>Zoning / Type</th><th>Contract No.</th><th className="numeric">Area</th><th className="numeric">Fixed/m²</th><th className="numeric">Min Guar./m²</th><th>Lease Term</th><th>Status</th></tr></thead>
        <tbody>{detailRows.map(space => {
          const tenant = space.tenant;
          const shop = tenant?.shopName || space.name;
          const logo = tenant && logos.get(tenant.id);
          return <tr key={`${locationKey(space)}/${space.id}`}>
            <td><Link className="dashboard-space-code" href={`/floor-plan/${encodeURIComponent(space.id)}${planLocationQuery(space)}`}>{space.spaceCode}</Link></td>
            <td><span className="dashboard-shop">{logo ? <Image src={logo} width={25} height={25} unoptimized alt=""/> :
              <span aria-hidden="true" style={{ background: (zoneStyles[space.zoning] ?? zoneStyles.Others).color }}>{shop.slice(0, 2).toUpperCase()}</span>}<strong>{shop}</strong></span></td>
            <td>{tenant?.tenantName || "—"}<small>{tenant?.contact}</small></td>
            <td><span className="dashboard-zoning-tag">{space.zoning}</span><small>{space.building} · {space.floor}</small></td>
            <td className="dashboard-data">{tenant?.contractNumber || "—"}</td>
            <td className="numeric">{tenant ? `${format.format(tenant.areaSqm)} m²` : "—"}</td>
            <td className="numeric report-emphasis">{tenant ? thb(tenant.rentalRate) : "—"}</td>
            <td className="numeric report-positive">{tenant?.minGuaranteeRate === undefined ? "—" : thb(tenant.minGuaranteeRate)}</td>
            <td className="nowrap dashboard-data">{shortDate(tenant?.startDate)} – {shortDate(tenant?.endDate)}</td>
            <td><span className={`contract-badge commercial-badge ${(tenant?.contractStatus ?? space.status).toLowerCase()}`}>{tenant?.contractStatus ?? space.status}</span></td>
          </tr>;
        })}</tbody>
      </table>{!detailRows.length && <div className="demo-empty">{loading ? "Loading report…" : "No spaces match the filters."}</div>}</div>
    </section>
    <section id="contract-history" className="demo-card dashboard-card workspace-report-section">
      <CardTitle title="Contract and Space History" description="Space IDs at signing and their current descendants across saved floors."
        action={<button type="button" className="demo-secondary" onClick={exportContracts} disabled={!report}><FileSpreadsheet size={15}/> Export contract history</button>}/>
      <div className="demo-filters"><label className="demo-search"><input type="search" aria-label="Search contract space ID"
        placeholder="Search original or current Space ID" value={contractQuery} onChange={event => setContractQuery(event.target.value)}/></label></div>
      <div className="demo-table-wrap"><table className="demo-table commercial-table">
        <thead><tr><th>Contract</th><th>Space ID at signing</th><th>Current Space ID</th><th>Merge / Split history</th></tr></thead>
        <tbody>{matchingContracts.map(({ location, record, contractSpaceId, currentSpaceIds, history }) => <tr key={`${location.building}/${location.floor}/${record.id}`}>
          <td><strong>{record.contractNumber || record.tenantName}</strong><small>{record.tenantName} · {location.building} / {location.floor}</small></td>
          <td><Link href={`/floor-plan/${encodeURIComponent(contractSpaceId)}${planLocationQuery(location)}#history`}>{contractSpaceId}</Link></td>
          <td>{currentSpaceIds.join(", ") || "—"}</td>
          <td>{history.length ? <ul>{history.map(change => <li key={change.id}>{changeSummary(change)}<small>{change.occurredAt.slice(0, 10)} · {change.actor} · {change.reason}</small></li>)}</ul> : "—"}</td>
        </tr>)}</tbody>
      </table>{!matchingContracts.length && <p className="demo-empty">{loading ? "Loading contract history…" : "No matching contracts."}</p>}</div>
    </section>
  </DemoPageFrame>;
}
