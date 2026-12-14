"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { allRets, day, lineCost, m2, pgStyle, today } from "@/lib/utils";
import { LogoImg } from "../Bits";

type P = "d" | "w" | "m" | "y" | "";
interface Rg { f: string; t: string; c: string; p: P; a: string }
function calcRange(p: P, a: string): { f: string; t: string } {
  const [y, m, d] = a.split("-").map(Number), D = new Date(y, m - 1, d);
  let f = D, t = D;
  if (p === "w") { const w = (D.getDay() + 6) % 7; f = new Date(y, m - 1, d - w); t = new Date(y, m - 1, d - w + 6); }
  else if (p === "m") { f = new Date(y, m - 1, 1); t = new Date(y, m, 0); }
  else if (p === "y") { f = new Date(y, 0, 1); t = new Date(y, 11, 31); }
  return { f: day(f), t: day(t) };
}

export default function ReportsView() {
  const { S } = useApp();
  const [R, setR] = useState<Rg>({ f: today(), t: today(), c: "", p: "d", a: today() });
  const setP = (p: P) => { const a = today(); setR({ ...R, p, a, ...calcRange(p, a) }); };
  const shiftP = (n: number) => {
    const [y, m, d] = R.a.split("-").map(Number);
    const a = day(R.p === "y" ? new Date(y + n, m - 1, 1) : R.p === "m" ? new Date(y, m - 1 + n, 1) : new Date(y, m - 1, d + n * (R.p === "w" ? 7 : 1)));
    setR({ ...R, a, ...calcRange(R.p, a) });
  };

  const AL = S.sales.filter((x) => day(x.t) >= R.f && day(x.t) <= R.t && (!R.c || x.cashier === R.c));
  const L = AL.filter((x) => !x.void), VD = AL.filter((x) => x.void);
  const RT = allRets(S).filter((r) => day(r.t) >= R.f && day(r.t) <= R.t && (!R.c || r.s.cashier === R.c));
  const kf = (t: number) => (R.p === "d" ? String(new Date(t).getHours()).padStart(2, "0") + ":00" : R.p === "y" ? day(t).slice(0, 7) : day(t));

  const by: Record<string, number> = {}, bc: Record<string, number> = {}, ti: Record<string, { q: number; a: number }> = {};
  L.forEach((x) => {
    by[x.pay] = (by[x.pay] || 0) + x.total; bc[x.cn] = (bc[x.cn] || 0) + x.total;
    x.lines.forEach((l) => { const t = ti[l.name] || (ti[l.name] = { q: 0, a: 0 }); t.q += l.qty; t.a += l.qty * l.price; });
  });
  RT.forEach((r) => {
    by[r.pay] = (by[r.pay] || 0) - r.amt; bc[r.s.cn] = (bc[r.s.cn] || 0) - r.amt;
    r.lines.forEach((l) => { const t = ti[l.name] || (ti[l.name] = { q: 0, a: 0 }); t.q -= l.qty; t.a -= l.qty * l.price; });
  });
  const cst = (x: typeof L[number]) => x.lines.reduce((b, l) => b + l.qty * lineCost(S, l), 0);
  type G = { n: number; g: number; x: number; c: number; r: number; v: number; vn: number };
  const Gm: Record<string, G> = {};
  const gk = (k: string) => Gm[k] || (Gm[k] = { n: 0, g: 0, x: 0, c: 0, r: 0, v: 0, vn: 0 });
  L.forEach((x) => { const g = gk(kf(x.t)); g.n++; g.g += x.sub; g.x += x.disc; g.c += cst(x); });
  RT.forEach((r) => { const g = gk(kf(r.t)); g.r += r.amt; if (r.restock) g.c -= r.lines.reduce((a, l) => a + l.qty * lineCost(S, r.s.lines[l.i]), 0); });
  VD.forEach((x) => { const g = gk(kf(x.void!.t)); g.v += x.total; g.vn++; });

  const rcg = RT.reduce((a, r) => a + (r.restock ? r.lines.reduce((b, l) => b + l.qty * lineCost(S, r.s.lines[l.i]), 0) : 0), 0);
  const ret = RT.reduce((a, r) => a + r.amt, 0), vdt = VD.reduce((a, x) => a + x.total, 0);
  const cg = -rcg + L.reduce((a, x) => a + cst(x), 0);
  const gross = L.reduce((a, x) => a + x.sub, 0), d = L.reduce((a, x) => a + x.disc, 0);
  const net = gross - d - ret;
  const tr = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => <tr key={k}><td>{k}</td><td className="r">{m2(v)}</td></tr>);
  const VR = [
    ...VD.map((x) => ({ t: x.void!.t, k: "VOID", inv: x.id, it: x.lines.map((l) => l.name + " ×" + l.qty).join(", "), rs: x.void!.reason, by: x.void!.by, a: x.total })),
    ...RT.map((r) => ({ t: r.t, k: "RETURN", inv: r.s.id + " (" + r.id + ")", it: r.lines.map((l) => l.name + " ×" + l.qty).join(", "), rs: r.reason + (r.restock ? "" : " (not restocked)"), by: r.by, a: r.amt })),
  ].sort((a, b) => a.t - b.t);
  const low = S.items.filter((i) => i.stock <= 3);
  const unit = R.p === "d" ? "Hour" : R.p === "y" ? "Month" : "Date";

  return (
    <div className="card">
      <div className="np row">
        <div><label>From</label><input type="date" value={R.f} onChange={(e) => setR({ ...R, f: e.target.value, p: "" })} /></div>
        <div><label>To</label><input type="date" value={R.t} onChange={(e) => setR({ ...R, t: e.target.value, p: "" })} /></div>
        <div><label>Cashier</label><select value={R.c} onChange={(e) => setR({ ...R, c: e.target.value })}><option value="">All</option>{S.users.map((u) => <option key={u.u} value={u.u}>{u.n}</option>)}</select></div>
      </div>
      <p className="np">
        {([["d", "Daily"], ["w", "Weekly"], ["m", "Monthly"], ["y", "Yearly"]] as [P, string][]).map((x) => <span key={x[0]}><button className={"btn " + (R.p === x[0] ? "" : "g")} onClick={() => setP(x[0])}>{x[1]}</button>{" "}</span>)}
        {R.p && <><button className="btn g" onClick={() => shiftP(-1)}>◀ Previous</button> <button className="btn g" onClick={() => shiftP(1)}>Next ▶</button></>}{" "}
        <button className="btn ok" onClick={() => { pgStyle("L"); window.print(); }}>🖨️ Print report</button>
      </p>
      <div style={{ textAlign: "center" }}>
        <LogoImg h={50} />
        <h2>{S.co.name} – {({ d: "Daily", w: "Weekly", m: "Monthly", y: "Yearly" } as Record<string, string>)[R.p] || "Custom"} Sales Summary Report</h2>
        {R.f === R.t ? R.f : R.f + " to " + R.t}{S.co.showTin && S.co.tin && <><br />TIN/BIR Reg. No.: {S.co.tin}</>}
      </div>
      <div className="k" style={{ margin: "10px 0" }}>
        <div>Transactions<b>{L.length}</b></div><div>Gross sales<b>{m2(gross)}</b></div><div>Discounts<b>{m2(d)}</b></div>
        <div>Returns ({RT.length})<b>{m2(ret)}</b></div><div>Net sales<b>{m2(net)}</b></div><div>Cost of goods<b>{m2(cg)}</b></div>
        <div>Gross profit<b>{m2(net - cg)}</b></div><div>Voided ({VD.length})<b>{m2(vdt)}</b></div>
      </div>
      <h3>Summary by {R.p === "d" ? "hour" : R.p === "y" ? "month" : "day"}</h3>
      <div className="wrap"><table><tbody>
        <tr><th>{unit}</th><th className="r">Trans.</th><th className="r">Gross</th><th className="r">Discounts</th><th className="r">Returns</th><th className="r">Net sales</th><th className="r">Cost</th><th className="r">Profit</th><th className="r">Voids</th></tr>
        {Object.keys(Gm).sort().map((k) => { const g = Gm[k]; return (
          <tr key={k}><td>{k}</td><td className="r">{g.n}</td><td className="r">{m2(g.g)}</td><td className="r">{m2(g.x)}</td><td className="r">{m2(g.r)}</td>
            <td className="r">{m2(g.g - g.x - g.r)}</td><td className="r">{m2(g.c)}</td><td className="r">{m2(g.g - g.x - g.r - g.c)}</td><td className="r">{g.vn ? g.vn + " · " + m2(g.v) : "-"}</td></tr>); })}
        {!Object.keys(Gm).length && <tr><td colSpan={9}>No sales in this period</td></tr>}
        <tr><th>TOTAL</th><th className="r">{L.length}</th><th className="r">{m2(gross)}</th><th className="r">{m2(d)}</th><th className="r">{m2(ret)}</th><th className="r">{m2(net)}</th><th className="r">{m2(cg)}</th><th className="r">{m2(net - cg)}</th><th className="r">{VD.length} · {m2(vdt)}</th></tr>
      </tbody></table></div>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <div><h3>By payment method</h3><table><tbody>{tr(by)}</tbody></table></div>
        <div><h3>By cashier</h3><table><tbody>{tr(bc)}</tbody></table></div>
      </div>
      <h3>Items sold</h3>
      <div className="wrap"><table><tbody>
        <tr><th>Item</th><th className="r">Qty</th><th className="r">Amount</th></tr>
        {Object.entries(ti).sort((a, b) => b[1].a - a[1].a).map(([k, v]) => <tr key={k}><td>{k}</td><td className="r">{v.q}</td><td className="r">{m2(v.a)}</td></tr>)}
      </tbody></table></div>
      <h3>Voids &amp; Returns</h3>
      <div className="wrap"><table><tbody>
        <tr><th>Date</th><th>Type</th><th>Invoice</th><th>Items</th><th>Reason</th><th>By</th><th className="r">Amount</th></tr>
        {VR.map((x, i) => <tr key={i}><td>{new Date(x.t).toLocaleString()}</td><td>{x.k}</td><td>{x.inv}</td><td>{x.it}</td><td>{x.rs}</td><td>{x.by}</td><td className="r">{m2(x.a)}</td></tr>)}
        {!VR.length && <tr><td colSpan={7}>No voids or returns in this period</td></tr>}
      </tbody></table></div>
      <h3>Low stock (3 or less)</h3>
      <p>{low.map((i) => `${i.name} (${i.stock})`).join(", ") || "None"}</p>
      <div style={{ display: "flex", gap: 30, marginTop: 34 }}>
        <div style={{ flex: 1, borderTop: "1px solid #000", paddingTop: 4 }}>Prepared by</div>
        <div style={{ flex: 1, borderTop: "1px solid #000", paddingTop: 4 }}>Checked / Approved by</div>
      </div>
      <p><small>Printed: {new Date().toLocaleString()}</small></p>
    </div>
  );
}
