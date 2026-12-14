"use client";
import { useEffect, useRef, useState } from "react";
import { emptyCust, snap, useApp } from "@/lib/store";
import { drawerConnected, drwOpen } from "@/lib/drawer";
import { m2, uniqueId, vatCalc, vr } from "@/lib/utils";
import type { Line } from "@/lib/types";
import { processPosSale } from "@/lib/supabase/repository";
import { Thumb } from "../Bits";
import { useReceipt } from "../Receipt";

const isSvc = (S: ReturnType<typeof useApp>["S"], l: Line) =>
  /^services?$/i.test(String(S.items.find((x) => x.id === l.id)?.cat || "").trim());

function EditLine({ id }: { id: number }) {
  const { S, cart, setCart, closeM, toast } = useApp();
  const l = cart.find((x) => x.id === id);
  const [n, setN] = useState(l?.name || ""), [p, setP] = useState(String(l?.price ?? ""));
  if (!l) return null;
  const apply = () => {
    const pv = +p;
    if (!n.trim()) return toast("Enter a description");
    if (p === "" || !(pv >= 0)) return toast("Enter a valid price");
    setCart(cart.map((x) => (x.id === id ? { ...x, name: n.trim(), price: Math.round(pv * 100) / 100 } : x)));
    closeM();
  };
  return (
    <div className="np" style={{ minWidth: "min(380px,86vw)" }}>
      <h2>Edit service for this sale</h2>
      <label>Description</label><textarea rows={3} style={{ width: "100%" }} value={n} onChange={(e) => setN(e.target.value)} />
      <label>Price ₱ (each)</label><input type="number" min={0} step="0.01" style={{ width: "100%" }} value={p} onChange={(e) => setP(e.target.value)} />
      <p><small>Only this sale changes. The inventory price stays {m2(l.op ?? l.price)}.</small></p>
      <p><button className="btn g" onClick={closeM}>Cancel</button> <button className="btn ok" onClick={apply}>Apply</button></p>
    </div>
  );
}

