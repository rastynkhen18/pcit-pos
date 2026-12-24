"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { EXC, allRets, day, m2, today, uniqueId } from "@/lib/utils";
import { AlertTriangle, ArrowRight, CircleDollarSign, CreditCard, Plus, ReceiptText, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export default function Dashboard() {
  const { S, U, setV, save, refresh, rerender, toast, dateRange } = useApp();
  const [xd, setXd] = useState({ d: "", c: "Supplies", s: "", a: "" });
  const t = today();

  const sum = (a: { total: number }[]) => a.reduce((s, x) => s + x.total, 0);
  const RA = allRets(S);
  const current = new Date(t + "T12:00:00");
  const weekStart = new Date(current);
  weekStart.setDate(current.getDate() - ((current.getDay() + 6) % 7));
  const currentYear = current.getFullYear();
  const lastYear = currentYear - 1;
  const rangeStart = dateRange === "week"
    ? day(weekStart)
    : dateRange === "month"
      ? t.slice(0, 7) + "-01"
      : dateRange === "year"
        ? `${currentYear}-01-01`
        : dateRange === "lastYear"
          ? `${lastYear}-01-01`
          : "";
  const rangeEnd = dateRange === "lastYear"
    ? `${lastYear}-12-31`
    : dateRange === "year"
      ? t
      : "";
  const inRange = (timestamp: number) => {
    const date = day(timestamp);
    if (dateRange === "all") return true;
    if (dateRange === "today") return date === t;
    return date >= rangeStart && date <= (rangeEnd || t);
  };
  const rtd = (d: string) => RA.filter((r) => day(r.t) === d && inRange(r.t)).reduce((a, r) => a + r.amt, 0);
  const L = S.sales.filter((x) => inRange(x.t) && !x.void);
  const filteredReturns = RA.filter((r) => inRange(r.t));
  const now = new Date(t + "T12:00:00").getTime();
  const chartDates = dateRange === "today"
    ? [t]
    : dateRange === "week"
      ? [...Array(7)].map((_, i) => day(weekStart.getTime() + i * 864e5)).filter((d) => d <= t)
      : dateRange === "month"
        ? [...Array(current.getDate())].map((_, i) => day(new Date(t.slice(0, 7) + "-01T12:00:00").getTime() + i * 864e5))
        : dateRange === "year" || dateRange === "lastYear"
          ? [...Array(12)].map((_, i) => `${dateRange === "year" ? currentYear : lastYear}-${String(i + 1).padStart(2, "0")}-01`)
            .filter((d) => dateRange === "lastYear" || d <= t)
        : [...Array(7)].map((_, i) => day(now - (6 - i) * 864e5));
  const D = chartDates.map((d) => {
    const isYearRange = dateRange === "year" || dateRange === "lastYear";
    const matchesChartDate = (timestamp: number) => isYearRange
      ? day(timestamp).slice(0, 7) === d.slice(0, 7)
      : day(timestamp) === d;
    const returnsTotal = isYearRange
      ? RA.filter((r) => matchesChartDate(r.t)).reduce((a, r) => a + r.amt, 0)
      : rtd(d);
    const label = isYearRange
      ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(d.slice(5, 7)) - 1]
      : d.slice(5);
    return [label, Math.max(0, sum(S.sales.filter((x) => matchesChartDate(x.t) && !x.void)) - returnsTotal)] as const;
  });
  const mx = Math.max(1, ...D.map((x) => x[1]));
  const ts = sum(L) - filteredReturns.reduce((total, ret) => total + ret.amt, 0);
  const E = S.exp, es = (a: { amt: number }[]) => a.reduce((n, x) => n + x.amt, 0);
  const te = es(E.filter((x) => inRange(x.t)));
  const bycat = EXC.map((c) => [c, es(E.filter((x) => inRange(x.t) && x.cat === c))] as const).filter((x) => x[1] > 0);
  const paymentTotals = new Map<string, number>();
  L.forEach((sale) => paymentTotals.set(sale.pay, (paymentTotals.get(sale.pay) || 0) + sale.total));
  filteredReturns.forEach((ret) => paymentTotals.set(ret.pay, (paymentTotals.get(ret.pay) || 0) - ret.amt));
  const paymentMethods = [...paymentTotals.entries()].filter(([, amount]) => amount > 0).sort((a, b) => b[1] - a[1]);
  const paymentTotal = paymentMethods.reduce((total, [, amount]) => total + amount, 0);
  const recentTransactions = S.sales.filter((sale) => inRange(sale.t)).slice().sort((a, b) => b.t - a.t).slice(0, 5);
  const productTotals = new Map<string, { name: string; qty: number; amount: number }>();
  L.forEach((sale) => sale.lines.forEach((line) => {
    const current = productTotals.get(line.name) || { name: line.name, qty: 0, amount: 0 };
    productTotals.set(line.name, { name: line.name, qty: current.qty + line.qty, amount: current.amount + line.price * line.qty });
  }));
  filteredReturns.forEach((ret) => ret.lines.forEach((line) => {
    const current = productTotals.get(line.name) || { name: line.name, qty: 0, amount: 0 };
    productTotals.set(line.name, { name: line.name, qty: current.qty - line.qty, amount: current.amount - line.price * line.qty });
  }));
  const topProducts = [...productTotals.values()].filter((product) => product.qty > 0).sort((a, b) => b.amount - a.amount).slice(0, 5);

  const reset = (c = xd.c) => setXd({ d: "", c, s: "", a: "" });
  const rangeLabel = dateRange === "all" ? "All" : dateRange === "today" ? "Today" : dateRange === "week" ? "This week" : dateRange === "month" ? "This month" : dateRange === "year" ? "This year" : "Last year";
  const salesLabel = dateRange === "all" ? "All sales" : dateRange === "today" ? "Today’s sales" : dateRange === "week" ? "This week’s sales" : dateRange === "month" ? "This month’s sales" : dateRange === "year" ? "This year’s sales" : "Last year’s sales";
  const chartDescription = dateRange === "year" || dateRange === "lastYear" ? "Net sales by month after returns" : "Net sales by day after returns";
  const addExp = async () => {
    const a = +xd.a, ds = xd.s.trim();
    if (!ds) return toast("Enter expense description");
    if (!(a > 0)) return toast("Enter a valid amount");
    const dt = xd.d || today(), amt = Math.round(a * 100) / 100;
    const tm = dt === today() ? Date.now() : new Date(dt + "T12:00:00").getTime();
    S.exp.push({ id: uniqueId("E"), t: tm, cat: xd.c, desc: ds, amt, by: U!.n });
    if (!(await save())) { await refresh(); return; }
    reset(); rerender(); toast("Expense added");
  };
  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4" aria-label={`${rangeLabel} business summary`}>
        {[
          { label: salesLabel, value: m2(ts), note: `${L.length} completed transactions`, icon: CircleDollarSign, tone: "text-primary bg-primary/10" },
          { label: "Transactions", value: String(L.length), note: `Sales completed · ${rangeLabel}`, icon: ReceiptText, tone: "text-blue-700 bg-blue-500/10" },
          { label: "Net", value: m2(ts - te), note: `${rangeLabel} sales less expenses`, icon: TrendingUp, tone: "text-[var(--ok)] bg-[var(--ok)]/10" },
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

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,.8fr)]">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>{rangeLabel}</CardTitle>
              <CardDescription>{chartDescription}</CardDescription>
            </div>
            <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">Daily sales</span>
          </CardHeader>
          <CardContent>
            <div className="flex h-56 items-end gap-3 border-b border-border pb-2 max-sm:gap-1.5" role="img" aria-label={`Net sales for ${rangeLabel.toLowerCase()}`}>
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

        <Card>
          <CardHeader>
            <CardTitle>Payment Methods</CardTitle>
            <CardDescription>{rangeLabel} sales by payment method</CardDescription>
          </CardHeader>
          <CardContent>
            {paymentMethods.length ? (
              <ul className="space-y-4">
                {paymentMethods.map(([method, amount], index) => {
                  const percent = paymentTotal ? Math.round(amount / paymentTotal * 100) : 0;
                  const colors = ["bg-primary", "bg-blue-500", "bg-amber-500", "bg-violet-500"];
                  return (
                    <li key={method}>
                      <div className="mb-1.5 flex items-center gap-2 text-sm">
                        <span className={`size-2 shrink-0 rounded-full ${colors[index % colors.length]}`} />
                        <span className="min-w-0 flex-1 truncate font-medium">{method}</span>
                        <span className="text-xs text-muted-foreground">{percent}%</span>
                        <span className="font-semibold tabular-nums">{m2(amount)}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className={`h-full rounded-full ${colors[index % colors.length]}`} style={{ width: `${percent}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No sales recorded for this period.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,.8fr)]">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setV("sales")}>
              View all<ArrowRight aria-hidden="true" />
            </Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <div className="min-w-[620px]">
                <div className="grid grid-cols-[1fr_1fr_1fr_.8fr_.7fr_.7fr] gap-3 border-b pb-2 text-xs font-medium text-muted-foreground">
                  <span>Invoice</span><span>Customer</span><span>Time</span><span>Payment</span><span>Status</span><span className="text-right">Amount</span>
                </div>
                {recentTransactions.map((sale) => {
                  const status = sale.void ? "Void" : sale.rets?.length ? "Returned" : "Paid";
                  const statusTone = sale.void
                    ? "bg-destructive/10 text-destructive"
                    : sale.rets?.length
                      ? "bg-amber-500/10 text-amber-700"
                      : "bg-emerald-500/10 text-emerald-700";
                  return (
                    <div key={sale.id} className="grid grid-cols-[1fr_1fr_1fr_.8fr_.7fr_.7fr] items-center gap-3 border-b py-3 text-sm last:border-0">
                      <span className="font-medium">{sale.id}</span>
                      <span className="truncate text-muted-foreground">{sale.cn || "Walk-in"}</span>
                      <span className="text-muted-foreground">{new Date(sale.t).toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" })}</span>
                      <span className="truncate text-muted-foreground">{sale.pay}</span>
                      <span><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusTone}`}>{status}</span></span>
                      <span className="text-right font-semibold tabular-nums">{m2(sale.total)}</span>
                    </div>
                  );
                })}
                {!recentTransactions.length && <p className="py-8 text-center text-sm text-muted-foreground">No transactions yet.</p>}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Products</CardTitle>
            <CardDescription>Best-selling items by revenue</CardDescription>
          </CardHeader>
          <CardContent>
            {topProducts.length ? (
              <ul className="space-y-4">
                {topProducts.map((product, index) => (
                  <li key={product.name} className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-sm font-semibold text-muted-foreground">{index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{product.name}</p>
                      <p className="text-xs text-muted-foreground">{product.qty} sold</p>
                    </div>
                    <span className="font-semibold tabular-nums">{m2(product.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No product sales yet.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <div className="scroll-mt-5">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><CreditCard className="size-4" aria-hidden="true" /></span>
                <div>
                  <CardTitle>Expenses</CardTitle>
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
                <Button onClick={addExp}><Plus aria-hidden="true" />Add expense</Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Expense Summary</CardTitle>
            <CardDescription>{rangeLabel} expense totals by category</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted/60 p-4">
              <p className="text-sm text-muted-foreground">Spent · {rangeLabel}</p>
              <p className="mt-1 text-2xl font-bold">{m2(te)}</p>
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
            ) : <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No expenses recorded for this period.</p>}
          </CardContent>
        </Card>
      </div>

    </div>
  );
}
