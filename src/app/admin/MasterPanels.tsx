"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { BellRing, Building2, Layers3, Lock, Plus, Save, Trash2 } from "lucide-react";
import type { AdminData, adminUsage } from "@/lib/commercialDemo";
import { defaultZones, type AlertRule } from "@/lib/adminMaster";
import type { AuditChange } from "@/lib/demoAudit";

export type Commit = (next: AdminData, change: Omit<AuditChange, "area">) => boolean;
type Usage = ReturnType<typeof adminUsage> | null;
const input = (fields: FormData, key: string) => String(fields.get(key) ?? "").trim();

function submitForm(event: FormEvent<HTMLFormElement>, save: (fields: FormData) => boolean, clear = false) {
  event.preventDefault();
  const form = event.currentTarget;
  if (save(new FormData(form)) && clear) form.reset();
}

export function PanelHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <header className="master-panel-heading">
    <div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}
  </header>;
}

function Remove({ label, locked, title, onClick }: { label: string; locked?: boolean; title?: string; onClick: () => boolean }) {
  const Icon = locked ? Lock : Trash2;
  return <button type="button" className="master-icon" aria-label={label} disabled={locked} title={title ?? label}
    onClick={() => { if (window.confirm(label + "?")) onClick(); }}><Icon size={15}/></button>;
}

export function ZonesPanel({ admin, usage, commit }: { admin: AdminData; usage: Usage; commit: Commit }) {
  const add = (fields: FormData) => {
    const zone = { name: input(fields, "name"), fill: input(fields, "fill"), edge: input(fields, "edge") };
    return commit({ ...admin, zones: [...admin.zones, zone] }, { action: "Added zone", target: zone.name, detail: `${zone.fill} / ${zone.edge}` });
  };
  return <section className="demo-card master-panel">
    <PanelHeading title="Zone Category Colors" description="Set default fill and border colors for commercial zones."/>
    <form className="master-form master-strip" onSubmit={event => submitForm(event, add, true)}>
      <label className="master-grow">New zone<input name="name" placeholder="Zone name" required maxLength={80}/></label>
      <label>Fill <input aria-label="New zone fill" name="fill" type="color" defaultValue={defaultZones[0].fill}/></label>
      <label>Border <input aria-label="New zone border" name="edge" type="color" defaultValue={defaultZones[0].edge}/></label>
      <button className="demo-primary"><Plus size={15}/>Add Zone</button>
    </form>
    <div className="master-zone-grid">
      {admin.zones.map(zone => {
        const count = usage?.zoneCount(zone.name) ?? 0;
        const save = (fields: FormData) => {
          const next = { ...zone, fill: input(fields, "fill"), edge: input(fields, "edge") };
          return commit({ ...admin, zones: admin.zones.map(item => item.name === zone.name ? next : item) }, {
            action: "Updated zone colors", target: zone.name, detail: `${zone.fill} / ${zone.edge} → ${next.fill} / ${next.edge}`,
          });
        };
        return <article className="master-tile" key={zone.name}>
          <div className="master-zone-head">
            <span className="master-zone-preview" style={{ backgroundColor: zone.fill, borderColor: zone.edge }}>{zone.name}</span>
            <div><strong>{zone.name} Zone</strong> <span className="master-count">{count} {count === 1 ? "space" : "spaces"}</span>
              <small>Fill {zone.fill.toUpperCase()} · Border {zone.edge.toUpperCase()}</small></div>
          </div>
          <form className="master-form master-controls" onSubmit={event => submitForm(event, save)}>
            <label>Fill <input type="color" name="fill" aria-label={zone.name + " fill"} defaultValue={zone.fill}/></label>
            <label>Border <input type="color" name="edge" aria-label={zone.name + " border"} defaultValue={zone.edge}/></label>
            <button className="demo-secondary"><Save size={14}/>Save</button>
            <Remove label={"Delete zone " + zone.name} locked={!usage || count > 0} title={count ? "Used by a saved space or its history" : undefined}
              onClick={() => commit({ ...admin, zones: admin.zones.filter(item => item.name !== zone.name) }, { action: "Deleted zone", target: zone.name })}/>
          </form>
        </article>;
      })}
    </div>
  </section>;
}

function RuleFields({ rule }: { rule?: AlertRule }) {
  return <>
    <label>Days before expiry<input type="number" name="days" min={1} max={365} required defaultValue={rule?.days ?? 45}/></label>
    <label className="master-grow">Rule label<input name="label" required maxLength={80} defaultValue={rule?.label} placeholder="Urgent notice"/></label>
    <label>Alert color<input type="color" name="color" defaultValue={rule?.color ?? "#03a9f4"}/></label>
    <label>Channel<select name="channel" defaultValue={rule?.channel ?? "Viewer highlight"}>
      <option>Viewer highlight</option><option>Email (demo)</option><option>Weekly digest (demo)</option>
    </select></label>
  </>;
}

