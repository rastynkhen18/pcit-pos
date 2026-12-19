"use client";
import { useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { EXC, allRets, day, m2, rtAmt, today, uniqueId } from "@/lib/utils";
import { AlertTriangle, CircleDollarSign, CreditCard, Package, Pencil, Plus, ReceiptText, RotateCcw, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useReceipt } from "../Receipt";

interface TX { t: number; k: "Sale" | "Expense" | "Return" | "Void"; id: string; sid?: string; d: string; w: string; a: number }
const ICON = { Sale: "Sale", Expense: "Expense", Return: "Return", Void: "Void" };
const HISTORY_PAGE_SIZE = 10;

export default function Dashboard() {
  const { S, U, save, refresh, rerender, toast, confirm } = useApp();
  const { receipt } = useReceipt();
  const [xd, setXd] = useState({ d: "", c: "Supplies", s: "", a: "" });
  const [xe, setXe] = useState<string | null>(null);
  const [TH, setTH] = useState({ k: "all", f: "", t: "" });
  const [historyPage, setHistoryPage] = useState(1);
  const formRef = useRef<HTMLDivElement>(null);
  const t = today();

  const sum = (a: { total: number }[]) => a.reduce((s, x) => s + x.total, 0);
  const RA = allRets(S);
  const rtd = (d: string) => RA.filter((r) => day(r.t) === d).reduce((a, r) => a + r.amt, 0);
  const L = S.sales.filter((x) => day(x.t) === t && !x.void);
  const D = [...Array(7)].map((_, i) => {
    const d = day(Date.now() - (6 - i) * 864e5);
    return [d.slice(5), Math.max(0, sum(S.sales.filter((x) => day(x.t) === d && !x.void)) - rtd(d))] as const;
  });
  const mx = Math.max(1, ...D.map((x) => x[1]));
  const ts = sum(L) - rtd(t);
  const E = S.exp, es = (a: { amt: number }[]) => a.reduce((n, x) => n + x.amt, 0);
  const te = es(E.filter((x) => day(x.t) === t));
  const mo = E.filter((x) => day(x.t).slice(0, 7) === t.slice(0, 7));
  const bycat = EXC.map((c) => [c, es(mo.filter((x) => x.cat === c))] as const).filter((x) => x[1] > 0);

  const TXall: TX[] = [
    ...RA.map((r): TX => ({ t: r.t, k: "Return", id: r.id, sid: r.s.id, d: "Return: " + r.lines.map((l) => l.name + " ×" + l.qty).join(", ") + " – " + r.reason, w: r.by, a: -r.amt })),
    ...S.sales.filter((x) => x.void).map((x): TX => ({ t: x.void!.t, k: "Void", id: x.id, sid: x.id, d: "VOIDED " + m2(x.total) + " – " + x.void!.reason, w: x.void!.by, a: 0 })),
    ...S.sales.filter((x) => !x.void).map((x): TX => ({ t: x.t, k: "Sale", id: x.id, d: x.pay + " · " + x.lines.reduce((n, l) => n + l.qty, 0) + " item(s)" + (x.cust?.n ? " · " + x.cust.n : ""), w: x.cn, a: x.total })),
    ...E.map((x): TX => ({ t: x.t, k: "Expense", id: x.id, d: x.cat + ": " + x.desc + (x.edited ? " (edited)" : ""), w: x.by, a: -x.amt })),
  ].filter((x) => (TH.k === "all" || x.k === TH.k) && (!TH.f || day(x.t) >= TH.f) && (!TH.t || day(x.t) <= TH.t)).sort((a, b) => b.t - a.t);
  const historyRows = TXall.slice(0, 100);
  const historyPageCount = Math.max(1, Math.ceil(historyRows.length / HISTORY_PAGE_SIZE));
  const currentHistoryPage = Math.min(historyPage, historyPageCount);
  const visibleHistoryRows = historyRows.slice((currentHistoryPage - 1) * HISTORY_PAGE_SIZE, currentHistoryPage * HISTORY_PAGE_SIZE);
  const inc = TXall.filter((x) => x.a > 0).reduce((n, x) => n + x.a, 0);
  const exo = -TXall.filter((x) => x.a < 0).reduce((n, x) => n + x.a, 0);

  const reset = (c = xd.c) => { setXe(null); setXd({ d: "", c, s: "", a: "" }); };
  const addExp = async () => {
    const a = +xd.a, ds = xd.s.trim();
    if (!ds) return toast("Enter expense description");
    if (!(a > 0)) return toast("Enter a valid amount");
    const dt = xd.d || today(), amt = Math.round(a * 100) / 100;
    if (xe) {
      const x = S.exp.find((y) => y.id === xe);
      if (x) { if (dt !== day(x.t)) x.t = new Date(dt + "T12:00:00").getTime(); x.cat = xd.c; x.desc = ds; x.amt = amt; x.edited = Date.now(); }
      if (!(await save())) { await refresh(); return; }
      reset(); rerender(); return toast("Expense updated");
    }
    const tm = dt === today() ? Date.now() : new Date(dt + "T12:00:00").getTime();
    S.exp.push({ id: uniqueId("E"), t: tm, cat: xd.c, desc: ds, amt, by: U!.n });
    if (!(await save())) { await refresh(); return; }
    reset(); rerender(); toast("Expense added");
  };
  const editExp = (id: string) => {
    const x = S.exp.find((y) => y.id === id); if (!x) return;
    setXe(id); setXd({ d: day(x.t), c: x.cat, s: x.desc, a: String(x.amt) });
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  };
  const delExp = async (id: string) => {
    if (!(await confirm("Delete this expense?"))) return;
    if (xe === id) reset();
    S.exp = S.exp.filter((x) => x.id !== id);
    if (!(await save())) { await refresh(); return; }
    rerender(); toast("Expense deleted");
  };

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3" aria-label="Today's business summary">
        {[
          { label: "Today’s sales", value: m2(ts), note: `${L.length} completed transactions`, icon: CircleDollarSign, tone: "text-primary bg-primary/10" },
          { label: "Today’s expenses", value: m2(te), note: "Expenses recorded today", icon: TrendingDown, tone: "text-destructive bg-destructive/10" },
          { label: "Today’s net", value: m2(ts - te), note: "Sales less expenses", icon: TrendingUp, tone: "text-[var(--ok)] bg-[var(--ok)]/10" },
          { label: "Transactions", value: String(L.length), note: "Sales completed today", icon: ReceiptText, tone: "text-blue-700 bg-blue-500/10" },
          { label: "Items in stock", value: String(S.items.reduce((a, i) => a + i.stock, 0)), note: `${S.items.length} products in catalog`, icon: Package, tone: "text-violet-700 bg-violet-500/10" },
          { label: "Low stock", value: String(S.items.filter((i) => i.stock <= 3).length), note: "Products with 3 units or fewer", icon: AlertTriangle, tone: "text-amber-700 bg-amber-500/10" },
        ].map(({ label, value, note, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-start justify-between gap-4 p-5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <p className="mt-2 truncate text-2xl font-bold tracking-tight">{value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{note}</p>
              </div>
              <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="size-5" aria-hidden="true" /></span>
            </CardContent>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Last 7 days</CardTitle>
            <CardDescription>Net sales by day after returns</CardDescription>
          </div>
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">Daily sales</span>
        </CardHeader>
        <CardContent>
          <div className="flex h-56 items-end gap-3 border-b border-border pb-2 max-sm:gap-1.5" role="img" aria-label="Net sales for the last seven days">
            {D.map(([date, amount]) => (
              <div key={date} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                <span className="text-[10px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">{m2(amount)}</span>
                <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                  <div className={`min-h-1 w-full max-w-12 rounded-t-md transition-[height] ${amount > 0 ? "bg-primary/85 group-hover:bg-primary" : "bg-muted"}`} style={{ height: `${(amount / mx) * 100}%` }} title={`${date}: ${m2(amount)}`} />
                </div>
                <span className="text-xs font-medium text-muted-foreground">{date}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <div ref={formRef} className="scroll-mt-5">
          <Card className={xe ? "border-ring ring-2 ring-ring/20" : ""}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><CreditCard className="size-4" aria-hidden="true" /></span>
                <div>
                  <CardTitle>Expenses{xe ? ` · Editing ${xe}` : ""}</CardTitle>
                  <CardDescription>Record and manage business expenses</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="expense-date" className="text-sm font-medium">Date</label>
                  <Input id="expense-date" type="date" value={xd.d || t} onChange={(e) => setXd({ ...xd, d: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="expense-category" className="text-sm font-medium">Category</label>
                  <Select id="expense-category" value={xd.c} onChange={(e) => setXd({ ...xd, c: e.target.value })}>{EXC.map((c) => <option key={c}>{c}</option>)}</Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="expense-description" className="text-sm font-medium">Description</label>
                  <Input id="expense-description" placeholder="e.g. Electric bill" value={xd.s} onChange={(e) => setXd({ ...xd, s: e.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="expense-amount" className="text-sm font-medium">Amount (₱)</label>
                  <Input id="expense-amount" type="number" min={0} step="0.01" inputMode="decimal" placeholder="0.00" value={xd.a} onChange={(e) => setXd({ ...xd, a: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addExp()} />
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button onClick={addExp}><Plus aria-hidden="true" />{xe ? "Save changes" : "Add expense"}</Button>
                {xe && <Button variant="outline" onClick={() => reset()}>Cancel</Button>}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>This month</CardTitle>
            <CardDescription>Expense totals by category</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted/60 p-4">
              <p className="text-sm text-muted-foreground">Spent this month</p>
              <p className="mt-1 text-2xl font-bold">{m2(es(mo))}</p>
              <p className="mt-1 text-xs text-muted-foreground">Today: {m2(te)}</p>
            </div>
            {bycat.length ? (
              <ul className="space-y-3">
                {bycat.map(([category, amount]) => (
                  <li key={category} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate text-muted-foreground">{category}</span>
                    <span className="font-medium tabular-nums">{m2(amount)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No expenses recorded this month.</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Transaction history</CardTitle>
              <CardDescription>Review sales, expenses, returns, and voids</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => { setHistoryPage(1); setTH({ k: "all", f: "", t: "" }); }}><RotateCcw aria-hidden="true" />Reset filters</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="history-type" className="text-xs font-medium text-muted-foreground">Type</label>
              <Select id="history-type" value={TH.k} onChange={(e) => { setHistoryPage(1); setTH({ ...TH, k: e.target.value }); }}>
                {[["all", "All transactions"], ["Sale", "Sales"], ["Expense", "Expenses"], ["Return", "Returns"], ["Void", "Voids"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="history-from" className="text-xs font-medium text-muted-foreground">From</label>
              <Input id="history-from" type="date" value={TH.f} onChange={(e) => { setHistoryPage(1); setTH({ ...TH, f: e.target.value }); }} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="history-to" className="text-xs font-medium text-muted-foreground">To</label>
              <Input id="history-to" type="date" value={TH.t} onChange={(e) => { setHistoryPage(1); setTH({ ...TH, t: e.target.value }); }} />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Money in", value: m2(inc), className: "text-[var(--ok)]" },
              { label: "Money out", value: m2(exo), className: "text-destructive" },
              { label: "Net", value: m2(inc - exo), className: "text-foreground" },
              { label: "Records", value: String(TXall.length), className: "text-foreground" },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className={`mt-1 font-semibold tabular-nums ${item.className}`}>{item.value}</p>
              </div>
            ))}
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date &amp; time</TableHead><TableHead>Type</TableHead><TableHead>Ref. No.</TableHead>
                <TableHead>Details</TableHead><TableHead>By</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleHistoryRows.map((x) => (
                <TableRow key={x.k + x.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{new Date(x.t).toLocaleString()}</TableCell>
                  <TableCell><span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${x.k === "Sale" ? "bg-[var(--ok)]/10 text-[var(--ok)]" : x.k === "Expense" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}>{ICON[x.k]}</span></TableCell>
                  <TableCell className="font-mono text-xs">{x.id}</TableCell><TableCell className="min-w-48 max-w-md">{x.d}</TableCell><TableCell>{x.w}</TableCell>
                  <TableCell className={`text-right font-medium tabular-nums ${x.a < 0 ? "text-destructive" : x.a > 0 ? "text-[var(--ok)]" : "text-muted-foreground"}`}>{x.a < 0 ? "-" : ""}{m2(Math.abs(x.a))}</TableCell>
                  <TableCell>
                    {x.k !== "Expense"
                      ? <Button variant="outline" size="sm" onClick={() => receipt(x.sid || x.id)}>Receipt</Button>
                      : <div className="flex gap-1"><Button variant="outline" size="icon-sm" aria-label={`Edit ${x.id}`} onClick={() => editExp(x.id)}><Pencil aria-hidden="true" /></Button><Button variant="ghost" size="icon-sm" aria-label={`Delete ${x.id}`} className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => delExp(x.id)}><Trash2 aria-hidden="true" /></Button></div>}
                  </TableCell>
                </TableRow>
              ))}
              {!TXall.length && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">No transactions found for these filters.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <Pagination page={currentHistoryPage} pageSize={HISTORY_PAGE_SIZE} total={historyRows.length} onPageChange={setHistoryPage} />
          {TXall.length > 100 && <p className="mt-3 text-xs text-muted-foreground">The latest 100 of {TXall.length} transactions are available here. Narrow the date range to find older records.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent sales</CardTitle>
          <CardDescription>Latest six sales transactions</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Receipt</TableHead><TableHead>Time</TableHead><TableHead>Cashier</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
            <TableBody>
              {S.sales.slice(-6).reverse().map((x) => (
                <TableRow key={x.id}><TableCell className="font-mono text-xs">{x.id}</TableCell><TableCell className="whitespace-nowrap">{new Date(x.t).toLocaleTimeString()}</TableCell><TableCell>{x.cn}</TableCell>
                  <TableCell>{x.pay}{x.void ? " · VOID" : rtAmt(x) ? " · Returned" : ""}</TableCell><TableCell className="text-right font-medium tabular-nums">{m2(x.total)}</TableCell></TableRow>
              ))}
              {!S.sales.length && <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">No sales recorded yet.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
