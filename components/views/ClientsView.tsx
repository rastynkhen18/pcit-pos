"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { day, m2, pgStyle, rtAmt, today } from "@/lib/utils";
import { LogoImg } from "../Bits";
import { useReceipt } from "../Receipt";

type P = "a" | "w" | "m" | "y";

export default function ClientsView() {
  const { S, U, admin, toast } = useApp();
  const { receipt, letter } = useReceipt();
  const [CI, setCI] = useState<{ p: P; a: string; q: string; o: boolean }>({ p: "a", a: today(), q: "", o: false });

  const range = (): [string, string] => {
    const [y, m, d] = CI.a.split("-").map(Number), D = new Date(y, m - 1, d);
    if (CI.p === "w") { const w = (D.getDay() + 6) % 7; return [day(new Date(y, m - 1, d - w)), day(new Date(y, m - 1, d - w + 6))]; }
    if (CI.p === "m") return [day(new Date(y, m - 1, 1)), day(new Date(y, m, 0))];
    if (CI.p === "y") return [day(new Date(y, 0, 1)), day(new Date(y, 11, 31))];
    return ["0000-00-00", "9999-99-99"];
  };
  const label = () => {
    const r = range(), [y, m] = CI.a.split("-").map(Number);
    return CI.p === "w" ? r[0] + " to " + r[1] : CI.p === "m" ? new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" }) : CI.p === "y" ? String(y) : "All dates";
  };
  const setP = (p: P) => setCI({ ...CI, p, a: today() });
  const shiftP = (n: number) => {
    const [y, m, d] = CI.a.split("-").map(Number);
    setCI({ ...CI, a: day(CI.p === "y" ? new Date(y + n, m - 1, 1) : CI.p === "m" ? new Date(y, m - 1 + n, 1) : new Date(y, m - 1, d + n * 7)) });
  };
  const list = () => {
    const r = range(), ql = CI.q.trim().toLowerCase();
    return S.sales.filter((x) => (admin() || x.cashier === U!.u) && day(x.t) >= r[0] && day(x.t) <= r[1]).map((x) => {
      const u = x.cust || {};
      return { id: x.id, d: day(x.t), tm: new Date(x.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), n: u.n || "", a: u.a || "", c: u.c || "",
        it: x.lines.map((l) => l.name + " ×" + l.qty).join("; "), vd: !!x.void, ra: rtAmt(x), orig: x.total, pay: x.pay,
        ref: x.ref && x.pay !== "Cash" && x.pay !== "Credit" ? x.ref : "", tot: x.void ? 0 : x.total - rtAmt(x) };
    }).filter((x) => (!CI.o || x.n) && (!ql || [x.d, x.id, x.n, x.a, x.c, x.it, x.pay, x.ref].join(" ").toLowerCase().includes(ql)))
      .sort((a, b) => b.id.localeCompare(a.id));
  };
  const L = list();
  const csv = () => {
    const q = (v: unknown) => '"' + String(v).replace(/"/g, '""') + '"';
    const rows = [["Date Purchased", "Invoice No.", "Client Name", "Address", "Contact No.", "Item Purchased", "Mode of Payment", "Total", "Status"]]
      .concat(L.map((x) => [x.d, x.id, x.n, x.a, x.c, x.it, x.pay, String(x.tot), x.vd ? "VOID" : x.ra ? "Returned " + x.ra : ""]));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\r\n")], { type: "text/csv" }));
    a.download = "client-information-" + today() + ".csv"; a.click(); toast("CSV exported");
  };
  const dash = <small>—</small>;
  return (
    <div className="card">
      <h2>👤 Client Information</h2>
      <p className="np" style={{ margin: "0 0 8px" }}><small>Recorded automatically from every sale. Client details come from the customer fields in POS or typed on the receipt.</small></p>
      <div className="np row"><div style={{ flex: 3 }}><label>Search (name, invoice, address, contact, item, payment, date)</label>
        <input style={{ width: "100%" }} placeholder="Search…" value={CI.q} onChange={(e) => setCI({ ...CI, q: e.target.value })} /></div></div>
      <p className="np">
        {([["a", "All"], ["w", "Weekly"], ["m", "Monthly"], ["y", "Yearly"]] as [P, string][]).map((x) => <span key={x[0]}><button className={"btn " + (CI.p === x[0] ? "" : "g")} onClick={() => setP(x[0])}>{x[1]}</button>{" "}</span>)}
        {CI.p !== "a" && <><button className="btn g" onClick={() => shiftP(-1)}>◀ Previous</button> <button className="btn g" onClick={() => shiftP(1)}>Next ▶</button></>}{" "}
        <label style={{ display: "inline", color: "var(--tx)", marginLeft: 6 }}><input type="checkbox" checked={CI.o} onChange={(e) => setCI({ ...CI, o: e.target.checked })} /> Named clients only</label>{" "}
        <button className="btn g" onClick={csv}>⬇ Export CSV</button>{" "}
        <button className="btn ok" onClick={() => { pgStyle("L"); window.print(); }}>🖨️ Print</button>
      </p>
      <div style={{ textAlign: "center" }}>
        <LogoImg h={50} />
        <h3 style={{ margin: "4px 0" }}>{S.co.name} – Client Information{CI.p === "w" ? " (Weekly)" : CI.p === "m" ? " (Monthly)" : CI.p === "y" ? " (Yearly)" : ""}</h3>
        <b>{label()}</b> · <span>{L.length} record(s) · {m2(L.reduce((a, x) => a + x.tot, 0))}</span>
      </div>
      <div className="wrap" style={{ marginTop: 8 }}><table><tbody>
        <tr><th>Date Purchased</th><th>Invoice No.</th><th>Client Name</th><th>Address</th><th>Contact No.</th><th>Item Purchased</th><th>Mode of Payment</th><th className="r">Total</th><th className="np"></th></tr>
        {L.map((x) => (
          <tr key={x.id}>
            <td>{x.d}<br /><small>{x.tm}</small></td><td>{x.id}</td><td>{x.n ? <b>{x.n}</b> : dash}</td><td>{x.a || dash}</td><td>{x.c || dash}</td>
            <td>{x.it.split("; ").map((t, i) => <span key={i}>{i > 0 && <br />}{t}</span>)}</td>
            <td>{x.pay}{x.ref && <><br /><small>Ref: {x.ref}</small></>}</td>
            <td className="r">{x.vd ? <><b style={{ color: "var(--er)" }}>VOID</b><br /><small>{m2(x.orig)}</small></> : <>{m2(x.tot)}{x.ra ? <><br /><small>after return {m2(x.ra)}</small></> : null}</>}</td>
            <td className="np"><button className="btn g sm" onClick={() => receipt(x.id)}>Receipt</button> <button className="btn g sm" onClick={() => letter(x.id)}>Letter</button></td>
          </tr>
        ))}
        {!L.length && <tr><td colSpan={9}>No records found</td></tr>}
      </tbody></table></div>
    </div>
  );
}