export function AlertsPanel({ admin, commit }: { admin: AdminData; commit: Commit }) {
  const save = (fields: FormData, old?: AlertRule) => {
    const rule = { id: old?.id ?? crypto.randomUUID(), label: input(fields, "label"), days: Number(input(fields, "days")),
      color: input(fields, "color"), channel: input(fields, "channel"), enabled: old?.enabled ?? true };
    return commit({ ...admin, alerts: old ? admin.alerts.map(item => item.id === old.id ? rule : item) : [...admin.alerts, rule] },
      { action: old ? "Updated alert rule" : "Added alert rule", target: rule.label, detail: `≤ ${rule.days} days · ${rule.color} · ${rule.channel}` });
  };
  return <section className="demo-card master-panel master-alert-panel">
    <PanelHeading title="Contract Expiry Alert Rules" description="Configure expiration thresholds and colors on the Floorplan Viewer."
      action={<span className="master-count">Viewer sync</span>}/>
    <form className="master-form master-strip" aria-label="Add alert rule" onSubmit={event => submitForm(event, fields => save(fields), true)}>
      <RuleFields/><button className="demo-primary"><BellRing size={15}/>Add Rule</button>
    </form>
    <div className="master-stack">
      {[...admin.alerts].sort((a, b) => a.days - b.days).map(rule => <article key={rule.id} className="master-tile">
        <div className="master-alert-title"><i style={{ backgroundColor: rule.color }}/><strong>{rule.label}</strong>
          <span className="master-count">≤ {rule.days} days</span></div>
        <form className="master-form master-controls" aria-label={"Edit rule " + rule.label} onSubmit={event => submitForm(event, fields => save(fields, rule))}>
          <RuleFields rule={rule}/>
          <button className="demo-secondary"><Save size={14}/>Save</button>
          <button type="button" className="master-switch" aria-pressed={rule.enabled} onClick={() =>
            commit({ ...admin, alerts: admin.alerts.map(item => item.id === rule.id ? { ...item, enabled: !item.enabled } : item) },
              { action: rule.enabled ? "Disabled alert rule" : "Enabled alert rule", target: rule.label })}>{rule.enabled ? "On" : "Off"}</button>
          <Remove label={"Delete alert " + rule.label} onClick={() => commit({ ...admin, alerts: admin.alerts.filter(item => item.id !== rule.id) },
            { action: "Deleted alert rule", target: rule.label })}/>
        </form>
      </article>)}
      {!admin.alerts.length && <p className="demo-empty">No alert rules configured.</p>}
    </div>
  </section>;
}

