"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { day, m2, pgStyle, rtAmt, today } from "@/lib/utils";
import { useReceipt } from "../Receipt";
import { ReturnModal, VoidModal } from "../VoidReturn";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 10;

export default function SalesView() {
  const { S, U, admin, modal, toast } = useApp();
  const { receipt, letter } = useReceipt();
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [payment, setPayment] = useState("");
  const [cashier, setCashier] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const mine = S.sales.filter((x) => admin() || x.cashier === U!.u);
  const q = query.trim().toLowerCase();
  const L = mine.filter((x) => {
    const saleDay = day(x.t);
    if (from && saleDay < from) return false;
    if (to && saleDay > to) return false;
    if (payment && x.pay !== payment) return false;
    if (cashier && x.cashier !== cashier) return false;
    if (type === "void" && !x.void) return false;
    if (type === "ret" && (!rtAmt(x) || x.void)) return false;
    if (type === "ok" && x.void) return false;
    if (q && ![x.id, (x.cust || {}).n || "", x.ref || "", ...x.lines.map((line) => line.name + " " + (line.sn || ""))].join(" ").toLowerCase().includes(q)) return false;
    return true;
  }).slice().reverse();
  const ok = L.filter((x) => !x.void);
  const voided = L.filter((x) => x.void);
  const pageCount = Math.max(1, Math.ceil(L.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleSales = L.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const gross = ok.reduce((sum, x) => sum + x.total, 0);
  const returns = ok.reduce((sum, x) => sum + rtAmt(x), 0);
  const payments = [...new Set(mine.map((x) => x.pay))];
  const cashiers = [...new Map(mine.map((x) => [x.cashier, x.cn])).entries()];

  const setPeriod = (period: "d" | "w" | "m" | "a") => {
    setPage(1);
    const now = new Date();
    if (period === "a") { setFrom(""); setTo(""); return; }
    setTo(today());
    if (period === "d") setFrom(today());
    if (period === "w") {
      const start = new Date(now);
      start.setDate(start.getDate() - (start.getDay() + 6) % 7);
      setFrom(day(start));
    }
    if (period === "m") setFrom(day(new Date(now.getFullYear(), now.getMonth(), 1)));
  };
  const clearFilters = () => { setPage(1); setType(""); setFrom(""); setTo(""); setPayment(""); setCashier(""); setQuery(""); };
  const exportCsv = () => {
    const quote = (value: unknown) => {
      let text = String(value ?? "");
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const rows = [["No.", "Date", "Cashier", "Method", "Status", "Total", "Returned", "Void reason"]].concat(
      L.map((x) => [x.id, new Date(x.t).toLocaleString(), x.cn, x.pay, x.void ? "VOID" : rtAmt(x) ? "Returned" : "Completed",
        x.total.toFixed(2), (x.void ? 0 : rtAmt(x)).toFixed(2), x.void?.reason || ""]),
    );
    const csv = rows.map((row) => row.map(quote).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    link.download = "sales-" + today() + ".csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <div className="space-y-4">
      <Card className="print:hidden">
        <CardHeader><CardTitle>Filter sales</CardTitle><CardDescription>Search and narrow records by date, cashier, payment, or status.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[["", "All records"], ["ok", "Sales only"], ["void", "Voided"], ["ret", "Returned"]].map(([value, label]) =>
              <Button key={value} variant={type === value ? "default" : "outline"} onClick={() => { setPage(1); setType(value); }}>{label}</Button>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setPeriod("d")}>Today</Button>
            <Button variant="outline" size="sm" onClick={() => setPeriod("w")}>This week</Button>
            <Button variant="outline" size="sm" onClick={() => setPeriod("m")}>This month</Button>
            <Button variant="outline" size="sm" onClick={() => setPeriod("a")}>All dates</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1.5"><label htmlFor="sales-from" className="text-sm font-medium">From</label><Input id="sales-from" type="date" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} /></div>
            <div className="space-y-1.5"><label htmlFor="sales-to" className="text-sm font-medium">To</label><Input id="sales-to" type="date" value={to} onChange={(e) => { setPage(1); setTo(e.target.value); }} /></div>
            <div className="space-y-1.5"><label htmlFor="sales-payment" className="text-sm font-medium">Payment method</label><Select id="sales-payment" value={payment} onChange={(e) => { setPage(1); setPayment(e.target.value); }}><option value="">All methods</option>{payments.map((value) => <option key={value}>{value}</option>)}</Select></div>
            {admin() && <div className="space-y-1.5"><label htmlFor="sales-cashier" className="text-sm font-medium">Cashier</label><Select id="sales-cashier" value={cashier} onChange={(e) => { setPage(1); setCashier(e.target.value); }}><option value="">All cashiers</option>{cashiers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></div>}
            <div className="space-y-1.5 sm:col-span-2"><label htmlFor="sales-search" className="text-sm font-medium">Search invoice, client or item</label><Input id="sales-search" value={query} onChange={(e) => { setPage(1); setQuery(e.target.value); }} placeholder="Search..." /></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>⬇ Export CSV</Button>
            <Button variant="outline" size="sm" onClick={() => { pgStyle("L"); window.print(); }}>🖨️ Print list</Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Sales history <span className="text-muted-foreground">({L.length})</span></CardTitle>
          <CardDescription>Sales: {m2(gross)} ({ok.length}) · Returns: {m2(returns)} · Net: {m2(gross - returns)} · Voided: {m2(voided.reduce((sum, x) => sum + x.total, 0))} ({voided.length})</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="print:hidden">
            <Table>
              <TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Date</TableHead><TableHead>Cashier</TableHead><TableHead>Method</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="w-56" /></TableRow></TableHeader>
              <TableBody>
                {visibleSales.map((x) => { const ra = rtAmt(x); return (
                <TableRow key={x.id} className={x.void ? "opacity-60" : ""}>
                  <TableCell className="font-mono text-xs">{x.id}</TableCell><TableCell className="whitespace-nowrap">{new Date(x.t).toLocaleString()}</TableCell><TableCell>{x.cn}</TableCell><TableCell>{x.pay}</TableCell>
                  <TableCell>{x.void ? <span className="font-medium text-destructive">VOID · {x.void.reason}</span> : ra ? <span className="font-medium text-destructive">Returned {m2(ra)}</span> : <span className="text-[var(--ok)]">Completed</span>}</TableCell>
                  <TableCell className={`text-right tabular-nums ${x.void ? "line-through" : ""}`}>{m2(x.total)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex flex-wrap gap-1">
                      <Button variant="outline" size="sm" onClick={() => receipt(x.id)}>Receipt</Button><Button variant="outline" size="sm" onClick={() => letter(x.id)}>Letter</Button>
                      {!x.void && <><Button variant="outline" size="sm" onClick={() => modal(<ReturnModal id={x.id} />)}>Return</Button><Button variant="destructive" size="sm" onClick={() => { if ((x.rets || []).length) return toast("This sale already has returns - it cannot be voided"); modal(<VoidModal id={x.id} />); }}>Void</Button></>}
                    </div>
                  </TableCell>
                </TableRow>); })}
                {!L.length && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">No records match these filters.</TableCell></TableRow>}
              </TableBody>
            </Table>
            <Pagination page={currentPage} pageSize={PAGE_SIZE} total={L.length} onPageChange={setPage} />
          </div>
          <div className="hidden print:block">
            <Table>
              <TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Date</TableHead><TableHead>Cashier</TableHead><TableHead>Method</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
              <TableBody>{L.map((x) => { const ra = rtAmt(x); return <TableRow key={x.id} className={x.void ? "opacity-60" : ""}><TableCell className="font-mono text-xs">{x.id}</TableCell><TableCell>{new Date(x.t).toLocaleString()}</TableCell><TableCell>{x.cn}</TableCell><TableCell>{x.pay}</TableCell><TableCell>{x.void ? `VOID · ${x.void.reason}` : ra ? `Returned ${m2(ra)}` : "Completed"}</TableCell><TableCell className="text-right">{m2(x.total)}</TableCell></TableRow>; })}</TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
