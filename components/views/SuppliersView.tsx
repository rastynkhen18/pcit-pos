"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { m2, today } from "@/lib/utils";
import type { Supplier } from "@/lib/types";
import { Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 10;

const blank = (): Supplier => ({ id: 0, n: "", cp: "", ph: "", em: "", ad: "", tin: "", pr: "", terms: "", bank: "", lead: "", nt: "", st: "Active" });

export default function SuppliersView() {
  const { S, save, rerender, toast, confirm } = useApp();
  const suppliers = S.sup || [], deliveries = S.dlv || [];
  const [edit, setEdit] = useState<number | null>(null);
  const [form, setForm] = useState<Supplier>(blank());
  const [q, setQ] = useState("");
  const [supplierPage, setSupplierPage] = useState(1);
  const [deliveryPage, setDeliveryPage] = useState(1);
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
    if (!(await confirm("Delete this supplier?"))) return;
    S.sup = suppliers.filter((x) => x.id !== supplier.id);
    S.items.forEach((item) => { if (item.sup === supplier.id) delete item.sup; });
    if (!(await save())) return;
    reset(); rerender(); toast("Supplier deleted");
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
    delivery.paid = true; delivery.paidOn = today(); if (!(await save())) return; rerender(); toast("Delivery marked paid");
  };
  const deleteDelivery = async (id: number) => {
    const delivery = deliveries.find((x) => x.id === id); if (!delivery || !(await confirm("Delete this delivery and deduct its quantity from stock?"))) return;
    const item = S.items.find((x) => x.id === delivery.i); if (item) item.stock -= delivery.qty;
    S.dlv = deliveries.filter((x) => x.id !== id); if (!(await save())) return; rerender(); toast("Delivery deleted and stock updated");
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
  const supplierPageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentSupplierPage = Math.min(supplierPage, supplierPageCount);
  const visibleSuppliers = filtered.slice((currentSupplierPage - 1) * PAGE_SIZE, currentSupplierPage * PAGE_SIZE);
  const deliveryPageCount = Math.max(1, Math.ceil(deliveries.length / PAGE_SIZE));
  const currentDeliveryPage = Math.min(deliveryPage, deliveryPageCount);
  const visibleDeliveries = deliveries.slice((currentDeliveryPage - 1) * PAGE_SIZE, currentDeliveryPage * PAGE_SIZE);
  const fields: [keyof Supplier, string][] = [["n","Supplier / company name *"],["cp","Contact person"],["ph","Mobile / phone"],["em","Email"],["ad","Address"],["tin","TIN"],["pr","Products supplied"],["terms","Payment terms"],["bank","Bank / GCash details"],["lead","Delivery lead time"],["nt","Notes / warranty / return policy"]];
  const renderSupplierRows = (rows: Supplier[], actions: boolean) => rows.map((x) => (
    <TableRow key={x.id}>
      <TableCell className="min-w-40"><b>{x.n}</b><span className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-xs ${x.st === "Active" ? "bg-[var(--ok)]/10 text-[var(--ok)]" : "bg-muted text-muted-foreground"}`}>{x.st}</span><small className="mt-1 block text-muted-foreground">{x.ad}{x.tin ? ` · TIN ${x.tin}` : ""}</small></TableCell>
      <TableCell>{x.cp}<small className="block text-muted-foreground">{x.ph} {x.em}</small></TableCell>
      <TableCell className="min-w-40">{x.pr}<small className="block text-muted-foreground">{S.items.filter((i) => i.sup === x.id).length} linked item(s) {x.nt}</small></TableCell>
      <TableCell>{x.terms}<small className="block text-muted-foreground">{x.bank}{x.lead ? ` · Lead: ${x.lead}` : ""}</small></TableCell>
      <TableCell className="text-right tabular-nums">{m2(due(x.id))}</TableCell>
      {actions && <TableCell className="whitespace-nowrap print:hidden"><Button variant="outline" size="icon-sm" aria-label={`Edit ${x.n}`} onClick={() => { setEdit(x.id); setForm({ ...x }); }}><Pencil aria-hidden="true" /></Button>{" "}<Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${x.n}`} onClick={() => removeSupplier(x)}><Trash2 aria-hidden="true" /></Button></TableCell>}
    </TableRow>
  ));
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>{edit ? "Edit supplier" : "Add supplier"}</CardTitle><CardDescription>Maintain supplier contact, product, payment, and delivery details.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {fields.map(([key, label]) => <div key={key} className="space-y-1.5"><label htmlFor={`supplier-${key}`} className="text-sm font-medium">{label}</label><Input id={`supplier-${key}`} value={String(form[key] ?? "")} onChange={(e) => set(key, e.target.value as never)} /></div>)}
            <div className="space-y-1.5"><label htmlFor="supplier-status" className="text-sm font-medium">Status</label><Select id="supplier-status" value={form.st} onChange={(e) => set("st", e.target.value as "Active" | "Inactive")}><option>Active</option><option>Inactive</option></Select></div>
          </div>
          <div className="flex flex-wrap gap-2"><Button onClick={saveSupplier}>Save supplier</Button>{edit && <Button variant="outline" onClick={reset}>Cancel</Button>}</div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><CardTitle>Suppliers <span className="text-muted-foreground">({suppliers.length})</span></CardTitle><CardDescription>Search supplier records and outstanding balances.</CardDescription></div>
            <div className="flex flex-wrap gap-2"><Input aria-label="Search suppliers" className="w-full sm:w-56" placeholder="Search suppliers…" value={q} onChange={(e) => { setSupplierPage(1); setQ(e.target.value); }} /><Button variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" />Print</Button><Button variant="outline" onClick={exportCsv}>⬇ Export CSV</Button></div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="print:hidden">
            <Table><TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Contact</TableHead><TableHead>Products</TableHead><TableHead>Terms / payment</TableHead><TableHead className="text-right">Unpaid</TableHead><TableHead className="w-24" /></TableRow></TableHeader><TableBody>{renderSupplierRows(visibleSuppliers, true)}{!filtered.length && <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">No suppliers match this search.</TableCell></TableRow>}</TableBody></Table>
            <Pagination page={currentSupplierPage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setSupplierPage} />
          </div>
          <div className="hidden print:block"><Table><TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Contact</TableHead><TableHead>Products</TableHead><TableHead>Terms / payment</TableHead><TableHead className="text-right">Unpaid</TableHead></TableRow></TableHeader><TableBody>{renderSupplierRows(filtered, false)}</TableBody></Table></div>
        </CardContent>
      </Card>

      <Card className="print:hidden">
        <CardHeader><CardTitle>Receive delivery</CardTitle><CardDescription>Post received stock and keep the supplier balance up to date.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5"><label htmlFor="delivery-supplier" className="text-sm font-medium">Supplier</label><Select id="delivery-supplier" value={sid} onChange={(e) => setSid(+e.target.value)}><option value={0}>— Select supplier —</option>{suppliers.map((x) => <option key={x.id} value={x.id}>{x.n}</option>)}</Select></div>
            <div className="space-y-1.5"><label htmlFor="delivery-item" className="text-sm font-medium">Item</label><Select id="delivery-item" value={itemId} onChange={(e) => setItemId(+e.target.value)}><option value={0}>— Select item —</option>{S.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></div>
            <div className="space-y-1.5"><label htmlFor="delivery-qty" className="text-sm font-medium">Quantity</label><Input id="delivery-qty" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="delivery-cost" className="text-sm font-medium">Unit cost (₱)</label><Input id="delivery-cost" type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="delivery-date" className="text-sm font-medium">Date received</label><Input id="delivery-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="delivery-reference" className="text-sm font-medium">DR / invoice no.</label><Input id="delivery-reference" value={ref} onChange={(e) => setRef(e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="delivery-payment" className="text-sm font-medium">Payment</label><Select id="delivery-payment" value={paid ? "1" : "0"} onChange={(e) => setPaid(e.target.value === "1")}><option value="1">Paid</option><option value="0">Unpaid</option></Select></div>
            <div className="space-y-1.5"><label htmlFor="delivery-due" className="text-sm font-medium">Due date</label><Input id="delivery-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
          </div>
          <Button onClick={receive}><Plus aria-hidden="true" />Save delivery</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Delivery history <span className="text-muted-foreground">({deliveries.length})</span></CardTitle><CardDescription>Track stock received and payments due.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Supplier</TableHead><TableHead>DR / Invoice</TableHead><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Unit cost</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Payment</TableHead><TableHead className="w-36" /></TableRow></TableHeader>
            <TableBody>{visibleDeliveries.map((d) => <TableRow key={d.id}><TableCell className="whitespace-nowrap">{d.date}</TableCell><TableCell>{suppliers.find((x) => x.id === d.s)?.n || ""}</TableCell><TableCell>{d.ref}</TableCell><TableCell>{d.name}</TableCell><TableCell className="text-right">{d.qty}</TableCell><TableCell className="text-right tabular-nums">{m2(d.cost)}</TableCell><TableCell className="text-right tabular-nums">{m2(d.qty * d.cost)}</TableCell><TableCell><span className={d.paid ? "text-[var(--ok)]" : "text-amber-700"}>{d.paid ? "Paid" : `Unpaid${d.due ? ` · due ${d.due}` : ""}`}</span></TableCell><TableCell className="whitespace-nowrap"><div className="flex gap-1">{!d.paid && <Button variant="outline" size="sm" onClick={() => markPaid(d.id)}>Mark paid</Button>}<Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete delivery of ${d.name}`} onClick={() => deleteDelivery(d.id)}><Trash2 aria-hidden="true" /></Button></div></TableCell></TableRow>)}{!deliveries.length && <TableRow><TableCell colSpan={9} className="h-24 text-center text-muted-foreground">No deliveries recorded.</TableCell></TableRow>}</TableBody>
          </Table>
          <Pagination page={currentDeliveryPage} pageSize={PAGE_SIZE} total={deliveries.length} onPageChange={setDeliveryPage} />
        </CardContent>
      </Card>
    </div>
  );
}
