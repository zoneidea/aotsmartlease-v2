"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BellRing, Building2, History, Palette, Pencil, Plus, Save, Settings2, ShieldCheck, X } from "lucide-react";
import DemoPageFrame from "@/components/DemoPageFrame";
import { useCommercialDemo } from "@/hooks/useCommercialDemo";
import { adminUsage, seedAdmin, type AdminData, type DemoUser } from "@/lib/commercialDemo";
import { permissionActions, permissionModules, rolePermissions, type RoleGroup } from "@/lib/adminMaster";
import { auditStorageKey, loadAudit, type AuditEntry } from "@/lib/demoAudit";
import { AlertsPanel, PanelHeading, RegistryPanel, ZonesPanel, type Commit } from "./MasterPanels";

const modules = [
  ["users", "Users & Role Groups", ShieldCheck],
  ["zones", "Zone Category Colors", Palette],
  ["alerts", "Alert & Expiry Colors", BellRing],
  ["registry", "Terminals & Buildings", Building2],
  ["audit", "System Audit Log", History],
] as const;
const auditDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

function RolesPanel({ admin, commit }: { admin: AdminData; commit: Commit }) {
  const [selectedId, setSelectedId] = useState("Admin");
  const [draft, setDraft] = useState<RoleGroup | null>(null);
  const [adding, setAdding] = useState(false);
  const selected = admin.roles.find(role => role.id === selectedId) ?? admin.roles[0];
  const role = draft?.id === selected.id ? draft : selected;
  const dirty = JSON.stringify(role) !== JSON.stringify(selected);

  const addRole = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("roleName") ?? "").trim();
    const next = { id: crypto.randomUUID(), name, permissions: rolePermissions() };
    if (commit({ ...admin, roles: [...admin.roles, next] }, { action: "Added role group", target: name })) {
      setSelectedId(next.id);
      setDraft(null);
      setAdding(false);
    }
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dirty) return;
    const changes = permissionModules.flatMap(([module, title]) => permissionActions.filter(([action]) =>
      role.permissions[module][action] !== selected.permissions[module][action]).map(([action, label]) =>
      `${title} / ${label}: ${role.permissions[module][action] ? "allowed" : "off"}`));
    if (commit({ ...admin, roles: admin.roles.map(item => item.id === role.id ? role : item) }, {
      action: "Updated role group", target: role.name, detail: changes.join(" · ") || `Renamed from ${selected.name}`,
    })) setDraft(null);
  };
  return <section className="demo-card master-panel">
    <PanelHeading title="Role Groups & Permission Matrix" description="Configure demo access by module and action."
      action={<button type="button" className="demo-secondary" aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={15}/>New Role Group</button>}/>
    {adding && <form className="master-form master-strip" onSubmit={addRole}>
      <label className="master-grow">Role group name<input name="roleName" maxLength={80} required autoFocus/></label>
      <button className="demo-primary"><Plus size={15}/>Add Role Group</button>
    </form>}
    <div className="master-role-tabs" role="group" aria-label="Role groups">{admin.roles.map(item =>
      <button type="button" className={item.id === role.id ? "demo-primary" : "demo-secondary"} key={item.id}
        aria-pressed={item.id === role.id} onClick={() => {
          if (item.id === role.id || (dirty && !window.confirm("Switch roles and discard unsaved permission changes?"))) return;
          setSelectedId(item.id); setDraft(null);
        }}>{item.name}</button>)}</div>
    <form onSubmit={save}>
      <div className="master-form master-strip">
        <label className="master-grow">Role group name<input value={role.name} onChange={event => setDraft({ ...role, name: event.target.value })} maxLength={80} required/></label>
        <button className="demo-primary" disabled={!dirty}><Save size={15}/>Save Role Changes</button>
      </div>
      <div className="demo-table-wrap"><table className="demo-table master-table permission-table">
        <thead><tr><th>Module / Feature</th>{permissionActions.map(([action, label]) => <th key={action}>{label}</th>)}</tr></thead>
        <tbody>{permissionModules.map(([module, title, description]) => <tr key={module}>
          <td><strong>{title}</strong><small>{description}</small></td>
          {permissionActions.map(([action, label]) => <td key={action}><input type="checkbox" aria-label={`${title} · ${label}`}
            checked={role.permissions[module][action]} onChange={event => setDraft({ ...role, permissions: { ...role.permissions,
              [module]: { ...role.permissions[module], [action]: event.target.checked },
            } })}/></td>)}
        </tr>)}</tbody>
      </table></div>
    </form>
  </section>;
}

