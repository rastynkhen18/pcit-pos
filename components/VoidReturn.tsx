"use client";
import { useState } from "react";
import { snap, useApp } from "@/lib/store";
import { RRS, VRS, m2, rtAmt, rtQty, uniqueId } from "@/lib/utils";
import type { Sale } from "@/lib/types";
import { processPosReturn, processPosVoid } from "@/lib/supabase/repository";

function useApprove() {
  const { S, U, admin, toast } = useApp();
  const [pw, setPw] = useState("");
  const approve = () => {
    if (admin()) return U!;
    const a = pw && S.users.find((u) => u.r === "admin" && u.p === pw);
    if (!a) { toast("Admin password is required to approve"); return null; }
    return a;
  };
  const box = admin() ? null : (<><label>Admin password (approval)</label><input type="password" style={{ width: "100%" }} autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} /></>);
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
      closeM(); toast("Sale voided");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to void the sale.");
    }
  };
  return (
    <div className="np" style={{ minWidth: "min(380px,86vw)" }}>
      <h2>⛔ Void sale {s.id}</h2>
      <p>{m2(s.total)} · {s.pay} · {s.lines.length} line(s)<br /><small>The whole sale is cancelled and all items go back to stock.</small></p>
      <label>Reason</label>
      <select style={{ width: "100%" }} value={r} onChange={(e) => setR(e.target.value)}>{VRS.map((x) => <option key={x}>{x}</option>)}</select>
      <label>Note (optional)</label><input style={{ width: "100%" }} value={n} onChange={(e) => setN(e.target.value)} />
      {box}
      <p><button className="btn g" onClick={closeM}>Cancel</button> <button className="btn r" onClick={go}>Void sale</button></p>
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
      closeM(); toast("Return recorded: " + m2(recorded?.amt ?? amt));
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to record the return.");
    }
  };
  return (
    <div className="np" style={{ minWidth: "min(420px,90vw)" }}>
      <h2>↩️ Return – {s.id}</h2>
      <p><small>Enter the quantity being returned for each item.</small></p>
      <table><tbody>
        <tr><th>Item</th><th>Return qty</th></tr>
        {s.lines.map((l, i) => {
          const mx = l.qty - rtQty(s, i);
          return (
            <tr key={i}>
              <td>{l.name}<br /><small>{m2(l.price)} · sold {l.qty}{l.qty - mx ? " · returned " + (l.qty - mx) : ""}</small></td>
              <td><input type="number" min={0} max={mx} value={q[i]} disabled={!mx} style={{ width: 72 }}
                onChange={(e) => setQ(q.map((v, j) => (j === i ? Math.max(0, Math.floor(+e.target.value || 0)) : v)))} /></td>
            </tr>
          );
        })}
      </tbody></table>
      <label>Reason</label>
      <select style={{ width: "100%" }} value={r} onChange={(e) => setR(e.target.value)}>{RRS.map((x) => <option key={x}>{x}</option>)}</select>
      <label>Note (optional)</label><input style={{ width: "100%" }} value={n} onChange={(e) => setN(e.target.value)} />
      <p><label style={{ display: "flex", gap: 6, alignItems: "center", color: "var(--tx)" }}><input type="checkbox" checked={st} onChange={(e) => setSt(e.target.checked)} /> Put returned items back in stock</label></p>
      <p>Refund: <b>{m2(amt)}</b> via {s.pay}</p>
      {box}
      <p><button className="btn g" onClick={closeM}>Cancel</button> <button className="btn ok" onClick={go}>Confirm return</button></p>
    </div>
  );
}
export { rtAmt };
export type { Sale };
