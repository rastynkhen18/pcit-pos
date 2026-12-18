"use client";
import type { ReactElement } from "react";
import { useApp } from "@/lib/store";
import { toggleFs } from "@/lib/fullscreen";
import { Button } from "@/components/ui/button";
import {
  BarChart3,
  CalendarDays,
  Clock3,
  Database,
  LayoutDashboard,
  LogOut,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react";
import { LogoImg } from "./Bits";
import Dashboard from "./views/Dashboard";
import PosView from "./views/PosView";
import ShiftView from "./views/ShiftView";
import SalesView from "./views/SalesView";
import ClientsView from "./views/ClientsView";
import InventoryView from "./views/InventoryView";
import ReportsView from "./views/ReportsView";
import UsersView from "./views/UsersView";
import SettingsView from "./views/SettingsView";
import BackupView from "./views/BackupView";
import AttendanceView from "./views/AttendanceView";
import SuppliersView from "./views/SuppliersView";

const VIEWS: Record<string, () => ReactElement> = {
  dash: Dashboard, pos: PosView, shift: ShiftView, sales: SalesView, cli: ClientsView,
  inv: InventoryView, rep: ReportsView, usr: UsersView, set: SettingsView, bak: BackupView,
  att: AttendanceView, sup: SuppliersView,
};

const NAV_ICONS = {
  dash: LayoutDashboard,
  pos: ShoppingCart,
  shift: Clock3,
  att: CalendarDays,
  sales: Receipt,
  cli: Users,
  inv: Package,
  sup: Truck,
  rep: BarChart3,
  usr: Users,
  set: Settings,
  bak: Database,
};

export default function Shell() {
  const { S, U, V, setV, admin, shift, login } = useApp();
  const tabs: [keyof typeof NAV_ICONS, string][] = [["pos", "POS"], ["shift", "Shift"], ["att", "Time & Payroll"], ["sales", "Sales"], ["cli", "Clients"]];
  if (admin()) tabs.push(["inv", "Inventory"], ["sup", "Suppliers"], ["rep", "Reports"], ["usr", "Users"], ["set", "Settings"], ["bak", "Backup"]);
  if (admin()) tabs.unshift(["dash", "Dashboard"]);
  const View = VIEWS[tabs.some((t) => t[0] === V) ? V : "pos"];
  const sh = shift();
  return (
    <div className={`shell ${admin() ? "nb" : ""}${V === "pos" ? " fit" : ""}`}>
      <aside className="side np">
        <div className="br">{S.co.logo ? <LogoImg h={54} /> : null}{S.co.name}</div>
        {tabs.map((t) => {
          const Icon = NAV_ICONS[t[0]];
          return <Button key={t[0]} variant={V === t[0] ? "secondary" : "ghost"} className={`side-link ${V === t[0] ? "on" : ""}`} onClick={() => setV(t[0])}><Icon aria-hidden="true" /><span>{t[1]}</span></Button>;
        })}
      </aside>
      <div className="cont">
        <header className="np">
          <div className="shell-page-title"><b>{(tabs.find((t) => t[0] === V) || [])[1]}</b><span>{S.co.name}</span></div>
          <span className="sp" />
          <span className={`shell-shift ${sh ? "open" : ""}`}><i />{sh ? "Shift open" : "No shift"}</span>
          <span className="shell-user">{U!.n} <small>{U!.r}</small></span>
          <Button variant="outline" size="sm" onClick={toggleFs} title="Full screen">⛶ <span className="shell-action-label">Full screen</span></Button>
          <Button variant="ghost" size="sm" onClick={() => login(null)}><LogOut aria-hidden="true" /><span className="shell-action-label">Log out</span></Button>
        </header>
        <main><View /></main>
      </div>
    </div>
  );
}
