"use client";
import { useState } from "react";
import { Ban, BarChart3, Download, FileText, Printer, ReceiptText, RotateCcw, UserRoundCheck } from "lucide-react";
import { useApp } from "@/lib/store";
import type { Sale } from "@/lib/types";
import { day, m2, pgStyle, rtAmt, today } from "@/lib/utils";
import { useReceipt } from "../Receipt";
import { ReturnModal, VoidModal } from "../VoidReturn";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ReportsView from "./ReportsView";

const PAGE_SIZE = 10;
type Status = "" | "ok" | "void" | "ret";
interface Filters {
  status: Status;
  from: string;
  to: string;
  payment: string;
  cashier: string;
  named: boolean;
}
type SalesPanel = "history" | "reports";
type Period = "d" | "w" | "m" | "a";

export default function SalesView() {
  const { S, U, admin, modal, toast, globalSearch, setGlobalSearch } = useApp();
  const { receipt, letter } = useReceipt();
  const [filters, setFilters] = useState<Filters>({
    status: "", from: "", to: "", payment: "", cashier: "", named: false,
  });
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState<SalesPanel>("history");
  const [selectedPeriod, setSelectedPeriod] = useState<Period | "">("a");
  const panels = [
    { id: "history" as const, label: "Sales history", icon: ReceiptText, description: "Transactions, client details, voids, and CSV exports" },
    { id: "reports" as const, label: "Reports", icon: BarChart3, description: "Sales summaries, print, and CSV reports" },
  ];

  const mine = S.sales.filter((x) => admin() || x.cashier === U!.u);
  const payments = [...new Set(mine.map((x) => x.pay))];
  const cashiers = [...new Map(mine.map((x) => [x.cashier, x.cn])).entries()];

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setPage(1);
    if (key === "from" || key === "to") setSelectedPeriod("");
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const setPeriod = (period: Period) => {
    setPage(1);
    setSelectedPeriod(period);
    const now = new Date();
    if (period === "a") {
      setFilters((current) => ({ ...current, from: "", to: "" }));
      return;
    }
    const to = today();
    let from = to;
    if (period === "w") {
      const start = new Date(now);
      start.setDate(start.getDate() - (start.getDay() + 6) % 7);
      from = day(start);
    }
    if (period === "m") from = day(new Date(now.getFullYear(), now.getMonth(), 1));
    setFilters((current) => ({ ...current, from, to }));
  };
  const clearFilters = () => {
    setPage(1);
    setSelectedPeriod("a");
    setFilters({ status: "", from: "", to: "", payment: "", cashier: "", named: false });
    setGlobalSearch("");
  };

  const list = () => {
    const query = globalSearch.trim().toLowerCase();
    return mine.filter((sale) => {
      const saleDay = day(sale.t);
      if (filters.from && saleDay < filters.from) return false;
      if (filters.to && saleDay > filters.to) return false;
      if (filters.payment && sale.pay !== filters.payment) return false;
      if (filters.cashier && sale.cashier !== filters.cashier) return false;
      if (filters.status === "void" && !sale.void) return false;
      if (filters.status === "ret" && (!rtAmt(sale) || sale.void)) return false;
      if (filters.status === "ok" && sale.void) return false;
      if (filters.named && !sale.cust?.n) return false;
      if (query && ![
        sale.id, sale.cust?.n || "", sale.cust?.a || "", sale.cust?.c || "",
        sale.ref || "", sale.pay, ...sale.lines.map((line) => line.name + " " + (line.sn || "")),
      ].join(" ").toLowerCase().includes(query)) return false;
      return true;
    }).map((sale) => {
      const customer = sale.cust || {};
      const returned = rtAmt(sale);
      return {
        id: sale.id, d: day(sale.t), tm: new Date(sale.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        n: customer.n || "", a: customer.a || "", c: customer.c || "",
        it: sale.lines.map((line) => line.name + " ×" + line.qty).join("; "),
        vd: !!sale.void, ra: returned, orig: sale.total, pay: sale.pay,
        ref: sale.ref && sale.pay !== "Cash" && sale.pay !== "Credit" ? sale.ref : "",
        tot: sale.void ? 0 : sale.total - returned, sale,
      };
    }).sort((a, b) => b.sale.t - a.sale.t || b.id.localeCompare(a.id));
  };
  const L = list();
  const pageCount = Math.max(1, Math.ceil(L.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleSales = L.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const gross = L.reduce((sum, row) => sum + (row.vd ? 0 : row.tot), 0);

  const csv = () => {
    const quote = (value: unknown) => {
      let text = String(value ?? "");
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const rows = [["Date Purchased", "Invoice No.", "Client Name", "Address", "Contact No.", "Item Purchased", "Mode of Payment", "Total", "Status"]]
      .concat(L.map((row) => [
        row.d, row.id, row.n, row.a, row.c, row.it, row.pay, String(row.tot),
        row.vd ? "VOID" : row.ra ? "Returned " + row.ra : "Completed",
      ]));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((row) => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    link.download = "sales-history-" + today() + ".csv";
    link.click();
    URL.revokeObjectURL(link.href);
    toast("CSV exported");
  };
  const voidSale = (sale: Sale) => {
    if ((sale.rets || []).length) return toast("This sale already has returns - it cannot be voided");
    modal(<VoidModal id={sale.id} />);
  };
  const refundSale = (sale: Sale) => {
    if (sale.void) return toast("Voided sales cannot be refunded");
    modal(<ReturnModal id={sale.id} />);
  };

  const dash = <small>—</small>;
  const renderRows = (rows: typeof L, actions: boolean) => rows.map((row) => (
    <TableRow key={row.id}>
      <TableCell className="whitespace-nowrap">{row.d}<br /><small className="text-muted-foreground">{row.tm}</small></TableCell>
      <TableCell className="font-mono text-xs">{row.id}</TableCell>
      <TableCell>{row.n ? <b>{row.n}</b> : dash}</TableCell>
      <TableCell className="min-w-40">{row.a || dash}</TableCell>
      <TableCell>{row.c || dash}</TableCell>
      <TableCell className="min-w-48">{row.it.split("; ").map((item, i) => <span key={i}>{i > 0 && <br />}{item}</span>)}</TableCell>
      <TableCell>{row.pay}{row.ref && <><br /><small className="text-muted-foreground">Ref: {row.ref}</small></>}</TableCell>
      <TableCell className="text-right tabular-nums">{row.vd ? <span className="text-muted-foreground">{m2(row.orig)}</span> : <>{m2(row.tot)}{row.ra ? <><br /><small>after return {m2(row.ra)}</small></> : null}</>}</TableCell>
      <TableCell>
        {row.vd ? <span className="font-medium text-destructive">Voided</span> : row.ra ? <span className="font-medium text-destructive">Returned</span> : <span className="font-medium text-[var(--ok)]">Completed</span>}
      </TableCell>
      {actions && (
        <TableCell className="whitespace-nowrap print:hidden">
          <div className="flex flex-wrap gap-1">
            <Button variant="outline" size="icon-sm" aria-label={`Print receipt ${row.id}`} title="Print receipt" onClick={() => receipt(row.id)}><Printer aria-hidden="true" /></Button>
            <Button variant="outline" size="icon-sm" aria-label={`Print letter receipt ${row.id}`} title="Print letter receipt" onClick={() => letter(row.id)}><FileText aria-hidden="true" /></Button>
            {!row.sale.void && (
              <span className="inline-flex flex-nowrap gap-1">
                <Button variant="outline" size="icon-sm" aria-label={`Refund sale ${row.id}`} title="Refund sale" onClick={() => refundSale(row.sale)}><RotateCcw aria-hidden="true" /></Button>
                <Button variant="destructive" size="icon-sm" aria-label={`Void sale ${row.id}`} title="Void sale" onClick={() => voidSale(row.sale)}><Ban aria-hidden="true" /></Button>
              </span>
            )}
          </div>
        </TableCell>
      )}
    </TableRow>
  ));

  return (
    <div className="space-y-4">
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Sales workspace</CardTitle>
          <CardDescription>Sales history and reports are available in one place.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2">
            {panels.map(({ id, label, icon: Icon, description }) => (
              <Button
                key={id}
                variant={panel === id ? "default" : "outline"}
                className="h-auto min-h-16 justify-start whitespace-normal px-3 py-2 text-left"
                onClick={() => setPanel(id)}
              >
                <Icon aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block font-medium">{label}</span>
                  <span className={`block text-xs font-normal ${panel === id ? "text-primary-foreground/75" : "text-muted-foreground"}`}>{description}</span>
                </span>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
      {panel === "history" && (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><CardTitle>Sales history</CardTitle><CardDescription>Transactions, client details, addresses, contacts, returns, and voids.</CardDescription></div>
          <div className="text-right text-sm"><b>{L.length}</b> records · <b>{m2(gross)}</b></div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border bg-muted/30 p-4 print:hidden">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-medium">Filter sales</p><p className="text-sm text-muted-foreground">Narrow transaction history by status, date, cashier, payment, or search.</p></div>
            <Button variant="ghost" size="sm" onClick={clearFilters}><RotateCcw aria-hidden="true" />Clear filters</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {[["", "All records"], ["ok", "Sales only"], ["void", "Voided"], ["ret", "Returned"]].map(([value, label]) =>
              <Button key={value} variant={filters.status === value ? "default" : "outline"} size="sm" onClick={() => updateFilter("status", value as Status)}>{label}</Button>)}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant={selectedPeriod === "a" ? "default" : "outline"} size="sm" onClick={() => setPeriod("a")}>All dates</Button>
            <Button variant={selectedPeriod === "d" ? "default" : "outline"} size="sm" onClick={() => setPeriod("d")}>Today</Button>
            <Button variant={selectedPeriod === "w" ? "default" : "outline"} size="sm" onClick={() => setPeriod("w")}>This week</Button>
            <Button variant={selectedPeriod === "m" ? "default" : "outline"} size="sm" onClick={() => setPeriod("m")}>This month</Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1.5"><label htmlFor="history-from" className="text-sm font-medium">From</label><Input id="history-from" type="date" value={filters.from} onChange={(e) => updateFilter("from", e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="history-to" className="text-sm font-medium">To</label><Input id="history-to" type="date" value={filters.to} onChange={(e) => updateFilter("to", e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="history-payment" className="text-sm font-medium">Payment method</label><Select id="history-payment" value={filters.payment} onChange={(e) => updateFilter("payment", e.target.value)}><option value="">All methods</option>{payments.map((value) => <option key={value}>{value}</option>)}</Select></div>
            {admin() && <div className="space-y-1.5"><label htmlFor="history-cashier" className="text-sm font-medium">Cashier</label><Select id="history-cashier" value={filters.cashier} onChange={(e) => updateFilter("cashier", e.target.value)}><option value="">All cashiers</option>{cashiers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></div>}
            <div className="space-y-1.5 sm:col-span-2"><label htmlFor="history-search" className="text-sm font-medium">Search invoice, client, address, contact, or item</label><Input id="history-search" value={globalSearch} onChange={(e) => { setPage(1); setGlobalSearch(e.target.value); }} placeholder="Search sales history…" /></div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant={filters.named ? "default" : "outline"} size="sm" onClick={() => updateFilter("named", !filters.named)}><UserRoundCheck aria-hidden="true" />Named clients only</Button>
            <span className="flex-1" />
            <Button variant="outline" size="sm" onClick={csv}><Download aria-hidden="true" />Export CSV</Button>
            <Button size="sm" onClick={() => { pgStyle("L"); window.print(); }}><Printer aria-hidden="true" />Print</Button>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg bg-muted/50 p-3 print:justify-center print:bg-transparent">
          <div className="min-w-0"><p className="font-semibold">{S.co.name} – Sales History</p><p className="text-sm text-muted-foreground">{L.length} record(s) · {m2(gross)}</p></div>
        </div>
        <div className="print:hidden">
          <Table>
            <TableHeader><TableRow><TableHead>Date purchased</TableHead><TableHead>Invoice no.</TableHead><TableHead>Client</TableHead><TableHead>Address</TableHead><TableHead>Contact</TableHead><TableHead>Items purchased</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Status</TableHead><TableHead className="w-44" /></TableRow></TableHeader>
            <TableBody>{renderRows(visibleSales, true)}{!L.length && <TableRow><TableCell colSpan={10} className="h-24 text-center text-muted-foreground">No records found.</TableCell></TableRow>}</TableBody>
          </Table>
          <Pagination page={currentPage} pageSize={PAGE_SIZE} total={L.length} onPageChange={setPage} />
        </div>
        <div className="hidden print:block">
          <Table>
            <TableHeader><TableRow><TableHead>Date purchased</TableHead><TableHead>Invoice no.</TableHead><TableHead>Client</TableHead><TableHead>Address</TableHead><TableHead>Contact</TableHead><TableHead>Items purchased</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>{renderRows(L, false)}{!L.length && <TableRow><TableCell colSpan={9}>No records found</TableCell></TableRow>}</TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
      )}
      {panel === "reports" && <ReportsView />}
    </div>
  );
}
