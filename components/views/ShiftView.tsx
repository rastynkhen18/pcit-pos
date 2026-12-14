"use client";
import { useState } from "react";
import { snap, useApp } from "@/lib/store";
import { allRets, m2 } from "@/lib/utils";
import type { Shift } from "@/lib/types";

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
    rerender();
  };
  const end = async () => {
    if (!s) return; const v = +cc; if (isNaN(v) || cc === "") return toast("Enter counted cash");
    s.end = Date.now(); s.cc = v; snap(S);
    if (!(await save())) { await refresh(); return; }
    rerender(); toast("Shift closed");
  };
  const m = s ? shSum(S, s) : null;
  return (
    <>
      <div className="card">
        <h2>Shift</h2>
        {s && m ? (<>
          <p>Opened {new Date(s.start).toLocaleString()} · Opening cash {m2(s.oc)}</p>
          <div className="k"><div>Sales<b>{m.n}</b></div><div>Total<b>{m2(m.total)}</b></div><div>Discounts<b>{m2(m.disc)}</b></div><div>Expected cash<b>{m2(m.exp)}</b></div></div>
          <p>{Object.entries(m.by).map(([k, v]) => k + ": " + m2(v)).join(" · ")}</p>
          <label>End of sales – counted cash in drawer</label>
          <div className="row"><input type="number" value={cc} onChange={(e) => setCc(e.target.value)} /><button className="btn r" onClick={end}>End shift</button></div>
        </>) : (<>
          <label>Before sales – opening cash (cash fund)</label>
          <div className="row"><input type="number" value={oc} onChange={(e) => setOc(e.target.value)} /><button className="btn ok" onClick={open}>Start shift</button></div>
        </>)}
      </div>
      <div className="card wrap"><h3>Recent shifts</h3><table><tbody>
        <tr><th>#</th><th>Cashier</th><th>Start</th><th>End</th><th className="r">Sales</th><th className="r">Expected</th><th className="r">Counted</th><th className="r">Variance</th></tr>
        {mine.map((x) => { const mm = shSum(S, x); return (
          <tr key={x.id}><td>{x.id}</td><td>{x.cn}</td><td>{new Date(x.start).toLocaleString()}</td><td>{x.end ? new Date(x.end).toLocaleString() : "open"}</td>
            <td className="r">{m2(mm.total)}</td><td className="r">{m2(mm.exp)}</td><td className="r">{x.end ? m2(x.cc!) : "-"}</td><td className="r">{x.end ? m2(x.cc! - mm.exp) : "-"}</td></tr>
        ); })}
      </tbody></table></div>
    </>
  );
}
