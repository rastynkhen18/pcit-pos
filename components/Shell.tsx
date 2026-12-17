"use client";
import type { ReactElement } from "react";
import { useApp } from "@/lib/store";
import { toggleFs } from "@/lib/fullscreen";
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

export default function Shell() {
  const { S, U, V, setV, admin, shift, login } = useApp();
  const tabs: [string, string][] = [["pos", "🛒 POS"], ["shift", "⏱ Shift"], ["att", "🕒 Time & Payroll"], ["sales", "🧾 Sales"], ["cli", "👤 Clients"]];
  if (admin()) tabs.push(["inv", "📦 Inventory"], ["sup", "🚚 Suppliers"], ["rep", "📊 Reports"], ["usr", "👥 Users"], ["set", "⚙️ Settings"], ["bak", "💾 Backup"]);
  if (admin()) tabs.unshift(["dash", "🏠 Dashboard"]);
  const View = VIEWS[tabs.some((t) => t[0] === V) ? V : "pos"];
  const sh = shift();
  return (
    <div className={`shell ${admin() ? "nb" : ""}${V === "pos" ? " fit" : ""}`}>
      <aside className="side np">
        <div className="br">{S.co.logo ? <LogoImg h={54} /> : null}{S.co.name}</div>
        {tabs.map((t) => <button key={t[0]} className={V === t[0] ? "on" : ""} onClick={() => setV(t[0])}>{t[1]}</button>)}
      </aside>
      <div className="cont">
        <header className="np">
          <b>{(tabs.find((t) => t[0] === V) || [])[1]}</b><span className="sp" />
          <span>{U!.n} ({U!.r}) · {sh ? "Shift open" : "No shift"}</span>
          <button className="btn g sm" onClick={toggleFs} title="Full screen">⛶ Full screen</button>{" "}
          <button className="btn g sm" onClick={() => login(null)}>Log out</button>
        </header>
        <main><View /></main>
      </div>
    </div>
  );
}
