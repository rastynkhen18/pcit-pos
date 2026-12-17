"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { m2, today } from "@/lib/utils";
import type { Supplier } from "@/lib/types";

const blank = (): Supplier => ({ id: 0, n: "", cp: "", ph: "", em: "", ad: "", tin: "", pr: "", terms: "", bank: "", lead: "", nt: "", st: "Active" });

export default function SuppliersView() {
  const { S, save, rerender, toast } = useApp();
  const suppliers = S.sup || [], deliveries = S.dlv || [];
  const [edit, setEdit] = useState<number | null>(null);
  const [form, setForm] = useState<Supplier>(blank());
  const [q, setQ] = useState("");
  const set = <K extends keyof Supplier>(k: K, v: Supplier[K]) => setForm((old) => ({ ...old, [k]: v }));
  const reset = () => { setEdit(null); setForm(blank()); };
  const due = (id: number) => deliveries.filter((d) => d.s === id && !d.paid).reduce((sum, d) => sum + d.qty * d.cost, 0);
  const saveSupplier = async () => {
    if (!form.n.trim()) return toast("Enter the supplier name");
    if (suppliers.some((x) => x.id !== edit && x.n.trim().toLowerCase() === form.n.trim().toLowerCase())) return toast("Supplier already listed");
    if (edit) Object.assign(suppliers.find((x) => x.id === edit)!, form);
    else suppliers.push({ ...form, id: Date.now(), n: form.n.trim() });
    S.sup = suppliers;
    if (!(await save())) return;
    reset(); rerender(); toast("Supplier saved");
  };
  const removeSupplier = async (supplier: Supplier) => {
    if (deliveries.some((d) => d.s === supplier.id)) return toast("Supplier has delivery records. Set it to Inactive instead.");
    if (!confirm("Delete this supplier?")) return;
    S.sup = suppliers.filter((x) => x.id !== supplier.id);
    S.items.forEach((item) => { if (item.sup === supplier.id) delete item.sup; });
    if (!(await save())) return;
    reset(); rerender();
  };
  const [sid, setSid] = useState<number>(0), [itemId, setItemId] = useState<number>(0);
  const [qty, setQty] = useState(""), [cost, setCost] = useState(""), [date, setDate] = useState(today()), [ref, setRef] = useState("");
  const [paid, setPaid] = useState(true), [dueDate, setDueDate] = useState("");
  const receive = async () => {
    const supplier = suppliers.find((x) => x.id === sid), item = S.items.find((x) => x.id === itemId);
    const qn = Number(qty), unitCost = Number(cost);
    if (!supplier || !item) return toast("Select a supplier and an item");
    if (!(qn > 0) || cost === "" || !(unitCost >= 0)) return toast("Enter quantity and unit cost");
    deliveries.push({ id: Date.now(), s: supplier.id, i: item.id, name: item.name, qty: qn, cost: unitCost, date, ref: ref.trim(), paid, due: paid ? "" : dueDate });
    item.stock = (+item.stock || 0) + qn; item.cost = unitCost; item.sup = supplier.id;
    S.dlv = deliveries;
    if (!(await save())) return;
    setQty(""); setCost(""); setRef(""); setDueDate(""); rerender(); toast("Delivery saved, stock updated");
  };
  const markPaid = async (id: number) => {
    const delivery = deliveries.find((x) => x.id === id); if (!delivery) return;
    delivery.paid = true; delivery.paidOn = today(); if (!(await save())) return; rerender();
  };
  const deleteDelivery = async (id: number) => {
    const delivery = deliveries.find((x) => x.id === id); if (!delivery || !confirm("Delete this delivery and deduct its quantity from stock?")) return;
    const item = S.items.find((x) => x.id === delivery.i); if (item) item.stock -= delivery.qty;
    S.dlv = deliveries.filter((x) => x.id !== id); if (!(await save())) return; rerender();
  };
  const exportCsv = () => {
    const quote = (value: unknown) => {
      let text = String(value ?? "");
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const headers = ["Supplier / company name", "Contact person", "Mobile / phone", "Email", "Address", "TIN", "Products supplied", "Payment terms", "Bank / GCash details", "Delivery lead time", "Notes", "Status", "Unpaid balance"];
    const rows = suppliers.map((supplier) => [
      supplier.n, supplier.cp, supplier.ph, supplier.em, supplier.ad, supplier.tin, supplier.pr,
      supplier.terms, supplier.bank, supplier.lead, supplier.nt, supplier.st, due(supplier.id).toFixed(2),
    ]);
    const csv = [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    link.download = "suppliers-" + today() + ".csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const filtered = suppliers.filter((x) => [x.n, x.cp, x.ph, x.pr].join(" ").toLowerCase().includes(q.toLowerCase()));
  const fields: [keyof Supplier, string][] = [["n","Supplier / company name *"],["cp","Contact person"],["ph","Mobile / phone"],["em","Email"],["ad","Address"],["tin","TIN"],["pr","Products supplied"],["terms","Payment terms"],["bank","Bank / GCash details"],["lead","Delivery lead time"],["nt","Notes / warranty / return policy"]];
  return (
    <>
      <div className="card"><h2>{edit ? "Edit supplier" : "Add supplier"}</h2><div className="row">
        {fields.map(([key, label]) => <div key={key}><label>{label}</label><input style={{width:"100%"}} value={String(form[key] ?? "")} onChange={(e)=>set(key,e.target.value as never)} /></div>)}
        <div><label>Status</label><select style={{width:"100%"}} value={form.st} onChange={(e)=>set("st",e.target.value as "Active"|"Inactive")}><option>Active</option><option>Inactive</option></select></div>
      </div><p><button className="btn" onClick={saveSupplier}>Save supplier</button>{edit && <button className="btn g" style={{marginLeft:6}} onClick={reset}>Cancel</button>}</p></div>
      <div className="card wrap"><h2>Suppliers ({suppliers.length})</h2><p className="np"><input placeholder="Search" value={q} onChange={(e)=>setQ(e.target.value)} /> <button className="btn g sm" onClick={()=>window.print()}>🖨️ Print</button> <button className="btn g sm" onClick={exportCsv}>⬇ Export CSV</button></p>
        <table><thead><tr><th>Supplier</th><th>Contact</th><th>Products</th><th>Terms / payment</th><th className="r">Unpaid</th><th /></tr></thead><tbody>{filtered.map((x)=><tr key={x.id}><td><b>{x.n}</b> <small>{x.st}</small><br/><small>{x.ad}{x.tin ? ` · TIN ${x.tin}` : ""}</small></td><td>{x.cp}<br/><small>{x.ph} {x.em}</small></td><td>{x.pr}<br/><small>{S.items.filter((i)=>i.sup===x.id).length} linked item(s) {x.nt}</small></td><td>{x.terms}<br/><small>{x.bank}{x.lead ? ` · Lead: ${x.lead}` : ""}</small></td><td className="r">{m2(due(x.id))}</td><td><button className="btn g sm" onClick={()=>{setEdit(x.id);setForm({...x})}}>Edit</button>{" "}<button className="btn r sm" onClick={()=>removeSupplier(x)}>Delete</button></td></tr>)}</tbody></table>
      </div>
      <div className="card np"><h2>Receive delivery</h2><div className="row">
        <div><label>Supplier</label><select style={{width:"100%"}} value={sid} onChange={(e)=>setSid(+e.target.value)}><option value={0}>— Select supplier —</option>{suppliers.map((x)=><option key={x.id} value={x.id}>{x.n}</option>)}</select></div>
        <div><label>Item</label><select style={{width:"100%"}} value={itemId} onChange={(e)=>setItemId(+e.target.value)}><option value={0}>— Select item —</option>{S.items.map((x)=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        <div><label>Quantity</label><input type="number" min="1" value={qty} onChange={(e)=>setQty(e.target.value)} /></div><div><label>Unit cost ₱</label><input type="number" min="0" value={cost} onChange={(e)=>setCost(e.target.value)} /></div>
        <div><label>Date received</label><input type="date" value={date} onChange={(e)=>setDate(e.target.value)} /></div><div><label>DR / invoice no.</label><input value={ref} onChange={(e)=>setRef(e.target.value)} /></div>
        <div><label>Payment</label><select value={paid?"1":"0"} onChange={(e)=>setPaid(e.target.value==="1")}><option value="1">Paid</option><option value="0">Unpaid</option></select></div><div><label>Due date</label><input type="date" value={dueDate} onChange={(e)=>setDueDate(e.target.value)} /></div>
      </div><p><button className="btn" onClick={receive}>Save delivery</button></p></div>
      <div className="card wrap"><h2>Delivery history</h2><table><thead><tr><th>Date</th><th>Supplier</th><th>DR / Invoice</th><th>Item</th><th className="r">Qty</th><th className="r">Unit cost</th><th className="r">Total</th><th>Payment</th><th /></tr></thead><tbody>{deliveries.map((d)=><tr key={d.id}><td>{d.date}</td><td>{suppliers.find((x)=>x.id===d.s)?.n || ""}</td><td>{d.ref}</td><td>{d.name}</td><td className="r">{d.qty}</td><td className="r">{m2(d.cost)}</td><td className="r">{m2(d.qty*d.cost)}</td><td>{d.paid?"Paid":`Unpaid${d.due?` · due ${d.due}`:""}`}</td><td>{!d.paid&&<button className="btn g sm" onClick={()=>markPaid(d.id)}>Mark paid</button>}{" "}<button className="btn r sm" onClick={()=>deleteDelivery(d.id)}>Delete</button></td></tr>)}</tbody></table></div>
    </>
  );
}
