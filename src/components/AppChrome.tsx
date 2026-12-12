"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, ChevronDown, Layers, Map, Plane, Settings2, Store } from "lucide-react";

type Page = "viewer" | "floorplan" | "tenants" | "reports" | "admin";

const items = [
  { id: "viewer", href: "/floor-plan", label: "Floor Plan", icon: Map },
  { id: "floorplan", href: "/", label: "Floor Plan Editor", icon: Layers },
  { id: "tenants", href: "/tenants", label: "Tenants", icon: Store },
  { id: "reports", href: "/reports", label: "Report & Analytics", icon: BarChart3 },
  { id: "admin", href: "/admin", label: "Admin", icon: Settings2 },
] as const;

export default function AppChrome({ active, building = "Terminal 2", beforeNavigate }: { active: Page; building?: string; beforeNavigate?: () => Promise<boolean> }) {
  const router = useRouter();
  return <div className="app-chrome">
    <header className="brand-bar">
      <div className="brand"><Plane size={28} strokeWidth={3}/><strong>DMK</strong><span className="brand-divider"/><div><b>Airport Commercial Space Management</b><small>Don Mueang International Airport · Leasing &amp; Operations</small></div></div>
      <div className="brand-middle"><span className="terminal-badge">{building}</span>{active === "viewer" && <span className="view-badge">View mode</span>}<span className="demo-badge">DEMO DATA</span></div>
      <div className="user-chip"><span className="avatar">NP</span><span>Demo Admin<small>Local workspace</small></span><ChevronDown size={16}/></div>
    </header>
    <nav className="module-bar" aria-label="Main navigation">
      {items.map(({ id, href, label, icon: Icon }) => <Link key={id} href={href} aria-current={active === id ? "page" : undefined}
        className={`module-link ${active === id ? "module-active" : ""}`}
        onNavigate={beforeNavigate ? async event => {
          event.preventDefault();
          if (await beforeNavigate()) router.push(href);
        } : undefined}><Icon size={17}/>{label}</Link>)}
      <span className="module-status"><i/>Demo workspace</span>
    </nav>
  </div>;
}
