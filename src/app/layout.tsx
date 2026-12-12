import type { Metadata } from "next";
import "./globals.css";
import "./floor-workspace.css";
import "./workspace-theme.css";
import "./report-dashboard.css";
import "./tenant-directory.css";
import "./admin-master.css";
export const metadata: Metadata = { title: "DMK Commercial Space Management", description: "Demo airport floor plans and commercial leasing" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