function UsersPanel({ admin, commit }: { admin: AdminData; commit: Commit }) {
  const [draft, setDraft] = useState<DemoUser | null>(null);
  const updateUser = (next: DemoUser, action: string, detail?: string) =>
    commit({ ...admin, users: admin.users.some(user => user.id === next.id) ? admin.users.map(user => user.id === next.id ? next : user) : [...admin.users, next] },
      { action, target: next.name, detail });
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    const next = { ...draft, id: draft.id || crypto.randomUUID(), name: draft.name.trim(), email: draft.email.trim(), scope: draft.scope?.trim() };
    if (updateUser(next, draft.id ? "Updated user" : "Added user")) setDraft(null);
  };
  return <section className="demo-card master-panel">
    <PanelHeading title="Assigned Users" description="Assign role groups and enable or disable demo access."
      action={<button className="demo-secondary" onClick={() => setDraft({
        id: "", name: "", email: "", role: admin.roles.find(role => role.id === "Viewer")?.id ?? admin.roles[0].id, enabled: true,
      })}><Plus size={15}/>Add user</button>}/>
    <div className="demo-table-wrap"><table className="demo-table master-table">
      <thead><tr><th>User</th><th>Role group</th><th>Scope</th><th>Access</th><th>Actions</th></tr></thead>
      <tbody>{admin.users.map(user => <tr key={user.id}>
        <td><strong>{user.name}</strong><small>{user.email}</small></td>
        <td><select className="master-table-select" aria-label={"Role for " + user.name} value={user.role} onChange={event => {
          const role = admin.roles.find(item => item.id === event.target.value);
          if (role) updateUser({ ...user, role: role.id }, "Assigned user role", role.name);
        }}>{admin.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select></td>
        <td>{user.scope || "All terminals"}</td>
        <td><span className={`contract-badge ${user.enabled ? "active" : "master-disabled"}`}>{user.enabled ? "Active" : "Disabled"}</span></td>
        <td><div className="master-user-actions">
          <button type="button" className="master-icon" aria-label={"Edit user " + user.name} onClick={() => setDraft(user)}><Pencil size={15}/></button>
          <button type="button" className="demo-secondary" aria-label={(user.enabled ? "Disable " : "Enable ") + user.name}
            onClick={() => updateUser({ ...user, enabled: !user.enabled }, user.enabled ? "Disabled user" : "Enabled user")}>{user.enabled ? "Disable" : "Enable"}</button>
        </div></td>
      </tr>)}</tbody>
    </table></div>
    <p className="master-panel-note">Demo roles and access status are stored locally. Authentication is not connected.</p>
    {draft && <div className="demo-modal-backdrop"><section className="demo-modal small" role="dialog" aria-modal="true" aria-label={draft.id ? "Edit demo user" : "Add demo user"}>
      <div className="demo-modal-header"><h2>{draft.id ? "Edit user" : "Add user"}</h2>
        <button className="demo-icon-only" aria-label="Close" onClick={() => setDraft(null)}><X size={19}/></button></div>
      <form onSubmit={save}>
        <div className="demo-form-grid">
          <label>Name<input required value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
          <label>Email<input type="email" required value={draft.email} onChange={event => setDraft({ ...draft, email: event.target.value })}/></label>
          <label>Role group<select value={draft.role} onChange={event => setDraft({ ...draft, role: event.target.value })}>
            {admin.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select></label>
          <label>Scope<input placeholder="All terminals" value={draft.scope ?? ""} onChange={event => setDraft({ ...draft, scope: event.target.value })}/></label>
        </div>
        <div className="demo-modal-actions"><button type="button" className="demo-secondary" onClick={() => setDraft(null)}>Cancel</button>
          <button className="demo-primary">Save user</button></div>
      </form>
    </section></div>}
  </section>;
}

function Preferences({ admin, commit }: { admin: AdminData; commit: Commit }) {
  return <details className="demo-card master-panel master-preferences">
    <summary><h2>Commercial settings</h2></summary>
    <form className="master-form master-strip" key={JSON.stringify([admin.companyName, admin.defaultRate, admin.expiryDays])} onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      commit({ ...admin, companyName: String(fields.get("companyName")), defaultRate: Number(fields.get("defaultRate")), expiryDays: Number(fields.get("expiryDays")) },
        { action: "Updated preferences", target: "Commercial settings" });
    }}>
      <label className="master-grow">Workspace name<input name="companyName" required defaultValue={admin.companyName}/></label>
      <label>Default rental rate ฿ per sqm<input name="defaultRate" type="number" required min={0} step="0.01" defaultValue={admin.defaultRate}/></label>
      <label>Contract review window<input name="expiryDays" type="number" required min={1} max={365} defaultValue={admin.expiryDays}/></label>
      <button className="demo-primary"><Save size={15}/>Save settings</button>
      <button type="button" className="demo-secondary" onClick={() => {
        if (window.confirm("Restore the commercial preference defaults?")) {
          commit({ ...admin, companyName: seedAdmin.companyName, defaultRate: seedAdmin.defaultRate, expiryDays: seedAdmin.expiryDays },
            { action: "Restored preferences", target: "Commercial settings" });
        }
      }}>Restore defaults</button>
    </form>
  </details>;
}