export default function PosView() {
  const { S, U, cart, setCart, cust, setCust, disc, setDisc, pay, setPay, shift, save, adoptStore, rerender, toast, modal } = useApp();
  const { receipt } = useReceipt();
  const [q, setQ] = useState(""), [cf, setCf] = useState(""), [tn, setTn] = useState(""), [rf, setRf] = useState("");
  const sc = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!matchMedia("(pointer:coarse)").matches) sc.current?.focus(); }, []);

  const sub = cart.reduce((a, l) => a + l.price * l.qty, 0);
  let d = disc.t === "p" ? (sub * Math.min(Math.max(disc.v, 0), 100)) / 100 : Math.min(Math.max(disc.v, 0), sub);
  d = Math.round(d * 100) / 100;
  const T = { sub, d, total: Math.round((sub - d) * 100) / 100 };
  const change = Math.max((+tn || 0) - T.total, 0);

  const ql = q.toLowerCase();
  const L = S.items.filter((i) => (!cf || i.cat === cf) && (!ql || i.name.toLowerCase().includes(ql) || i.code.includes(q)));

  const add = (id: number) => {
    const i = S.items.find((x) => x.id === id), l = cart.find((x) => x.id === id);
    if (!i) return;
    if ((l ? l.qty : 0) + 1 > i.stock) return toast("Not enough stock: " + i.name);
    setCart(l ? cart.map((x) => (x.id === id ? { ...x, qty: x.qty + 1 } : x))
      : [...cart, { id, name: i.name, price: i.price, op: i.price, cost: i.cost || 0, qty: 1, tx: i.tx || "T", sn: i.sn || "", w: i.w || "" }]);
  };
  const qty = (id: number, dl: number) => {
    const i = S.items.find((x) => x.id === id)!;
    setCart(cart.flatMap((l) => {
      if (l.id !== id) return [l];
      let n = l.qty + dl;
      if (n > i.stock) { n = i.stock; toast("Stock limit"); }
      return n <= 0 ? [] : [{ ...l, qty: n }];
    }));
  };
  const onScanKey = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    const i = S.items.find((x) => x.code === q.trim());
    if (i) { setQ(""); add(i.id); } else if (q.trim()) toast("No exact barcode match – showing search");
  };
  const clearAll = () => { setCart([]); setCust(emptyCust()); };

  const charge = async () => {
    const sh = shift();
    if (!sh) return toast("Open your shift first (Shift tab)");
    if (!cart.length) return toast("Cart is empty");
    const tnum = +tn || 0, ref = rf || (pay === "Credit" ? cust.n : "");
    if (pay === "Cash" && tnum < T.total) return toast("Cash received is less than total");
    if (pay === "Credit" && !ref.trim()) return toast("Enter customer name for Credit");
    if (pay !== "Cash" && pay !== "Credit" && !ref.trim()) return toast("Enter reference number");
    const cu = { n: cust.n.trim(), a: cust.a.trim(), c: cust.c.trim(), t: cust.t.trim(), b: cust.b.trim() };
    const receiptNumber = uniqueId("S");
    let updated: typeof S;
    try {
      updated = await processPosSale({
        store: S, cashier: U!, shift: sh, receiptNumber, customer: cu, lines: cart.map((line) => ({ ...line })),
        discountType: disc.t === "p" ? "percent" : "fixed",
        discountInput: disc.t === "p" ? Math.min(Math.max(disc.v, 0), 100) : T.d,
        paymentMethod: pay, paymentReference: ref, amountPaid: pay === "Cash" ? tnum : T.total,
      });
    } catch (error) {
      return toast(error instanceof Error ? error.message : "Unable to process the sale.");
    }
    const sale = updated.sales.find((candidate) => candidate.id === receiptNumber);
    if (!sale) return toast("Sale was recorded, but Supabase did not return its receipt. Reload before retrying.");
    adoptStore(updated);
    if (updated.sales.length % 10 === 0) {
      snap(updated);
      await save();
    }
    if (pay === "Cash" && S.co.drw && drawerConnected()) drwOpen(toast);
    clearAll(); setDisc({ t: "p", v: 0 }); setQ(""); setTn(""); setRf(""); rerender();
    receipt(sale.id);
  };

  const cats = ["", ...new Set(S.items.map((i) => i.cat).filter(Boolean))];
  const cd = (k: keyof typeof cust, v: string) => setCust({ ...cust, [k]: v });
  return (
    <div className="pos">
      <div>
        <input ref={sc} className="sc" placeholder="Scan barcode or search item…" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onScanKey} />
        <div className="chips">{cats.map((c) => <button key={c} className={cf === c ? "on" : ""} onClick={() => setCf(c)}>{c || "All"}</button>)}</div>
        <div className="grid">
          {L.map((i) => (
            <button key={i.id} className="it" onClick={() => add(i.id)}>
              <Thumb i={i} /><b>{i.name}</b><span className="p">{m2(i.price)}</span><br /><small>Stock: {i.stock}</small>
            </button>
          ))}
          {!L.length && <p>No items. Add in Inventory.</p>}
        </div>
      </div>
      <div className="card">
        <h2>Current sale</h2>
        {!shift() && <p style={{ color: "var(--er)" }}>Open your shift in the Shift tab first.</p>}
        {cart.map((l) => (
          <div className="ln" key={l.id}>
            <span>{l.name}<br /><small>{m2(l.price)}{l.op != null && l.op !== l.price ? ` (list ${m2(l.op)})` : ""}</small></span>
            {isSvc(S, l) && <button className="btn g sm" onClick={() => modal(<EditLine id={l.id} />)} title="Edit price / description (Services)">✎</button>}
            <button className="btn g sm" onClick={() => qty(l.id, -1)}>−</button><b>{l.qty}</b><button className="btn g sm" onClick={() => qty(l.id, 1)}>+</button>
            <b style={{ width: 80, textAlign: "right" }}>{m2(l.price * l.qty)}</b>
          </div>
        ))}
        {!cart.length && <p style={{ color: "var(--mu)" }}>Cart is empty</p>}
        <details className="cdn" open={!!(cust.open || cust.n || cust.a || cust.c || cust.t || cust.b)} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; if (o !== !!cust.open) setCust({ ...cust, open: o }); }}>
          <summary>👤 Customer details (optional)</summary>
          <input placeholder="Name / Company" value={cust.n} onChange={(e) => cd("n", e.target.value)} />
          <input placeholder="Address" value={cust.a} onChange={(e) => cd("a", e.target.value)} />
          <input placeholder="Contact No." value={cust.c} onChange={(e) => cd("c", e.target.value)} />
          <input placeholder="TIN" value={cust.t} onChange={(e) => cd("t", e.target.value)} />
          <input placeholder="Business Style" value={cust.b} onChange={(e) => cd("b", e.target.value)} />
        </details>
        <label>Discount</label>
        <div className="row">
          <select value={disc.t} onChange={(e) => setDisc({ ...disc, t: e.target.value as "p" | "m" })}><option value="p">Percent %</option><option value="m">Manual ₱</option></select>
          <input type="number" min={0} value={disc.v} onChange={(e) => setDisc({ ...disc, v: +e.target.value })} />
        </div>
        <p>Subtotal <b style={{ float: "right" }}>{m2(T.sub)}</b><br />Discount <b style={{ float: "right" }}>-{m2(T.d)}</b><br />VAT ({vr(S)}%) <b style={{ float: "right" }}>{m2(vatCalc(S, cart, T.sub, T.total))}</b></p>
        <div className="tot">{m2(T.total)}</div>
        <label>Payment method</label>
        <div className="pm">{["Cash", "GCash", "Bank Transfer", "Credit"].map((p) => <button key={p} className={"btn g " + (pay === p ? "on" : "")} onClick={() => setPay(p)}>{p}</button>)}</div>
        {pay === "Cash" ? (<>
          <label>Cash received</label>
          <input type="number" style={{ width: "100%" }} value={tn} onChange={(e) => setTn(e.target.value)} />
          <div className="kp">{[0, 100, 200, 500, 1000].map((n) => (
            <button key={n} className="btn g sm" onClick={() => setTn(String(n ? (+tn || 0) + n : T.total))}>{n ? "+" + n : "Exact"}</button>
          ))}</div>
          <p>Change: <b>{m2(change)}</b></p>
        </>) : (<>
          <label>{pay === "Credit" ? "Customer name" : "Reference no."}</label>
          <input style={{ width: "100%" }} value={rf} onChange={(e) => setRf(e.target.value)} />
        </>)}
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn g" onClick={clearAll}>Clear</button>
          <button className="btn g" onClick={() => drwOpen(toast)}>💵 Drawer</button>
          <button className="btn ok" style={{ flex: 2, fontSize: 16 }} onClick={charge}>CHARGE</button>
        </div>
      </div>
    </div>
  );
}