export function RegistryPanel({ admin, usage, commit }: { admin: AdminData; usage: Usage; commit: Commit }) {
  const [terminalId, setTerminalId] = useState("");
  const terminal = admin.terminals.find(item => item.id === terminalId) ?? admin.terminals[0];
  return <section className="demo-card master-panel">
    <PanelHeading title="Terminal, Building & Floor Registry" description="Organize buildings and their floor plans by terminal."/>
    <form className="master-form master-strip" onSubmit={event => submitForm(event, fields => {
      const name = input(fields, "terminal");
      return commit({ ...admin, terminals: [...admin.terminals, { id: crypto.randomUUID(), name }] }, { action: "Added terminal", target: name });
    }, true)}>
      <label className="master-grow">New terminal<input name="terminal" placeholder="Terminal name" maxLength={80} required/></label>
      <button className="demo-secondary"><Plus size={15}/>Add Terminal</button>
    </form>
    <form className="master-form master-strip" onSubmit={event => submitForm(event, fields => {
      if (!terminal) return false;
      const building = { id: crypto.randomUUID(), terminalId: terminal.id, name: input(fields, "name"), code: input(fields, "code"), floors: [] };
      return commit({ ...admin, buildings: [...admin.buildings, building] }, { action: "Added building", target: building.name, detail: terminal.name });
    }, true)}>
      <label>Target terminal<select value={terminal?.id ?? ""} onChange={event => setTerminalId(event.target.value)}>
        {admin.terminals.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label className="master-grow">Building name<input placeholder="South Concourse" name="name" maxLength={80} required/></label>
      <label>Building code<input placeholder="T2-P6" name="code" maxLength={80} required/></label>
      <button className="demo-primary" disabled={!terminal}><Building2 size={15}/>Add Building</button>
    </form>
    <div className="master-stack">
      {admin.terminals.map(item => {
        const buildings = admin.buildings.filter(building => building.terminalId === item.id);
        return <section className="master-terminal" key={item.id}>
          <header><strong><Building2 size={15}/>{item.name}</strong><span>{buildings.length} buildings · {buildings.reduce((sum, building) => sum + building.floors.length, 0)} floors</span>
            <Remove label={"Delete terminal " + item.name} locked={buildings.length > 0} title={buildings.length ? "Remove its unused buildings first" : undefined}
              onClick={() => commit({ ...admin, terminals: admin.terminals.filter(other => other.id !== item.id) }, { action: "Deleted terminal", target: item.name })}/>
          </header>
          <div className="master-terminal-buildings">
            <details className="master-edit">
              <summary>Edit terminal</summary>
              <form className="master-form" onSubmit={event => submitForm(event, fields => {
                const name = input(fields, "name");
                return commit({ ...admin, terminals: admin.terminals.map(other => other.id === item.id ? { ...item, name } : other) },
                  { action: "Renamed terminal", target: item.name, detail: name });
              })}>
                <label className="master-grow">Terminal name<input name="name" defaultValue={item.name} maxLength={80} required/></label>
                <button className="demo-secondary"><Save size={14}/>Save Terminal</button>
              </form>
            </details>
            {buildings.map(building => {
              const buildingUsed = !usage || usage.locationInUse(building.name);
              const buildingLocked = buildingUsed || building.floors.length > 0;
              return <article className="master-tile" key={building.id}>
                <div className="master-building-head">
                  <div><strong>{building.name}</strong><small>{building.code} · {building.floors.length} floors</small></div>
                  <form className="master-form master-controls" onSubmit={event => submitForm(event, fields => {
                    const floor = input(fields, "floor");
                    if (!floor) return false;
                    return commit({ ...admin, buildings: admin.buildings.map(other => other.id === building.id ? { ...building, floors: [...building.floors, floor] } : other) },
                      { action: "Added floor", target: building.name + " / " + floor });
                  }, true)}>
                    <label><span className="sr-only">New floor in {building.name}</span><input name="floor" placeholder="New floor (e.g. Floor 4)" required maxLength={80}/></label>
                    <button className="demo-primary"><Plus size={15}/>Add Floor</button>
                    <Remove label={"Delete building " + building.name} locked={buildingLocked} title={buildingLocked ? "Building has floors or is in use" : undefined}
                      onClick={() => commit({ ...admin, buildings: admin.buildings.filter(other => other.id !== building.id) }, { action: "Deleted building", target: building.name })}/>
                  </form>
                </div>
                <details className="master-edit">
                  <summary>Edit building</summary>
                  <form className="master-form" onSubmit={event => submitForm(event, fields => {
                    const name = buildingUsed ? building.name : input(fields, "name");
                    const code = input(fields, "code");
                    const terminalId = input(fields, "terminal");
                    return commit({ ...admin, buildings: admin.buildings.map(other => other.id === building.id ? { ...building, name, code, terminalId } : other) },
                      { action: "Updated building", target: building.name, detail: `${name} · ${code} · ${admin.terminals.find(item => item.id === terminalId)?.name ?? ""}` });
                  })}>
                    <label className="master-grow">Building name<input name="name" defaultValue={building.name} readOnly={buildingUsed} maxLength={80} required/></label>
                    <label>Building code<input name="code" defaultValue={building.code} maxLength={80} required/></label>
                    <label>Terminal<select name="terminal" defaultValue={building.terminalId}>
                      {admin.terminals.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select></label>
                    <button className="demo-secondary"><Save size={14}/>Save Building</button>
                  </form>
                </details>
                <div className="master-floor-grid">{building.floors.map(floor => {
                  const plan = usage?.plans.find(doc => doc.meta.building === building.name && doc.meta.floor === floor);
                  const used = !usage || usage.locationInUse(building.name, floor);
                  return <div className="master-floor" key={floor}><Layers3 size={16}/><div><strong>{floor}</strong>
                    <small>{plan ? `v${plan.meta.version} · 1:${plan.settings.scale} · ${plan.blocks.length} spaces` : "0 spaces"}</small></div>
                    <span className={`contract-badge ${plan?.meta.published ? "active" : "pending"}`}>{plan?.meta.published ? "Published" : "Draft"}</span>
                    <Remove label={`Delete ${floor} in ${building.name}`} locked={used} title={used ? "Used by a saved plan or lease" : undefined}
                      onClick={() => commit({ ...admin, buildings: admin.buildings.map(other => other.id === building.id ? { ...building, floors: building.floors.filter(level => level !== floor) } : other) },
                        { action: "Deleted floor", target: building.name + " / " + floor })}/>
                  </div>;
                })}</div>
              </article>;
            })}
            {!buildings.length && <span className="master-note">No buildings registered.</span>}
          </div>
        </section>;
      })}
    </div>
  </section>;
}
