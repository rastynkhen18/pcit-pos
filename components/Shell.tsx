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
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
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
    <TooltipProvider>
      <SidebarProvider className={`w-full bg-background text-foreground ${V === "pos" ? "h-dvh overflow-hidden" : "min-h-dvh"}`}>
        <Sidebar collapsible="icon" className="print:hidden">
          <SidebarHeader className="min-h-16 justify-center border-b border-sidebar-border group-data-[collapsible=icon]:hidden">
            {S.co.logo ? <LogoImg h={38} className="max-w-full object-contain" /> : null}
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {tabs.map((t) => {
                    const Icon = NAV_ICONS[t[0]];
                    return (
                      <SidebarMenuItem key={t[0]}>
                        <SidebarMenuButton isActive={V === t[0]} tooltip={t[1]} onClick={() => setV(t[0])}>
                          <Icon aria-hidden="true" />
                          <span>{t[1]}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="Log out" onClick={() => login(null)}>
                  <LogOut aria-hidden="true" />
                  <span>Log out</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset className="min-w-0">
          <header className="relative z-40 flex min-h-[58px] items-center gap-3 border-b border-border bg-card px-5 py-2.5 text-foreground print:hidden max-[720px]:min-h-12 max-[720px]:px-3">
          <SidebarTrigger title="Toggle navigation" aria-label="Toggle navigation" />
          <div className="flex min-w-0 flex-col leading-tight"><b className="text-sm">{(tabs.find((t) => t[0] === V) || [])[1]}</b></div>
          <span className="flex-1" />
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><i className={`size-2 rounded-full ${sh ? "bg-[var(--ok)] ring-2 ring-[var(--ok)]/15" : "bg-muted-foreground"}`} />{sh ? "Shift open" : "No shift"}</span>
          <span className="inline-flex items-center gap-1.5 text-sm font-medium">{U!.n}<small className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{U!.r}</small></span>
          <Button variant="outline" size="sm" onClick={toggleFs} title="Full screen">⛶ <span className="max-[500px]:hidden">Full screen</span></Button>
          </header>
          <main className={`w-full max-w-none min-w-0 p-5 max-[720px]:p-2.5 ${V === "pos" ? "flex min-h-0 max-w-none flex-1 p-3 max-[720px]:p-2.5" : ""}
          [&_.card]:mb-4 [&_.card]:rounded-xl [&_.card]:border [&_.card]:border-border [&_.card]:bg-card [&_.card]:p-4 [&_.card]:text-card-foreground [&_.card]:shadow-sm
          [&_.wrap]:overflow-x-auto [&_.row]:flex [&_.row]:flex-wrap [&_.row]:items-end [&_.row]:gap-2.5
          [&_.btn]:inline-flex [&_.btn]:min-h-9 [&_.btn]:items-center [&_.btn]:justify-center [&_.btn]:gap-1.5 [&_.btn]:rounded-lg [&_.btn]:border [&_.btn]:border-transparent [&_.btn]:bg-primary [&_.btn]:px-3 [&_.btn]:py-1.5 [&_.btn]:text-sm [&_.btn]:font-medium [&_.btn]:text-primary-foreground [&_.btn]:transition-colors [&_.btn]:hover:bg-primary/90 [&_.btn]:focus-visible:outline-none [&_.btn]:focus-visible:ring-2 [&_.btn]:focus-visible:ring-ring [&_.btn]:disabled:pointer-events-none [&_.btn]:disabled:opacity-50
          [&_.btn.g]:border-input [&_.btn.g]:bg-background [&_.btn.g]:text-foreground [&_.btn.g]:hover:bg-accent [&_.btn.r]:bg-destructive [&_.btn.r]:text-white [&_.btn.ok]:bg-[var(--ok)] [&_.btn.ok]:text-white [&_.btn.sm]:min-h-7 [&_.btn.sm]:px-2 [&_.btn.sm]:py-1 [&_.btn.sm]:text-xs [&_.np]:print:hidden
          [&_h2]:mb-2.5 [&_h2]:text-base [&_h2]:font-semibold [&_label]:mb-1 [&_label]:mt-2 [&_label]:block [&_label]:text-xs [&_label]:font-medium [&_label]:text-muted-foreground
          [&_input:not([type=checkbox]):not([type=radio])]:min-h-9 [&_input:not([type=checkbox]):not([type=radio])]:rounded-lg [&_input:not([type=checkbox]):not([type=radio])]:border [&_input:not([type=checkbox]):not([type=radio])]:border-input [&_input:not([type=checkbox]):not([type=radio])]:bg-background [&_input:not([type=checkbox]):not([type=radio])]:px-2.5 [&_input:not([type=checkbox]):not([type=radio])]:py-1.5 [&_input:not([type=checkbox]):not([type=radio])]:text-sm [&_input:not([type=checkbox]):not([type=radio])]:text-foreground
          [&_select]:min-h-9 [&_select]:rounded-lg [&_select]:border [&_select]:border-input [&_select]:bg-background [&_select]:px-2.5 [&_select]:py-1.5 [&_select]:text-sm [&_textarea]:min-h-9 [&_textarea]:rounded-lg [&_textarea]:border [&_textarea]:border-input [&_textarea]:bg-background [&_textarea]:px-2.5 [&_textarea]:py-1.5 [&_textarea]:text-sm
          [&_table]:w-full [&_table]:border-collapse [&_th]:border-b [&_th]:border-border [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:text-muted-foreground [&_td]:border-b [&_td]:border-border [&_td]:px-2.5 [&_td]:py-2 [&_.r]:text-right`}><View /></main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
