"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { day, m2, pgStyle, rtAmt, today } from "@/lib/utils";
import { useReceipt } from "../Receipt";
import { ReturnModal, VoidModal } from "../VoidReturn";

export default function SalesView() {
  const { S, U, admin, modal, toast } = useApp();
  const { receipt, letter } = useReceipt();
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [payment, setPayment] = useState("");
  const [cashier, setCashier] = useState("");
  const [query, setQuery] = useState("");
  const mine = S.sales.filter((x) => admin() || x.cashier === U!.u);
  const q = query.trim().toLowerCase();
  const L = mine.filter((x) => {
    const saleDay = day(x.t);
    if (from && saleDay < from) return false;
    if (to && saleDay > to) return false;
    if (payment && x.pay !== payment) return false;
    if (cashier && x.cashier !== cashier) return false;
    if (type === "void" && !x.void) return false;
    if (type === "ret" && (!rtAmt(x) || x.void)) return false;
    if (type === "ok" && x.void) return false;
    if (q && ![x.id, (x.cust || {}).n || "", x.ref || "", ...x.lines.map((line) => line.name + " " + (line.sn || ""))].join(" ").toLowerCase().includes(q)) return false;
    return true;
  }).slice().reverse();
  const ok = L.filter((x) => !x.void);
  const voided = L.filter((x) => x.void);
  const gross = ok.reduce((sum, x) => sum + x.total, 0);
  const returns = ok.reduce((sum, x) => sum + rtAmt(x), 0);
  const payments = [...new Set(mine.map((x) => x.pay))];
  const cashiers = [...new Map(mine.map((x) => [x.cashier, x.cn])).entries()];

  const setPeriod = (period: "d" | "w" | "m" | "a") => {
    const now = new Date();
    if (period === "a") { setFrom(""); setTo(""); return; }
    setTo(today());
    if (period === "d") setFrom(today());
    if (period === "w") {
      const start = new Date(now);
      start.setDate(start.getDate() - (start.getDay() + 6) % 7);
      setFrom(day(start));
    }
    if (period === "m") setFrom(day(new Date(now.getFullYear(), now.getMonth(), 1)));
  };
  const clearFilters = () => { setType(""); setFrom(""); setTo(""); setPayment(""); setCashier(""); setQuery(""); };
  const exportCsv = () => {
    const quote = (value: unknown) => {
      let text = String(value ?? "");
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const rows = [["No.", "Date", "Cashier", "Method", "Status", "Total", "Returned", "Void reason"]].concat(
      L.map((x) => [x.id, new Date(x.t).toLocaleString(), x.cn, x.pay, x.void ? "VOID" : rtAmt(x) ? "Returned" : "Completed",
        x.total.toFixed(2), (x.void ? 0 : rtAmt(x)).toFixed(2), x.void?.reason || ""]),
    );
    const csv = rows.map((row) => row.map(quote).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    link.download = "sales-" + today() + ".csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <>
      <div className="card np">
        <h2>Filter</h2>
        <p>
          {[["", "All records"], ["ok", "Sales only"], ["void", "Voided"], ["ret", "Returned"]].map(([value, label]) =>
            <button key={value} className={`btn ${type === value ? "" : "g"}`} onClick={() => setType(value)}>{label}</button>)}
        </p>
        <p>
          <button className="btn g sm" onClick={() => setPeriod("d")}>Today</button>{" "}
          <button className="btn g sm" onClick={() => setPeriod("w")}>This week</button>{" "}
          <button className="btn g sm" onClick={() => setPeriod("m")}>This month</button>{" "}
          <button className="btn g sm" onClick={() => setPeriod("a")}>All dates</button>
        </p>
        <div className="row">
          <div><label>From</label><input type="date" style={{ width: "100%" }} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label>To</label><input type="date" style={{ width: "100%" }} value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <div><label>Payment method</label><select style={{ width: "100%" }} value={payment} onChange={(e) => setPayment(e.target.value)}><option value="">All methods</option>{payments.map((value) => <option key={value}>{value}</option>)}</select></div>
          {admin() && <div><label>Cashier</label><select style={{ width: "100%" }} value={cashier} onChange={(e) => setCashier(e.target.value)}><option value="">All cashiers</option>{cashiers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div>}
          <div><label>Search invoice, client or item (press Enter)</label><input style={{ width: "100%" }} value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        </div>
        <p><button className="btn g sm" onClick={clearFilters}>Clear filters</button> <button className="btn g sm" onClick={exportCsv}>⬇ Export CSV</button> <button className="btn ok sm" onClick={() => { pgStyle("L"); window.print(); }}>🖨️ Print list</button></p>
      </div>
      <div className="card wrap">
        <h2>Sales history ({L.length})</h2>
        <p><b>Sales:</b> {m2(gross)} ({ok.length}) · <b>Returns:</b> {m2(returns)} · <b>Net:</b> {m2(gross - returns)} · <b>Voided:</b> {m2(voided.reduce((sum, x) => sum + x.total, 0))} ({voided.length})</p>
        <table><tbody>
          <tr><th>No.</th><th>Date</th><th>Cashier</th><th>Method</th><th>Status</th><th className="r">Total</th><th className="np"></th></tr>
          {L.map((x) => { const ra = rtAmt(x); return (
            <tr key={x.id} style={{ opacity: x.void ? 0.6 : undefined }}>
              <td>{x.id}</td><td>{new Date(x.t).toLocaleString()}</td><td>{x.cn}</td><td>{x.pay}</td>
              <td>{x.void ? <><b style={{ color: "var(--er)" }}>VOID</b><br /><small>{x.void.reason}</small></> : ra ? <b style={{ color: "var(--er)" }}>Returned {m2(ra)}</b> : "Completed"}</td>
              <td className="r" style={{ textDecoration: x.void ? "line-through" : undefined }}>{m2(x.total)}</td>
              <td className="np" style={{ whiteSpace: "nowrap" }}>
                <button className="btn g sm" onClick={() => receipt(x.id)}>Receipt</button> <button className="btn g sm" onClick={() => letter(x.id)}>Letter</button>
                {!x.void && <> <button className="btn g sm" onClick={() => modal(<ReturnModal id={x.id} />)}>↩️ Return</button>{" "}
                  <button className="btn r sm" onClick={() => { if ((x.rets || []).length) return toast("This sale already has returns - it cannot be voided"); modal(<VoidModal id={x.id} />); }}>⛔ Void</button></>}
              </td>
            </tr>); })}
          {!L.length && <tr><td colSpan={7}>No records match these filters.</td></tr>}
        </tbody></table>
      </div>
    </>
  );
}
