"use client";
import { useApp } from "@/lib/store";
import { m2, rtAmt } from "@/lib/utils";
import { useReceipt } from "../Receipt";
import { ReturnModal, VoidModal } from "../VoidReturn";

export default function SalesView() {
  const { S, U, admin, modal, toast } = useApp();
  const { receipt, letter } = useReceipt();
  const L = S.sales.filter((x) => admin() || x.cashier === U!.u).slice(-100).reverse();
  return (
    <div className="card wrap">
      <h2>Sales history (latest 100)</h2>
      <table><tbody>
        <tr><th>No.</th><th>Date</th><th>Cashier</th><th>Method</th><th>Status</th><th className="r">Total</th><th></th></tr>
        {L.map((x) => { const ra = rtAmt(x); return (
          <tr key={x.id} style={{ opacity: x.void ? 0.6 : undefined }}>
            <td>{x.id}</td><td>{new Date(x.t).toLocaleString()}</td><td>{x.cn}</td><td>{x.pay}</td>
            <td>{x.void ? <><b style={{ color: "var(--er)" }}>VOID</b><br /><small>{x.void.reason}</small></> : ra ? <b style={{ color: "var(--er)" }}>Returned {m2(ra)}</b> : <small>—</small>}</td>
            <td className="r" style={{ textDecoration: x.void ? "line-through" : undefined }}>{m2(x.total)}</td>
            <td style={{ whiteSpace: "nowrap" }}>
              <button className="btn g sm" onClick={() => receipt(x.id)}>Receipt</button> <button className="btn g sm" onClick={() => letter(x.id)}>Letter</button>
              {!x.void && <> <button className="btn g sm" onClick={() => modal(<ReturnModal id={x.id} />)}>↩️ Return</button>{" "}
                <button className="btn r sm" onClick={() => { if (x.void) return; if ((x.rets || []).length) return toast("This sale already has returns - it cannot be voided"); modal(<VoidModal id={x.id} />); }}>⛔ Void</button></>}
            </td>
          </tr>); })}
        {!L.length && <tr><td colSpan={7}>No sales yet</td></tr>}
      </tbody></table>
    </div>
  );
}
