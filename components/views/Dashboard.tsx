"use client";
import { useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { EXC, allRets, day, m2, rtAmt, today, uniqueId } from "@/lib/utils";
import { useReceipt } from "../Receipt";

interface TX { t: number; k: "Sale" | "Expense" | "Return" | "Void"; id: string; sid?: string; d: string; w: string; a: number }
const ICON = { Sale: "🟢 Sale", Expense: "🔴 Expense", Return: "↩️ Return", Void: "⛔ Void" };

export default function Dashboard() {
  const { S, U, save, refresh, rerender, toast } = useApp();
  const { receipt } = useReceipt();
  const [xd, setXd] = useState({ d: "", c: "Supplies", s: "", a: "" });
  const [xe, setXe] = useState<string | null>(null);
  const [TH, setTH] = useState({ k: "all", f: "", t: "" });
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
    if (!confirm("Delete this expense?")) return;
    if (xe === id) reset();
    S.exp = S.exp.filter((x) => x.id !== id);
    if (!(await save())) { await refresh(); return; }
    rerender();
  };

  return (
    <>
      <div className="k">
        <div>Today’s sales<b>{m2(ts)}</b></div><div>Today’s expenses<b>{m2(te)}</b></div><div>Today’s net<b>{m2(ts - te)}</b></div>
        <div>Transactions<b>{L.length}</b></div><div>Items in stock<b>{S.items.reduce((a, i) => a + i.stock, 0)}</b></div>
        <div>Low stock<b>{S.items.filter((i) => i.stock <= 3).length}</b></div>
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <h2>Last 7 days</h2>
        <div className="bars" style={{ marginBottom: 22 }}>
          {D.map((x) => <div key={x[0]} style={{ height: (x[1] / mx) * 100 + "%" }} title={m2(x[1])}><small>{x[0]}</small></div>)}
        </div>
      </div>

      <div className="card" ref={formRef} style={xe ? { outline: "2px solid var(--ac)" } : undefined}>
        <h2>💸 Expenses{xe ? " – editing " + xe : ""}</h2>
        <div className="row">
          <div><label>Date</label><input type="date" value={xd.d || t} onChange={(e) => setXd({ ...xd, d: e.target.value })} /></div>
          <div><label>Category</label><select style={{ width: "100%" }} value={xd.c} onChange={(e) => setXd({ ...xd, c: e.target.value })}>{EXC.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div style={{ flex: 2 }}><label>Description</label><input style={{ width: "100%" }} placeholder="e.g. Electric bill" value={xd.s} onChange={(e) => setXd({ ...xd, s: e.target.value })} /></div>
          <div><label>Amount ₱</label><input type="number" min={0} step="0.01" style={{ width: "100%" }} value={xd.a} onChange={(e) => setXd({ ...xd, a: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addExp()} /></div>
          <div style={{ flex: "0 0 auto" }}>
            <button className="btn" onClick={addExp}>{xe ? "Save changes" : "Add expense"}</button>
            {xe && <> <button className="btn g" onClick={() => reset()}>Cancel</button></>}
          </div>
        </div>
        <p style={{ margin: "10px 0 0" }}>Today: <b>{m2(te)}</b> · This month: <b>{m2(es(mo))}</b>
          {bycat.length > 0 && <><br /><small>{bycat.map((x) => x[0] + " " + m2(x[1])).join(" · ")}</small></>}</p>
      </div>

      <div className="card">
        <h2>🧾 Transaction History</h2>
        <div className="row">
          <div><label>Type</label>
            <select style={{ width: "100%" }} value={TH.k} onChange={(e) => setTH({ ...TH, k: e.target.value })}>
              {[["all", "All"], ["Sale", "Sales"], ["Expense", "Expenses"], ["Return", "Returns"], ["Void", "Voids"]].map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}
            </select></div>
          <div><label>From</label><input type="date" value={TH.f} onChange={(e) => setTH({ ...TH, f: e.target.value })} /></div>
          <div><label>To</label><input type="date" value={TH.t} onChange={(e) => setTH({ ...TH, t: e.target.value })} /></div>
          <div style={{ flex: "0 0 auto" }}><button className="btn g" onClick={() => setTH({ k: "all", f: "", t: "" })}>Reset</button></div>
        </div>
        <div className="k" style={{ margin: "10px 0" }}>
          <div>Money in (sales)<b style={{ color: "var(--ok)" }}>{m2(inc)}</b></div>
          <div>Money out (expenses &amp; returns)<b style={{ color: "var(--er)" }}>{m2(exo)}</b></div>
          <div>Net<b>{m2(inc - exo)}</b></div><div>Records<b>{TXall.length}</b></div>
        </div>
        <div className="wrap"><table><tbody>
          <tr><th>Date &amp; time</th><th>Type</th><th>Ref. No.</th><th>Details</th><th>By</th><th className="r">Amount</th><th></th></tr>
          {TXall.slice(0, 100).map((x) => (
            <tr key={x.k + x.id}>
              <td>{new Date(x.t).toLocaleString()}</td><td>{ICON[x.k]}</td><td>{x.id}</td><td>{x.d}</td><td>{x.w}</td>
              <td className="r" style={{ color: `var(--${x.a < 0 ? "er" : "ok"})` }}>{x.a < 0 ? "-" : ""}{m2(Math.abs(x.a))}</td>
              <td>{x.k !== "Expense"
                ? <button className="btn g sm" onClick={() => receipt(x.sid || x.id)}>Receipt</button>
                : <><button className="btn g sm" onClick={() => editExp(x.id)}>Edit</button> <button className="btn r sm" onClick={() => delExp(x.id)}>Delete</button></>}</td>
            </tr>
          ))}
          {!TXall.length && <tr><td colSpan={7}>No transactions found</td></tr>}
        </tbody></table>
        {TXall.length > 100 && <small>Showing latest 100 of {TXall.length} – narrow the dates to see others.</small>}</div>
      </div>

      <div className="card wrap"><h2>Recent sales</h2><table><tbody>
        {S.sales.slice(-6).reverse().map((x) => (
          <tr key={x.id}><td>{x.id}</td><td>{new Date(x.t).toLocaleTimeString()}</td><td>{x.cn}</td>
            <td>{x.pay}{x.void ? " ⛔ VOID" : rtAmt(x) ? " ↩️" : ""}</td><td className="r">{m2(x.total)}</td></tr>
        ))}
        {!S.sales.length && <tr><td>No sales yet</td></tr>}
      </tbody></table></div>
    </>
  );
}
