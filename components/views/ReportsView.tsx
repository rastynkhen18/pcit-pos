"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { allRets, day, lineCost, m2, pgStyle, today } from "@/lib/utils";
import { LogoImg } from "../Bits";
import { ChevronLeft, ChevronRight, Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 10;

type P = "d" | "w" | "m" | "y" | "";
interface Rg { f: string; t: string; c: string; p: P; a: string }
function calcRange(p: P, a: string): { f: string; t: string } {
  const [y, m, d] = a.split("-").map(Number), D = new Date(y, m - 1, d);
  let f = D, t = D;
  if (p === "w") { const w = (D.getDay() + 6) % 7; f = new Date(y, m - 1, d - w); t = new Date(y, m - 1, d - w + 6); }
  else if (p === "m") { f = new Date(y, m - 1, 1); t = new Date(y, m, 0); }
  else if (p === "y") { f = new Date(y, 0, 1); t = new Date(y, 11, 31); }
  return { f: day(f), t: day(t) };
}

export default function ReportsView() {
  const { S } = useApp();
  const [R, setR] = useState<Rg>({ f: today(), t: today(), c: "", p: "d", a: today() });
  const [summaryPage, setSummaryPage] = useState(1);
  const [itemsPage, setItemsPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
  const updateReport = (next: Rg) => { setR(next); setSummaryPage(1); setItemsPage(1); setActivityPage(1); };
  const setP = (p: P) => { const a = today(); updateReport({ ...R, p, a, ...calcRange(p, a) }); };
  const shiftP = (n: number) => {
    const [y, m, d] = R.a.split("-").map(Number);
    const a = day(R.p === "y" ? new Date(y + n, m - 1, 1) : R.p === "m" ? new Date(y, m - 1 + n, 1) : new Date(y, m - 1, d + n * (R.p === "w" ? 7 : 1)));
    updateReport({ ...R, a, ...calcRange(R.p, a) });
  };

  const AL = S.sales.filter((x) => day(x.t) >= R.f && day(x.t) <= R.t && (!R.c || x.cashier === R.c));
  const L = AL.filter((x) => !x.void), VD = AL.filter((x) => x.void);
  const RT = allRets(S).filter((r) => day(r.t) >= R.f && day(r.t) <= R.t && (!R.c || r.s.cashier === R.c));
  const kf = (t: number) => (R.p === "d" ? String(new Date(t).getHours()).padStart(2, "0") + ":00" : R.p === "y" ? day(t).slice(0, 7) : day(t));

  const by: Record<string, number> = {}, bc: Record<string, number> = {}, ti: Record<string, { q: number; a: number }> = {};
  L.forEach((x) => {
    by[x.pay] = (by[x.pay] || 0) + x.total; bc[x.cn] = (bc[x.cn] || 0) + x.total;
    x.lines.forEach((l) => { const t = ti[l.name] || (ti[l.name] = { q: 0, a: 0 }); t.q += l.qty; t.a += l.qty * l.price; });
  });
  RT.forEach((r) => {
    by[r.pay] = (by[r.pay] || 0) - r.amt; bc[r.s.cn] = (bc[r.s.cn] || 0) - r.amt;
    r.lines.forEach((l) => { const t = ti[l.name] || (ti[l.name] = { q: 0, a: 0 }); t.q -= l.qty; t.a -= l.qty * l.price; });
  });
  const cst = (x: typeof L[number]) => x.lines.reduce((b, l) => b + l.qty * lineCost(S, l), 0);
  type G = { n: number; g: number; x: number; c: number; r: number; v: number; vn: number };
  const Gm: Record<string, G> = {};
  const gk = (k: string) => Gm[k] || (Gm[k] = { n: 0, g: 0, x: 0, c: 0, r: 0, v: 0, vn: 0 });
  L.forEach((x) => { const g = gk(kf(x.t)); g.n++; g.g += x.sub; g.x += x.disc; g.c += cst(x); });
  RT.forEach((r) => { const g = gk(kf(r.t)); g.r += r.amt; if (r.restock) g.c -= r.lines.reduce((a, l) => a + l.qty * lineCost(S, r.s.lines[l.i]), 0); });
  VD.forEach((x) => { const g = gk(kf(x.void!.t)); g.v += x.total; g.vn++; });

  const rcg = RT.reduce((a, r) => a + (r.restock ? r.lines.reduce((b, l) => b + l.qty * lineCost(S, r.s.lines[l.i]), 0) : 0), 0);
  const ret = RT.reduce((a, r) => a + r.amt, 0), vdt = VD.reduce((a, x) => a + x.total, 0);
  const cg = -rcg + L.reduce((a, x) => a + cst(x), 0);
  const gross = L.reduce((a, x) => a + x.sub, 0), d = L.reduce((a, x) => a + x.disc, 0);
  const net = gross - d - ret;
  const tr = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => <TableRow key={k}><TableCell>{k}</TableCell><TableCell className="text-right">{m2(v)}</TableCell></TableRow>);
  const VR = [
    ...VD.map((x) => ({ t: x.void!.t, k: "VOID", inv: x.id, it: x.lines.map((l) => l.name + " ×" + l.qty).join(", "), rs: x.void!.reason, by: x.void!.by, a: x.total })),
    ...RT.map((r) => ({ t: r.t, k: "RETURN", inv: r.s.id + " (" + r.id + ")", it: r.lines.map((l) => l.name + " ×" + l.qty).join(", "), rs: r.reason + (r.restock ? "" : " (not restocked)"), by: r.by, a: r.amt })),
  ].sort((a, b) => a.t - b.t);
  const summaryRows = Object.keys(Gm).sort().map((k) => ({ k, g: Gm[k] }));
  const itemRows = Object.entries(ti).sort((a, b) => b[1].a - a[1].a);
  const summaryPageCount = Math.max(1, Math.ceil(summaryRows.length / PAGE_SIZE));
  const itemsPageCount = Math.max(1, Math.ceil(itemRows.length / PAGE_SIZE));
  const activityPageCount = Math.max(1, Math.ceil(VR.length / PAGE_SIZE));
  const currentSummaryPage = Math.min(summaryPage, summaryPageCount);
  const currentItemsPage = Math.min(itemsPage, itemsPageCount);
  const currentActivityPage = Math.min(activityPage, activityPageCount);
  const visibleSummaryRows = summaryRows.slice((currentSummaryPage - 1) * PAGE_SIZE, currentSummaryPage * PAGE_SIZE);
  const visibleItemRows = itemRows.slice((currentItemsPage - 1) * PAGE_SIZE, currentItemsPage * PAGE_SIZE);
  const visibleActivityRows = VR.slice((currentActivityPage - 1) * PAGE_SIZE, currentActivityPage * PAGE_SIZE);
  const low = S.items.filter((i) => i.stock <= 3);
  const unit = R.p === "d" ? "Hour" : R.p === "y" ? "Month" : "Date";

  const exportCsv = () => {
    const quote = (value: unknown) => {
      let text = String(value ?? "");
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const rows: unknown[][] = [
      [S.co.name, "Sales summary report"],
      ["Period", R.f === R.t ? R.f : `${R.f} to ${R.t}`],
      ["Cashier", R.c ? S.users.find((u) => u.u === R.c)?.n || R.c : "All cashiers"],
      [],
      ["Summary", unit, "Transactions", "Gross", "Discounts", "Returns", "Net sales", "Cost", "Profit", "Voids"],
      ...summaryRows.map(({ k, g }) => [k, k, g.n, g.g, g.x, g.r, g.g - g.x - g.r, g.c, g.g - g.x - g.r - g.c, g.vn ? `${g.vn} - ${m2(g.v)}` : "-"]),
      [],
      ["Items sold", "Quantity", "Amount"],
      ...itemRows.map(([name, value]) => [name, value.q, value.a]),
      [],
      ["Voids & returns", "Date", "Type", "Invoice", "Items", "Reason", "By", "Amount"],
      ...VR.map((x) => [x.k, new Date(x.t).toLocaleString(), x.k, x.inv, x.it, x.rs, x.by, x.a]),
    ];
    const csv = rows.map((row) => row.map(quote).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    link.download = "sales-report-" + today() + ".csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const renderSummaryRows = (rows: typeof summaryRows) => rows.map(({ k, g }) => (
    <TableRow key={k}><TableCell>{k}</TableCell><TableCell className="text-right">{g.n}</TableCell><TableCell className="text-right">{m2(g.g)}</TableCell><TableCell className="text-right">{m2(g.x)}</TableCell><TableCell className="text-right">{m2(g.r)}</TableCell><TableCell className="text-right">{m2(g.g - g.x - g.r)}</TableCell><TableCell className="text-right">{m2(g.c)}</TableCell><TableCell className="text-right">{m2(g.g - g.x - g.r - g.c)}</TableCell><TableCell className="text-right">{g.vn ? g.vn + " · " + m2(g.v) : "-"}</TableCell></TableRow>
  ));
  const renderItemRows = (rows: typeof itemRows) => rows.map(([name, value]) => <TableRow key={name}><TableCell>{name}</TableCell><TableCell className="text-right">{value.q}</TableCell><TableCell className="text-right">{m2(value.a)}</TableCell></TableRow>);
  const renderActivityRows = (rows: typeof VR) => rows.map((x, i) => <TableRow key={`${x.k}-${x.inv}-${x.t}-${i}`}><TableCell>{new Date(x.t).toLocaleString()}</TableCell><TableCell>{x.k}</TableCell><TableCell>{x.inv}</TableCell><TableCell>{x.it}</TableCell><TableCell>{x.rs}</TableCell><TableCell>{x.by}</TableCell><TableCell className="text-right">{m2(x.a)}</TableCell></TableRow>);

  return (
    <Card>
      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3 print:hidden">
          <div className="space-y-1.5"><label htmlFor="report-from" className="text-sm font-medium">From</label><Input id="report-from" type="date" value={R.f} onChange={(e) => updateReport({ ...R, f: e.target.value, p: "" })} /></div>
          <div className="space-y-1.5"><label htmlFor="report-to" className="text-sm font-medium">To</label><Input id="report-to" type="date" value={R.t} onChange={(e) => updateReport({ ...R, t: e.target.value, p: "" })} /></div>
          <div className="space-y-1.5"><label htmlFor="report-cashier" className="text-sm font-medium">Cashier</label><Select id="report-cashier" value={R.c} onChange={(e) => updateReport({ ...R, c: e.target.value })}><option value="">All cashiers</option>{S.users.map((u) => <option key={u.u} value={u.u}>{u.n}</option>)}</Select></div>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {([["d", "Daily"], ["w", "Weekly"], ["m", "Monthly"], ["y", "Yearly"]] as [P, string][]).map(([period, label]) => <Button key={period} variant={R.p === period ? "default" : "outline"} onClick={() => setP(period)}>{label}</Button>)}
          {R.p && <><Button variant="outline" onClick={() => shiftP(-1)}><ChevronLeft aria-hidden="true" />Previous</Button><Button variant="outline" onClick={() => shiftP(1)}>Next<ChevronRight aria-hidden="true" /></Button></>}
          <Button variant="outline" className="sm:ml-auto" onClick={exportCsv}><Download aria-hidden="true" />Export CSV</Button>
          <Button onClick={() => { pgStyle("L"); window.print(); }}><Printer aria-hidden="true" />Print report</Button>
        </div>
        <div className="text-center">
          <LogoImg h={50} />
          <h2 className="mt-2 text-xl font-semibold">{S.co.name} – {({ d: "Daily", w: "Weekly", m: "Monthly", y: "Yearly" } as Record<string, string>)[R.p] || "Custom"} Sales Summary Report</h2>
          <p>{R.f === R.t ? R.f : R.f + " to " + R.t}{S.co.showTin && S.co.tin && <><br />TIN/BIR Reg. No.: {S.co.tin}</>}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[["Transactions", L.length], ["Gross sales", m2(gross)], ["Discounts", m2(d)], [`Returns (${RT.length})`, m2(ret)], ["Net sales", m2(net)], ["Cost of goods", m2(cg)], ["Gross profit", m2(net - cg)], [`Voided (${VD.length})`, m2(vdt)]].map(([label, value]) => <div key={label} className="rounded-lg border bg-muted/30 p-3"><span className="text-sm text-muted-foreground">{label}</span><b className="mt-1 block text-lg tabular-nums">{value}</b></div>)}
        </div>

        <section className="space-y-2">
          <h3 className="text-base font-semibold">Summary by {R.p === "d" ? "hour" : R.p === "y" ? "month" : "day"}</h3>
          <div className="print:hidden"><Table><TableHeader><TableRow><TableHead>{unit}</TableHead><TableHead className="text-right">Trans.</TableHead><TableHead className="text-right">Gross</TableHead><TableHead className="text-right">Discounts</TableHead><TableHead className="text-right">Returns</TableHead><TableHead className="text-right">Net sales</TableHead><TableHead className="text-right">Cost</TableHead><TableHead className="text-right">Profit</TableHead><TableHead className="text-right">Voids</TableHead></TableRow></TableHeader>
            <TableBody>{renderSummaryRows(visibleSummaryRows)}{!summaryRows.length && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">No sales in this period.</TableCell></TableRow>}<TableRow className="font-semibold"><TableCell>TOTAL</TableCell><TableCell className="text-right">{L.length}</TableCell><TableCell className="text-right">{m2(gross)}</TableCell><TableCell className="text-right">{m2(d)}</TableCell><TableCell className="text-right">{m2(ret)}</TableCell><TableCell className="text-right">{m2(net)}</TableCell><TableCell className="text-right">{m2(cg)}</TableCell><TableCell className="text-right">{m2(net - cg)}</TableCell><TableCell className="text-right">{VD.length} · {m2(vdt)}</TableCell></TableRow></TableBody>
          </Table><Pagination page={currentSummaryPage} pageSize={PAGE_SIZE} total={summaryRows.length} onPageChange={setSummaryPage} /></div>
          <div className="hidden print:block"><Table><TableHeader><TableRow><TableHead>{unit}</TableHead><TableHead className="text-right">Trans.</TableHead><TableHead className="text-right">Gross</TableHead><TableHead className="text-right">Discounts</TableHead><TableHead className="text-right">Returns</TableHead><TableHead className="text-right">Net sales</TableHead><TableHead className="text-right">Cost</TableHead><TableHead className="text-right">Profit</TableHead><TableHead className="text-right">Voids</TableHead></TableRow></TableHeader>
            <TableBody>{renderSummaryRows(summaryRows)}<TableRow className="font-semibold"><TableCell>TOTAL</TableCell><TableCell className="text-right">{L.length}</TableCell><TableCell className="text-right">{m2(gross)}</TableCell><TableCell className="text-right">{m2(d)}</TableCell><TableCell className="text-right">{m2(ret)}</TableCell><TableCell className="text-right">{m2(net)}</TableCell><TableCell className="text-right">{m2(cg)}</TableCell><TableCell className="text-right">{m2(net - cg)}</TableCell><TableCell className="text-right">{VD.length} · {m2(vdt)}</TableCell></TableRow></TableBody>
          </Table></div>
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="space-y-2"><h3 className="text-base font-semibold">By payment method</h3><Table><TableHeader><TableRow><TableHead>Method</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{tr(by)}</TableBody></Table></section>
          <section className="space-y-2"><h3 className="text-base font-semibold">By cashier</h3><Table><TableHeader><TableRow><TableHead>Cashier</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{tr(bc)}</TableBody></Table></section>
        </div>

        <section className="space-y-2">
          <h3 className="text-base font-semibold">Items sold</h3>
          <div className="print:hidden"><Table><TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{renderItemRows(visibleItemRows)}{!itemRows.length && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">No items sold in this period.</TableCell></TableRow>}</TableBody></Table><Pagination page={currentItemsPage} pageSize={PAGE_SIZE} total={itemRows.length} onPageChange={setItemsPage} /></div>
          <div className="hidden print:block"><Table><TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{renderItemRows(itemRows)}</TableBody></Table></div>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-semibold">Voids &amp; Returns</h3>
          <div className="print:hidden"><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Invoice</TableHead><TableHead>Items</TableHead><TableHead>Reason</TableHead><TableHead>By</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{renderActivityRows(visibleActivityRows)}{!VR.length && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No voids or returns in this period.</TableCell></TableRow>}</TableBody></Table><Pagination page={currentActivityPage} pageSize={PAGE_SIZE} total={VR.length} onPageChange={setActivityPage} /></div>
          <div className="hidden print:block"><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Invoice</TableHead><TableHead>Items</TableHead><TableHead>Reason</TableHead><TableHead>By</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{renderActivityRows(VR)}</TableBody></Table></div>
        </section>

        <section><h3 className="text-base font-semibold">Low stock (3 or less)</h3><p className="mt-1 text-sm">{low.map((i) => `${i.name} (${i.stock})`).join(", ") || "None"}</p></section>
        <div className="mt-8 flex justify-between gap-8"><div className="w-full border-t border-foreground pt-1">Prepared by</div><div className="w-full border-t border-foreground pt-1">Checked / Approved by</div></div>
        <p><small>Printed: {new Date().toLocaleString()}</small></p>
      </CardContent>
    </Card>
  );
}
