"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { day, m2, pgStyle, rtAmt, today } from "@/lib/utils";
import { LogoImg } from "../Bits";
import { useReceipt } from "../Receipt";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 10;

type P = "a" | "w" | "m" | "y";

export default function ClientsView() {
  const { S, U, admin, toast } = useApp();
  const { receipt, letter } = useReceipt();
  const [CI, setCI] = useState<{ p: P; a: string; q: string; o: boolean }>({ p: "a", a: today(), q: "", o: false });
  const [page, setPage] = useState(1);

  const range = (): [string, string] => {
    const [y, m, d] = CI.a.split("-").map(Number), D = new Date(y, m - 1, d);
    if (CI.p === "w") { const w = (D.getDay() + 6) % 7; return [day(new Date(y, m - 1, d - w)), day(new Date(y, m - 1, d - w + 6))]; }
    if (CI.p === "m") return [day(new Date(y, m - 1, 1)), day(new Date(y, m, 0))];
    if (CI.p === "y") return [day(new Date(y, 0, 1)), day(new Date(y, 11, 31))];
    return ["0000-00-00", "9999-99-99"];
  };
  const label = () => {
    const r = range(), [y, m] = CI.a.split("-").map(Number);
    return CI.p === "w" ? r[0] + " to " + r[1] : CI.p === "m" ? new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" }) : CI.p === "y" ? String(y) : "All dates";
  };
  const setP = (p: P) => { setPage(1); setCI({ ...CI, p, a: today() }); };
  const shiftP = (n: number) => {
    const [y, m, d] = CI.a.split("-").map(Number);
    setPage(1);
    setCI({ ...CI, a: day(CI.p === "y" ? new Date(y + n, m - 1, 1) : CI.p === "m" ? new Date(y, m - 1 + n, 1) : new Date(y, m - 1, d + n * 7)) });
  };
  const list = () => {
    const r = range(), ql = CI.q.trim().toLowerCase();
    return S.sales.filter((x) => (admin() || x.cashier === U!.u) && day(x.t) >= r[0] && day(x.t) <= r[1]).map((x) => {
      const u = x.cust || {};
      return { id: x.id, d: day(x.t), tm: new Date(x.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), n: u.n || "", a: u.a || "", c: u.c || "",
        it: x.lines.map((l) => l.name + " ×" + l.qty).join("; "), vd: !!x.void, ra: rtAmt(x), orig: x.total, pay: x.pay,
        ref: x.ref && x.pay !== "Cash" && x.pay !== "Credit" ? x.ref : "", tot: x.void ? 0 : x.total - rtAmt(x) };
    }).filter((x) => (!CI.o || x.n) && (!ql || [x.d, x.id, x.n, x.a, x.c, x.it, x.pay, x.ref].join(" ").toLowerCase().includes(ql)))
      .sort((a, b) => b.id.localeCompare(a.id));
  };
  const L = list();
  const pageCount = Math.max(1, Math.ceil(L.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleClients = L.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const csv = () => {
    const q = (v: unknown) => '"' + String(v).replace(/"/g, '""') + '"';
    const rows = [["Date Purchased", "Invoice No.", "Client Name", "Address", "Contact No.", "Item Purchased", "Mode of Payment", "Total", "Status"]]
      .concat(L.map((x) => [x.d, x.id, x.n, x.a, x.c, x.it, x.pay, String(x.tot), x.vd ? "VOID" : x.ra ? "Returned " + x.ra : ""]));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\r\n")], { type: "text/csv" }));
    a.download = "client-information-" + today() + ".csv"; a.click(); toast("CSV exported");
  };
  const dash = <small>—</small>;
  const renderRows = (rows: typeof L, actions: boolean) => rows.map((x) => (
    <TableRow key={x.id}>
      <TableCell className="whitespace-nowrap">{x.d}<br /><small className="text-muted-foreground">{x.tm}</small></TableCell>
      <TableCell className="font-mono text-xs">{x.id}</TableCell><TableCell>{x.n ? <b>{x.n}</b> : dash}</TableCell>
      <TableCell className="min-w-40">{x.a || dash}</TableCell><TableCell>{x.c || dash}</TableCell>
      <TableCell className="min-w-48">{x.it.split("; ").map((item, i) => <span key={i}>{i > 0 && <br />}{item}</span>)}</TableCell>
      <TableCell>{x.pay}{x.ref && <><br /><small className="text-muted-foreground">Ref: {x.ref}</small></>}</TableCell>
      <TableCell className="text-right tabular-nums">{x.vd ? <><b className="text-destructive">VOID</b><br /><small>{m2(x.orig)}</small></> : <>{m2(x.tot)}{x.ra ? <><br /><small>after return {m2(x.ra)}</small></> : null}</>}</TableCell>
      {actions && <TableCell className="whitespace-nowrap print:hidden"><Button variant="outline" size="sm" onClick={() => receipt(x.id)}>Receipt</Button>{" "}<Button variant="outline" size="sm" onClick={() => letter(x.id)}>Letter</Button></TableCell>}
    </TableRow>
  ));
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><CardTitle>Client information</CardTitle><CardDescription>Client details collected from sales and receipts.</CardDescription></div>
          <div className="text-right text-sm"><b>{L.length}</b> records · <b>{m2(L.reduce((a, x) => a + x.tot, 0))}</b></div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><label htmlFor="client-search" className="text-sm font-medium">Search clients, invoices or items</label><Input id="client-search" placeholder="Search…" value={CI.q} onChange={(e) => { setPage(1); setCI({ ...CI, q: e.target.value }); }} /></div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={CI.o} onChange={(e) => { setPage(1); setCI({ ...CI, o: e.target.checked }); }} />Named clients only</label>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {([["a", "All"], ["w", "Weekly"], ["m", "Monthly"], ["y", "Yearly"]] as [P, string][]).map((x) => <Button key={x[0]} variant={CI.p === x[0] ? "default" : "outline"} onClick={() => setP(x[0])}>{x[1]}</Button>)}
          {CI.p !== "a" && <><Button variant="outline" onClick={() => shiftP(-1)}>◀ Previous</Button><Button variant="outline" onClick={() => shiftP(1)}>Next ▶</Button></>}
          <span className="flex-1" />
          <Button variant="outline" onClick={csv}>⬇ Export CSV</Button><Button variant="outline" onClick={() => { pgStyle("L"); window.print(); }}>🖨️ Print</Button>
        </div>
        <div className="flex items-center gap-3 rounded-lg bg-muted/50 p-3 print:justify-center print:bg-transparent">
          <LogoImg h={42} className="max-w-24 object-contain print:hidden" />
          <div className="min-w-0"><p className="font-semibold">{S.co.name} – Client Information{CI.p === "w" ? " (Weekly)" : CI.p === "m" ? " (Monthly)" : CI.p === "y" ? " (Yearly)" : ""}</p><p className="text-sm text-muted-foreground">{label()} · {L.length} record(s) · {m2(L.reduce((a, x) => a + x.tot, 0))}</p></div>
        </div>
        <div className="print:hidden">
          <Table>
            <TableHeader><TableRow><TableHead>Date purchased</TableHead><TableHead>Invoice no.</TableHead><TableHead>Client</TableHead><TableHead>Address</TableHead><TableHead>Contact</TableHead><TableHead>Items purchased</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="w-28" /></TableRow></TableHeader>
            <TableBody>{renderRows(visibleClients, true)}{!L.length && <TableRow><TableCell colSpan={9} className="h-24 text-center text-muted-foreground">No records found.</TableCell></TableRow>}</TableBody>
          </Table>
          <Pagination page={currentPage} pageSize={PAGE_SIZE} total={L.length} onPageChange={setPage} />
        </div>
        <div className="hidden print:block">
          <Table>
            <TableHeader><TableRow><TableHead>Date purchased</TableHead><TableHead>Invoice no.</TableHead><TableHead>Client</TableHead><TableHead>Address</TableHead><TableHead>Contact</TableHead><TableHead>Items purchased</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
            <TableBody>{renderRows(L, false)}{!L.length && <TableRow><TableCell colSpan={8}>No records found</TableCell></TableRow>}</TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