function AuditPanel({ entries }: { entries: AuditEntry[] }) {
  return <section className="demo-card master-panel">
    <PanelHeading title="System Audit Log" description="Saved workspace changes in Bangkok time."
      action={<span className="master-count">{entries.length} events</span>}/>
    <div className="master-stack">
      {entries.map(entry => <article className="master-audit master-tile" key={entry.id}>
        <div><strong>{entry.action}</strong><span> {entry.target}</span><small>{entry.actor} · {entry.area}{entry.detail && ` · ${entry.detail}`}</small></div>
        <time dateTime={entry.at}>{auditDate.format(new Date(entry.at))}</time>
      </article>)}
      {!entries.length && <div className="demo-empty">Saved changes will appear here.</div>}
    </div>
  </section>;
}

export default function AdminPage() {
  const { admin, ready, saveAdmin } = useCommercialDemo();
  const [module, setModule] = useState<typeof modules[number][0]>("users");
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const usage = ready && (module === "zones" || module === "registry") ? adminUsage() : null;
  useEffect(() => {
    if (module !== "audit") return;
    const refresh = () => setAudit(loadAudit());
    const onStorage = (event: StorageEvent) => { if (event.key === auditStorageKey) refresh(); };
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [module]);
  const commit: Commit = (next, change) => {
    if (!ready) return false;
    try {
      saveAdmin(next, change);
      setError(false);
      setMessage("Saved locally");
      return true;
    } catch (cause) {
      setError(true);
      setMessage(cause instanceof Error ? cause.message : "Could not save settings.");
      return false;
    }
  };
  const counts = {
    users: `${admin.roles.length} roles`, zones: admin.zones.length, alerts: `${admin.alerts.length} rules`,
    registry: `${admin.terminals.length}T · ${admin.buildings.length}B`, audit: "Local",
  };
  return <DemoPageFrame page="admin" title="System Administration & Master Setup" subtitle="Browser workspace" icon={<Settings2 size={18}/>}
    action={<span className="contract-badge active">Demo workspace</span>}>
    <h1 className="sr-only">System Administration &amp; Master Setup</h1>
    <div className="master-layout">
      <aside className="demo-card master-sidebar">
        <h2>Configuration Modules</h2>
        <nav aria-label="Configuration modules">
          {modules.map(([id, label, Icon]) => <button type="button" key={id} aria-pressed={module === id}
            onClick={() => { setModule(id); setMessage(""); }}><Icon size={16}/><span>{label}</span><small>{counts[id]}</small></button>)}
        </nav>
      </aside>
      <div className="master-content">
        {!ready ? <div className="demo-card demo-empty">Loading workspace settings…</div> : <>
          {module === "users" && <><RolesPanel admin={admin} commit={commit}/><UsersPanel admin={admin} commit={commit}/><Preferences admin={admin} commit={commit}/></>}
          {module === "zones" && <ZonesPanel admin={admin} usage={usage} commit={commit}/>}
          {module === "alerts" && <AlertsPanel admin={admin} commit={commit}/>}
          {module === "registry" && <RegistryPanel admin={admin} usage={usage} commit={commit}/>}
          {module === "audit" && <AuditPanel entries={audit}/>}
        </>}
      </div>
    </div>
    {message && <div className={`toast ${error ? "master-error" : ""}`} role={error ? "alert" : "status"}>
      {message}<button aria-label="Dismiss notice" onClick={() => setMessage("")}>×</button>
    </div>}
  </DemoPageFrame>;
}
