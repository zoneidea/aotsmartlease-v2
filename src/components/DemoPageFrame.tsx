import type { ReactNode } from "react";
import AppChrome from "@/components/AppChrome";

export default function DemoPageFrame({ page, title, subtitle, icon, filters, action, children, building = "Terminal 2" }: {
  page: "tenants" | "reports" | "admin"; title: string; subtitle: string; icon: ReactNode;
  filters?: ReactNode; action?: ReactNode; children: ReactNode; building?: string;
}) {
  return <main className={`app demo-page ${page}-page`}>
    <AppChrome active={page} building={building}/>
    <div className="page-bar demo-page-bar">
      <div className="page-title"><span className="workspace-toolbar-icon">{icon}</span><strong>{title}</strong>
        <span className="breadcrumb">›</span>{filters ?? <span className="muted">{subtitle}</span>}
      </div>{action}
    </div>
    <div className="demo-content">{children}</div>
    <footer className="status-bar demo-footer"><span>DEMO DATA · Browser local workspace</span><span>Changes stay on this device</span></footer>
  </main>;
}
