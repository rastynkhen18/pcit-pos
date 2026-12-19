"use client";
import { useState } from "react";
import { snap, useApp } from "@/lib/store";
import { allRets, m2 } from "@/lib/utils";
import type { Shift } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function shSum(S: ReturnType<typeof useApp>["S"], s: Shift) {
  const L = S.sales.filter((x) => x.shift === s.id && !x.void), RL = allRets(S).filter((r) => r.shift === s.id);
  const by: Record<string, number> = {};
  L.forEach((x) => (by[x.pay] = (by[x.pay] || 0) + x.total));
  RL.forEach((r) => (by[r.pay] = (by[r.pay] || 0) - r.amt));
  const cash = by.Cash || 0;
  return { n: L.length, total: L.reduce((a, x) => a + x.total, 0) - RL.reduce((a, r) => a + r.amt, 0), disc: L.reduce((a, x) => a + x.disc, 0), by, exp: s.oc + cash };
}

export default function ShiftView() {
  const { S, U, admin, shift, save, refresh, rerender, toast } = useApp();
  const [oc, setOc] = useState("0"), [cc, setCc] = useState("");
  const s = shift();
  const mine = S.shifts.filter((x) => admin() || x.cashier === U!.u).slice(-8).reverse();
  const open = async () => {
    const v = +oc; if (isNaN(v) || v < 0) return toast("Enter opening cash");
    S.shifts.push({ id: Math.max(0, ...S.shifts.map((current) => current.id)) + 1, cashier: U!.u, cn: U!.n, start: Date.now(), oc: v });
    snap(S);
    if (!(await save())) { await refresh(); return; }
    rerender(); toast("Shift started");
  };
  const end = async () => {
    if (!s) return; const v = +cc; if (isNaN(v) || cc === "") return toast("Enter counted cash");
    s.end = Date.now(); s.cc = v; snap(S);
    if (!(await save())) { await refresh(); return; }
    rerender(); toast("Shift closed");
  };
  const m = s ? shSum(S, s) : null;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Shift</CardTitle><CardDescription>Manage the current cash drawer session and reconcile cash at closing.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
        {s && m ? (<>
          <p className="text-sm text-muted-foreground">Opened {new Date(s.start).toLocaleString()} · Opening cash {m2(s.oc)}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Sales", m.n], ["Total", m2(m.total)], ["Discounts", m2(m.disc)], ["Expected cash", m2(m.exp)]].map(([label, value]) => <div key={label} className="rounded-lg border bg-muted/30 p-3"><span className="text-sm text-muted-foreground">{label}</span><b className="mt-1 block text-lg">{value}</b></div>)}</div>
          <p className="text-sm text-muted-foreground">{Object.entries(m.by).map(([k, v]) => k + ": " + m2(v)).join(" · ")}</p>
          <div className="flex flex-wrap items-end gap-3"><div className="w-full max-w-xs space-y-1.5"><label htmlFor="shift-counted-cash" className="text-sm font-medium">End of sales – counted cash in drawer</label><Input id="shift-counted-cash" type="number" min="0" step="0.01" value={cc} onChange={(e) => setCc(e.target.value)} /></div><Button variant="destructive" onClick={end}>End shift</Button></div>
        </>) : (<>
          <div className="flex flex-wrap items-end gap-3"><div className="w-full max-w-xs space-y-1.5"><label htmlFor="shift-opening-cash" className="text-sm font-medium">Before sales – opening cash (cash fund)</label><Input id="shift-opening-cash" type="number" min="0" step="0.01" value={oc} onChange={(e) => setOc(e.target.value)} /></div><Button onClick={open}>Start shift</Button></div>
        </>)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Recent shifts</CardTitle><CardDescription>Showing the latest {mine.length} shifts.</CardDescription></CardHeader>
        <CardContent><Table><TableHeader><TableRow><TableHead>#</TableHead><TableHead>Cashier</TableHead><TableHead>Start</TableHead><TableHead>End</TableHead><TableHead className="text-right">Sales</TableHead><TableHead className="text-right">Expected</TableHead><TableHead className="text-right">Counted</TableHead><TableHead className="text-right">Variance</TableHead></TableRow></TableHeader><TableBody>
          {mine.map((x) => { const mm = shSum(S, x); return <TableRow key={x.id}><TableCell>{x.id}</TableCell><TableCell>{x.cn}</TableCell><TableCell>{new Date(x.start).toLocaleString()}</TableCell><TableCell>{x.end ? new Date(x.end).toLocaleString() : "Open"}</TableCell><TableCell className="text-right">{m2(mm.total)}</TableCell><TableCell className="text-right">{m2(mm.exp)}</TableCell><TableCell className="text-right">{x.end ? m2(x.cc!) : "-"}</TableCell><TableCell className="text-right">{x.end ? m2(x.cc! - mm.exp) : "-"}</TableCell></TableRow>; })}
          {!mine.length && <TableRow><TableCell colSpan={8} className="h-20 text-center text-muted-foreground">No shift history yet.</TableCell></TableRow>}
        </TableBody></Table></CardContent>
      </Card>
    </div>
  );
}
