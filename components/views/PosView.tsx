"use client";
import { useEffect, useRef, useState } from "react";
import { emptyCust, snap, useApp } from "@/lib/store";
import { drawerConnected, drwOpen } from "@/lib/drawer";
import { m2, uniqueId, vatCalc, vr } from "@/lib/utils";
import type { Line } from "@/lib/types";
import { processPosSale } from "@/lib/supabase/repository";
import { LogoImg } from "../Bits";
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
  const { S, U, cart, setCart, cust, setCust, disc, setDisc, pay, setPay, shift, setV, save, adoptStore, rerender, toast, modal } = useApp();
  const { receipt } = useReceipt();
  const [q, setQ] = useState(""), [tn, setTn] = useState(""), [rf, setRf] = useState("");
  const [selectedLine, setSelectedLine] = useState<number>(0);
  const [customerOpen, setCustomerOpen] = useState(false);
  const sc = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!matchMedia("(pointer:coarse)").matches) sc.current?.focus(); }, []);

  const sub = cart.reduce((a, l) => a + l.price * l.qty, 0);
  let d = disc.t === "p" ? (sub * Math.min(Math.max(disc.v, 0), 100)) / 100 : Math.min(Math.max(disc.v, 0), sub);
  d = Math.round(d * 100) / 100;
  const T = { sub, d, total: Math.round((sub - d) * 100) / 100 };
  const PM_DEFAULT = ["Cash", "GCash", "Bank Transfer", "Credit"];
  const paymentMethods = S.co.pm?.length ? S.co.pm.map((method) => method.n) : PM_DEFAULT;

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
  const charge = async (override?: { method?: string; paid?: number; reference?: string }) => {
    const sh = shift();
    if (!sh) return toast("Open your shift first (Shift tab)");
    if (!cart.length) return toast("Cart is empty");
    const method = override?.method || pay;
    const tnum = override?.paid ?? (+tn || 0);
    const ref = override?.reference ?? (rf || (method === "Credit" ? cust.n : ""));
    if (method === "Cash" && tnum < T.total) return toast("Cash received is less than total");
    if (method === "Credit" && !ref.trim()) return toast("Enter customer name for Credit");
    const methodType = S.co.pm?.find((item) => item.n === method)?.t || (method === "Cash" ? "cash" : method === "Credit" ? "credit" : "ref");
    if (methodType === "ref" && !ref.trim()) return toast("Enter reference number");
    const cu = { n: cust.n.trim(), a: cust.a.trim(), c: cust.c.trim(), t: cust.t.trim(), b: cust.b.trim() };
    const receiptNumber = uniqueId("S");
    let updated: typeof S;
    try {
      updated = await processPosSale({
        store: S, cashier: U!, shift: sh, receiptNumber, customer: cu, lines: cart.map((line) => ({ ...line })),
        discountType: disc.t === "p" ? "percent" : "fixed",
        discountInput: disc.t === "p" ? Math.min(Math.max(disc.v, 0), 100) : T.d,
        paymentMethod: method, paymentReference: ref, amountPaid: method === "Cash" ? tnum : T.total,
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

  const cd = (k: keyof typeof cust, v: string) => setCust({ ...cust, [k]: v });
  const clearAll = () => { setCart([]); setCust(emptyCust()); setSelectedLine(0); setDisc({ t: "p", v: 0 }); setTn(""); setRf(""); };
  const removeSelected = () => {
    if (!selectedLine) return toast("Tap an item row first");
    setCart(cart.filter((line) => line.id !== selectedLine));
    setSelectedLine(0);
  };
  const changeSelectedQty = () => {
    const line = cart.find((item) => item.id === selectedLine);
    if (!line) return toast("Tap an item row first");
    const next = window.prompt(`Quantity for ${line.name}`, String(line.qty));
    if (next === null) return;
    const value = Math.floor(Number(next));
    if (!(value >= 0)) return toast("Enter a valid quantity");
    if (value === 0) { setCart(cart.filter((item) => item.id !== line.id)); setSelectedLine(0); return; }
    const stock = S.items.find((item) => item.id === line.id)?.stock ?? value;
    if (value > stock) return toast(`Stock limit: ${stock}`);
    setCart(cart.map((item) => item.id === line.id ? { ...item, qty: value } : item));
  };
  const setPercentDiscount = () => {
    const next = window.prompt("Discount percent", disc.t === "p" ? String(disc.v) : "0");
    if (next === null) return;
    const value = Number(next);
    if (!(value >= 0 && value <= 100)) return toast("Enter a discount from 0 to 100");
    setDisc({ t: "p", v: Math.min(Math.max(value, 0), 100) });
  };
  const setFixedDiscount = () => {
    const next = window.prompt("Discount amount", disc.t === "m" ? String(disc.v) : "0");
    if (next === null) return;
    const value = Number(next);
    if (!(value >= 0)) return toast("Enter a valid amount");
    setDisc({ t: "m", v: Math.min(value, T.sub) });
  };
  const initials = (name: string) => (name.trim().charAt(0) || "W").toUpperCase();
  const itemCode = (id: number) => S.items.find((item) => item.id === id)?.code || "";
  const reprint = () => {
    const latest = [...S.sales].reverse().find((sale) => !sale.void);
    if (!latest) return toast("No completed sale to reprint");
    receipt(latest.id);
  };
  const payNow = async () => {
    const method = window.prompt(`Payment method: ${paymentMethods.join(", ")}`, pay);
    if (!method) return;
    const normalized = method.trim();
    if (!paymentMethods.includes(normalized)) return toast("Choose a valid payment method");
    setPay(normalized);
    const configuredType = S.co.pm?.find((item) => item.n === normalized)?.t;
    const type = configuredType || (normalized === "Cash" ? "cash" : normalized === "Credit" ? "credit" : "ref");
    if (type === "cash") {
      const cash = window.prompt("Cash received", String(T.total));
      if (cash === null) return;
      const paid = Number(cash);
      if (!(paid >= 0)) return toast("Enter a valid amount");
      setTn(String(paid));
      await charge({ method: normalized, paid });
      return;
    }
    if (type === "credit") {
      const reference = window.prompt("Customer name", cust.n);
      if (reference === null) return;
      setRf(reference);
      await charge({ method: normalized, reference });
      return;
    }
    if (type === "refopt") {
      await charge({ method: normalized, reference: "" });
      return;
    }
    const reference = window.prompt("Reference number");
    if (reference === null) return;
    setRf(reference);
    await charge({ method: normalized, reference });
  };
  const n = cart.reduce((sum, line) => sum + line.qty, 0);
  const documentNumber = `S${String(S.sid).padStart(6, "0")}`;

  return (
    <div className="xp">
      <div className="xp-top">
        <div className="xp-brand">
          {S.co.logo ? <LogoImg h={54} /> : null}
          <div><b>{S.co.name}</b><small>POINT OF SALE</small></div>
        </div>
        <div className="xp-tot"><small>TOTAL</small><div className="xp-amt">{m2(T.total)}</div><div className="xp-sub">Subtotal {m2(T.sub)} · Discount -{m2(T.d)} · VAT {m2(vatCalc(S, cart, T.sub, T.total))}</div></div>
      </div>
      <div className="xp-info">
        <div><small>DOCUMENT</small><b className="xp-doc">{documentNumber}</b></div>
        <div><small>CASHIER</small><span className="av">{initials(U?.n || "")}</span><b>{U?.n}</b></div>
        <div><small>CUSTOMER</small><span className="av">{initials(cust.n || "")}</span><b>{cust.n || "Walk-in customer"}</b></div>
        <div><small>PAYMENT</small><b>{pay}</b></div>
        <div><small>SHIFT</small><b style={{ color: shift() ? "#15803d" : "#c0392b" }}>{shift() ? "Open" : "Not open"}</b></div>
      </div>
      <div className="xp-main">
        <div className="xp-left">
          <input ref={sc} className="sc xp-sc" placeholder="Scan barcode or type item name, then press Enter…" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onScanKey} />
          {customerOpen && (
            <details className="cdn" open onToggle={(e) => setCustomerOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary>👤 Customer details (optional)</summary>
              <input placeholder="Name / Company" value={cust.n} onChange={(e) => cd("n", e.target.value)} />
              <input placeholder="Address" value={cust.a} onChange={(e) => cd("a", e.target.value)} />
              <input placeholder="Contact No." value={cust.c} onChange={(e) => cd("c", e.target.value)} />
              <input placeholder="TIN" value={cust.t} onChange={(e) => cd("t", e.target.value)} />
              <input placeholder="Business Style" value={cust.b} onChange={(e) => cd("b", e.target.value)} />
            </details>
          )}
          <div className="xp-tbl">
            <table>
              <thead><tr><th>ITEM ID</th><th>DESCRIPTION</th><th style={{ textAlign: "center" }}>QUANTITY</th><th className="r">PRICE</th><th>TAX</th><th className="r">TOTAL</th><th /></tr></thead>
              <tbody>{cart.map((line) => (
                <tr key={line.id} data-id={line.id} className={selectedLine === line.id ? "sel" : ""} onClick={() => setSelectedLine(selectedLine === line.id ? 0 : line.id)}>
                  <td>{itemCode(line.id)}</td>
                  <td>{line.name}{line.op != null && line.op !== line.price ? <><br /><small>list {m2(line.op)}</small></> : null}</td>
                  <td style={{ whiteSpace: "nowrap", textAlign: "center" }}>
                    <button className="btn g sm" onClick={(e) => { e.stopPropagation(); qty(line.id, -1); }}>−</button>{" "}<b>{line.qty}</b>{" "}
                    <button className="btn g sm" onClick={(e) => { e.stopPropagation(); qty(line.id, 1); }}>+</button>
                  </td>
                  <td className="r">{m2(line.price)}</td><td>{line.tx || "T"}</td><td className="r"><b>{m2(line.price * line.qty)}</b></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {isSvc(S, line) && <button className="btn g sm" onClick={(e) => { e.stopPropagation(); modal(<EditLine id={line.id} />); }} title="Edit service">✎</button>}
                    {" "}<button className="btn r sm" onClick={(e) => { e.stopPropagation(); setCart(cart.filter((item) => item.id !== line.id)); if (selectedLine === line.id) setSelectedLine(0); }} title="Remove item">✕</button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
            {!cart.length && <div className="xp-vac"><div style={{ fontSize: 46 }}>📷</div><b>Ready to scan</b><small>Scanned items will appear here</small></div>}
          </div>
        </div>
        <div className="xp-tiles">
          <button className="xp-t" onClick={clearAll} title="New Sale"><em>F1</em><span>🆕</span>New Sale</button>
          <button className="xp-t go" onClick={payNow} title="Pay"><em>F2</em><span>🛒</span>Pay</button>
          <button className="xp-t" onClick={reprint} title="Reprint Receipt"><em>F3</em><span>🖨️</span>Reprint Receipt</button>
          <button className="xp-t" onClick={removeSelected} title="Delete Item"><em>F4</em><span>🗑️</span>Delete Item</button>
          <button className="xp-t" onClick={() => setCustomerOpen((open) => !open)} title="Set Customer"><em>F5</em><span>👤</span>Set Customer</button>
          <button className="xp-t" onClick={changeSelectedQty} title="Change Qty"><em>F6</em><span>🔢</span>Change Qty</button>
          <button className="xp-t" onClick={() => setPay("Credit")} title="Credit Sale"><em>F7</em><span>💳</span>Credit Sale</button>
          <button className="xp-t" onClick={setPercentDiscount} title="Discount Percent"><em>F8</em><span>%</span>Discount %</button>
          <button className="xp-t" onClick={setFixedDiscount} title="Discount Amount"><em>F9</em><span>₱</span>Discount Amount</button>
          <button className="xp-t" onClick={() => sc.current?.focus()} title="Browse Items"><em>F10</em><span>▦</span>Browse Items</button>
          <button className="xp-t" onClick={() => drwOpen(toast)} title="Open Drawer"><em>F11</em><span>💵</span>Open Drawer</button>
          <button className="xp-t" onClick={() => setV("shift")} title="Shift"><em>F12</em><span>⏱</span>Shift</button>
        </div>
      </div>
      <div className="xp-bar">
        <div>Prices include VAT ({vr(S)}%)<br />Item count : {n}</div>
        <div style={{ textAlign: "right" }}><span>{new Date().toLocaleTimeString()}</span><br />User : {U?.n} ({U?.r})</div>
      </div>
    </div>
  );
}
