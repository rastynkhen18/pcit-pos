"use client";
import { useRef, useState } from "react";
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
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const s = S.sales.find((x) => x.id === id);
  if (!s) return null;
  const go = async () => {
    if (s.void || submittingRef.current) return;
    const ap = approve(); if (!ap) return;
    submittingRef.current = true;
    setSubmitting(true);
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
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  return (
    <form className="np min-w-0 w-full max-w-[480px] space-y-3 overflow-x-hidden" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <h2 className="pr-10 text-lg font-semibold">Void sale {s.id}</h2>
      <p className="text-sm">{m2(s.total)} · {s.pay} · {s.lines.length} line(s)<br /><small className="text-muted-foreground">The whole sale is cancelled and all items go back to stock.</small></p>
      <div className="space-y-1.5"><label htmlFor="void-reason" className="text-sm font-medium">Reason</label><Select id="void-reason" value={r} onChange={(e) => setR(e.target.value)}>{VRS.map((x) => <option key={x}>{x}</option>)}</Select></div>
      <div className="space-y-1.5"><label htmlFor="void-note" className="text-sm font-medium">Note (optional)</label><Input id="void-note" value={n} onChange={(e) => setN(e.target.value)} /></div>
      {box}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={closeM} disabled={submitting}>Cancel</Button><Button type="submit" variant="destructive" disabled={submitting}>{submitting ? "Voiding…" : "Void sale"}</Button></div>
    </form>
  );
}

export function ReturnModal({ id }: { id: string }) {
  const { S, U, closeM, save, shift, adoptStore, toast } = useApp();
  const { approve, box } = useApprove();
  const s = S.sales.find((x) => x.id === id);
  const [r, setR] = useState(RRS[0]), [n, setN] = useState(""), [st, setSt] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  if (!s) return null;
  const k = s.sub ? s.total / s.sub : 1;
  const remaining = s.lines.map((line, i) => ({ line, i, qty: line.qty - rtQty(s, i) }));
  const refundable = remaining.filter(({ qty }) => qty > 0);
  const amt = Math.round(refundable.reduce((a, { line, qty }) => a + line.price * qty, 0) * k * 100) / 100;
  const go = async () => {
    if (s.void || submittingRef.current) return;
    if (!refundable.length) return toast("No items available to return");
    const ap = approve(); if (!ap) return;
    submittingRef.current = true;
    setSubmitting(true);
    const returnNumber = uniqueId("RT");
    try {
      const updated = await processPosReturn({
        sale: s, cashier: U!, approver: ap, returnNumber,
        reason: r + (n.trim() ? " - " + n.trim() : ""), restock: st, shift: shift(),
        lines: refundable.map(({ i, qty }) => ({ index: i, quantity: qty })),
      });
      snap(updated);
      adoptStore(updated);
      if (!(await save())) { closeM(); return; }
      const recorded = updated.sales.find((sale) => sale.id === id)?.rets?.find((ret) => ret.id === returnNumber);
      closeM(); toast("Return recorded: " + m2(recorded?.amt ?? amt), "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to record the return.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  return (
    <form className="np min-w-0 w-full max-w-[560px] space-y-3 overflow-x-hidden" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <h2 className="pr-10 text-lg font-semibold">Return – {s.id}</h2>
      <p className="text-sm text-muted-foreground">All remaining items in this sale will be returned.</p>
      <Table><TableHeader><TableRow><TableHead>Item</TableHead></TableRow></TableHeader><TableBody>
        {remaining.map(({ line, i, qty }) => (
          <TableRow key={i}>
            <TableCell>{line.name}<br /><small className="text-muted-foreground">{m2(line.price)} · sold {line.qty}{qty < line.qty ? " · remaining " + qty : ""}</small></TableCell>
          </TableRow>
        ))}
      </TableBody></Table>
      <div className="space-y-1.5"><label htmlFor="return-reason" className="text-sm font-medium">Reason</label><Select id="return-reason" value={r} onChange={(e) => setR(e.target.value)}>{RRS.map((x) => <option key={x}>{x}</option>)}</Select></div>
      <div className="space-y-1.5"><label htmlFor="return-note" className="text-sm font-medium">Note (optional)</label><Input id="return-note" value={n} onChange={(e) => setN(e.target.value)} /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={st} onChange={(e) => setSt(e.target.checked)} />Put returned items back in stock</label>
      <p className="text-sm">Refund: <b>{m2(amt)}</b> via {s.pay}</p>
      {box}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={closeM} disabled={submitting}>Cancel</Button><Button type="submit" disabled={submitting}><RotateCcw aria-hidden="true" />{submitting ? "Recording…" : "Confirm return"}</Button></div>
    </form>
  );
}
export { rtAmt };
export type { Sale };
