"use client";
import { type ReactElement } from "react";
import { useApp, type DateRange } from "@/lib/store";
import { toggleFs } from "@/lib/fullscreen";
import { Button } from "@/components/ui/button";
import {
  CalendarDays,
  ChevronDown,
  Clock3,
  Database,
  LayoutDashboard,
  LogOut,
  Package,
  Receipt,
  Search,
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
  useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import Dashboard from "./views/Dashboard";
import PosView from "./views/PosView";
import ShiftView from "./views/ShiftView";
import SalesView from "./views/SalesView";
import InventoryView from "./views/InventoryView";
import UsersView from "./views/UsersView";
import SettingsView from "./views/SettingsView";
import BackupView from "./views/BackupView";
import AttendanceView from "./views/AttendanceView";
import SuppliersView from "./views/SuppliersView";

const VIEWS: Record<string, () => ReactElement> = {
  dash: Dashboard, pos: PosView, shift: ShiftView, sales: SalesView,
  inv: InventoryView, usr: UsersView, set: SettingsView, bak: BackupView,
  att: AttendanceView, sup: SuppliersView,
};

const NAV_ICONS = {
  dash: LayoutDashboard,
  pos: ShoppingCart,
  shift: Clock3,
  att: CalendarDays,
  sales: Receipt,
  inv: Package,
  sup: Truck,
  usr: Users,
  set: Settings,
  bak: Database,
};

function NavigationItems({ tabs, activeView, setView }: {
  tabs: [keyof typeof NAV_ICONS, string][];
  activeView: string;
  setView: (view: string) => void;
}) {
  const { setOpenMobile } = useSidebar();

  return tabs.map((tab) => {
    const Icon = NAV_ICONS[tab[0]];
    return (
      <SidebarMenuItem key={tab[0]}>
        <SidebarMenuButton
          isActive={activeView === tab[0]}
          tooltip={tab[1]}
          onClick={() => {
            setView(tab[0]);
            setOpenMobile(false);
          }}
        >
          <Icon aria-hidden="true" />
          <span>{tab[1]}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  });
}

function GlobalSearchModal() {
  const { S, U, admin, setV, closeM, globalSearch, setGlobalSearch } = useApp();
  const search = globalSearch.trim().toLowerCase();
  const searchableSales = admin() ? S.sales : S.sales.filter((sale) => sale.cashier === U!.u);
  const itemMatches = admin() && search
    ? S.items.filter((item) => [item.name, item.code, item.cat, item.sn].join(" ").toLowerCase().includes(search)).slice(0, 5)
    : [];
  const saleMatches = search
    ? searchableSales.filter((sale) => [
      sale.id, sale.cn, sale.cust?.n || "", sale.cust?.a || "", sale.cust?.c || "",
      sale.ref, sale.pay, ...sale.lines.flatMap((line) => [line.name, line.sn]),
    ].join(" ").toLowerCase().includes(search)).slice(0, 5)
    : [];
  const openResult = (view: "inv" | "sales") => {
    setV(view);
    closeM();
  };

  return (
    <div className="global-search-modal flex min-w-0 flex-col gap-4 text-foreground">
      <div className="pr-8">
        <h2 className="m-0 text-lg font-semibold">Search</h2>
        <p className="mt-1 text-sm text-muted-foreground">Search transactions and products.</p>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          autoFocus
          aria-label="Search transactions and products"
          className="h-11 !pl-10"
          placeholder="Search transactions, products..."
          value={globalSearch}
          onChange={(e) => setGlobalSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (itemMatches[0]) openResult("inv");
              else if (saleMatches[0]) openResult("sales");
            }
          }}
        />
      </div>
      {!search && (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Type to search products and transactions.
        </p>
      )}
      {search && itemMatches.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Products</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {itemMatches.map((item) => (
              <button key={item.id} type="button" className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border p-3 text-left hover:bg-accent" onClick={() => openResult("inv")}>
                <span className="truncate text-sm font-medium">{item.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{item.code}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {search && saleMatches.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transactions</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {saleMatches.map((sale) => (
              <button key={sale.id} type="button" className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border p-3 text-left hover:bg-accent" onClick={() => openResult("sales")}>
                <span className="truncate text-sm font-medium">{sale.id}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{sale.cust?.n || sale.cn || "Walk-in"}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {search && !itemMatches.length && !saleMatches.length && (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          No transactions or products found.
        </p>
      )}
    </div>
  );
}

export default function Shell() {
  const { S, U, V, setV, admin, login, dateRange, setDateRange, globalSearch, modal } = useApp();
  const tabs: [keyof typeof NAV_ICONS, string][] = [["pos", "POS"], ["shift", "Shift"], ["att", "Time & Payroll"], ["sales", "Sales"]];
  if (admin()) tabs.push(["inv", "Inventory"], ["sup", "Suppliers"], ["usr", "Users"], ["set", "Settings"], ["bak", "Backup"]);
  if (admin()) tabs.unshift(["dash", "Dashboard"]);
  const View = VIEWS[tabs.some((t) => t[0] === V) ? V : "pos"];
  const initials = U!.n.split(/\s+/).filter(Boolean).slice(0, 2).map((name) => name[0]).join("").toUpperCase();
  const role = U!.r === "admin" ? "Administrator" : "Cashier";
  const currentDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Manila",
  });
  return (
    <TooltipProvider>
      <SidebarProvider className={`w-full bg-background text-foreground ${V === "pos" ? "h-dvh overflow-hidden" : "min-h-dvh"}`}>
        <Sidebar collapsible="icon" className="print:hidden">
          <SidebarHeader className="min-h-16 flex-row items-center justify-between border-b border-sidebar-border group-data-[collapsible=icon]:justify-center">
            <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
              {S.co.logo ? <LogoImg h={38} className="max-w-full object-contain" /> : null}
            </div>
            <SidebarTrigger
              title="Toggle navigation"
              aria-label="Toggle navigation"
              className="shrink-0"
            />
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  <NavigationItems tabs={tabs} activeView={V} setView={setV} />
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
        <SidebarInset className="min-w-0 max-[767px]:ml-14">
          <header className="sticky top-0 z-40 flex min-h-[64px] items-center gap-3 border-b border-border bg-card px-5 py-2.5 text-foreground print:hidden max-[720px]:min-h-12 max-[720px]:px-3">
          <div className="flex min-w-0 flex-col leading-tight">
            <b className="text-sm">{(tabs.find((t) => t[0] === V) || [])[1]}</b>
            <small className="mt-0.5 truncate text-[11px] text-muted-foreground">{currentDate}</small>
          </div>
          <span className="flex-1" />
          <div className="relative w-full max-w-[280px] max-[1100px]:hidden">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              aria-label="Search transactions and products"
              className="h-9 !pl-9"
              placeholder="Search transactions, products..."
              value={globalSearch}
              readOnly
              onFocus={() => modal(<GlobalSearchModal />)}
            />
          </div>
          <div className="relative">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Select aria-label="Date filter" title="Date filter" value={dateRange} onChange={(e) => setDateRange(e.target.value as DateRange)} className="!h-8 w-auto appearance-none !pl-9 !pr-8">
              <option value="all">All</option>
              <option value="today">Today</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="year">This year</option>
              <option value="lastYear">Last year</option>
            </Select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          </div>
          <Button variant="ghost" size="sm" className="h-11 gap-2 px-2" title="Account">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{initials || "U"}</span>
            <span className="flex min-w-0 flex-col items-start leading-tight max-[600px]:hidden">
              <span className="max-w-32 truncate text-sm font-medium">{U!.n}</span>
              <small className="mt-0.5 text-[11px] text-muted-foreground">{role}</small>
            </span>
          </Button>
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
