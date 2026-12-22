"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { snap, useApp } from "@/lib/store";
import { RRS, VRS, m2, rtAmt, rtQty, uniqueId } from "@/lib/utils";
import type { Sale } from "@/lib/types";
import { processPosReturn, processPosVoid } from "@/lib/supabase/repository";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function useApprove() {
  const { S, U, admin, toast } = useApp();
  const [pw, setPw] = useState("");
  const approve = () => {
    if (admin()) return U!;
    const a = pw && S.users.find((u) => u.r === "admin" && u.p === pw);
    if (!a) { toast("Admin password is required to approve"); return null; }
    return a;
  };
  const box = admin() ? null : <div className="mt-3 space-y-1.5"><label htmlFor="approval-password" className="text-sm font-medium">Admin password (approval)</label><Input id="approval-password" type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} /></div>;
  return { approve, box };
}

export function VoidModal({ id }: { id: string }) {
  const { S, U, closeM, save, shift, adoptStore, toast } = useApp();
  const { approve, box } = useApprove();
  const [r, setR] = useState(VRS[0]), [n, setN] = useState("");
  const s = S.sales.find((x) => x.id === id);
  if (!s) return null;
  const go = async () => {
    if (s.void) return;
    const ap = approve(); if (!ap) return;
    try {
      const updated = await processPosVoid({
        sale: s, cashier: U!, approver: ap, reason: r + (n.trim() ? " - " + n.trim() : ""), shift: shift(),
      });
      snap(updated);
      adoptStore(updated);
      if (!(await save())) { closeM(); return; }
      closeM(); toast("Sale voided", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to void the sale.");
    }
  };
  return (
    <div className="np w-[min(480px,86vw)] space-y-3">
      <h2 className="text-lg font-semibold">Void sale {s.id}</h2>
      <p className="text-sm">{m2(s.total)} · {s.pay} · {s.lines.length} line(s)<br /><small className="text-muted-foreground">The whole sale is cancelled and all items go back to stock.</small></p>
      <div className="space-y-1.5"><label htmlFor="void-reason" className="text-sm font-medium">Reason</label><Select id="void-reason" value={r} onChange={(e) => setR(e.target.value)}>{VRS.map((x) => <option key={x}>{x}</option>)}</Select></div>
      <div className="space-y-1.5"><label htmlFor="void-note" className="text-sm font-medium">Note (optional)</label><Input id="void-note" value={n} onChange={(e) => setN(e.target.value)} /></div>
      {box}
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button variant="destructive" onClick={go}>Void sale</Button></div>
    </div>
  );
}

export function ReturnModal({ id }: { id: string }) {
  const { S, U, closeM, save, shift, adoptStore, toast } = useApp();
  const { approve, box } = useApprove();
  const s = S.sales.find((x) => x.id === id);
  const [q, setQ] = useState<number[]>(() => (s ? s.lines.map(() => 0) : []));
  const [r, setR] = useState(RRS[0]), [n, setN] = useState(""), [st, setSt] = useState(true);
  if (!s) return null;
  const k = s.sub ? s.total / s.sub : 1;
  const amt = Math.round(s.lines.reduce((a, l, i) => a + l.price * (q[i] || 0), 0) * k * 100) / 100;
  const go = async () => {
    if (s.void) return;
    const L: { i: number; name: string; qty: number; price: number }[] = [];
    for (let i = 0; i < s.lines.length; i++) {
      if (!q[i]) continue;
      if (q[i] > s.lines[i].qty - rtQty(s, i)) return toast("Return qty is more than what was sold: " + s.lines[i].name);
      L.push({ i, name: s.lines[i].name, qty: q[i], price: s.lines[i].price });
    }
    if (!L.length) return toast("Enter a return quantity");
    const ap = approve(); if (!ap) return;
    const returnNumber = uniqueId("RT");
    try {
      const updated = await processPosReturn({
        sale: s, cashier: U!, approver: ap, returnNumber,
        reason: r + (n.trim() ? " - " + n.trim() : ""), restock: st, shift: shift(),
        lines: L.map((line) => ({ index: line.i, quantity: line.qty })),
      });
      snap(updated);
      adoptStore(updated);
      if (!(await save())) { closeM(); return; }
      const recorded = updated.sales.find((sale) => sale.id === id)?.rets?.find((ret) => ret.id === returnNumber);
      closeM(); toast("Return recorded: " + m2(recorded?.amt ?? amt), "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to record the return.");
    }
  };
  return (
    <div className="np w-[min(560px,90vw)] space-y-3">
      <h2 className="text-lg font-semibold">Return – {s.id}</h2>
      <p className="text-sm text-muted-foreground">Enter the quantity being returned for each item.</p>
      <Table><TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="w-28">Return qty</TableHead></TableRow></TableHeader><TableBody>
        {s.lines.map((l, i) => {
          const mx = l.qty - rtQty(s, i);
          return (
            <TableRow key={i}>
              <TableCell>{l.name}<br /><small className="text-muted-foreground">{m2(l.price)} · sold {l.qty}{l.qty - mx ? " · returned " + (l.qty - mx) : ""}</small></TableCell>
              <TableCell><Input aria-label={`Return quantity for ${l.name}`} type="number" min={0} max={mx} value={q[i]} disabled={!mx} className="h-8 w-20"
                onChange={(e) => setQ(q.map((v, j) => (j === i ? Math.max(0, Math.floor(+e.target.value || 0)) : v)))} /></TableCell>
            </TableRow>
          );
        })}
      </TableBody></Table>
      <div className="space-y-1.5"><label htmlFor="return-reason" className="text-sm font-medium">Reason</label><Select id="return-reason" value={r} onChange={(e) => setR(e.target.value)}>{RRS.map((x) => <option key={x}>{x}</option>)}</Select></div>
      <div className="space-y-1.5"><label htmlFor="return-note" className="text-sm font-medium">Note (optional)</label><Input id="return-note" value={n} onChange={(e) => setN(e.target.value)} /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={st} onChange={(e) => setSt(e.target.checked)} />Put returned items back in stock</label>
      <p className="text-sm">Refund: <b>{m2(amt)}</b> via {s.pay}</p>
      {box}
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button onClick={go}><RotateCcw aria-hidden="true" />Confirm return</Button></div>
    </div>
  );
}
export { rtAmt };
export type { Sale };
