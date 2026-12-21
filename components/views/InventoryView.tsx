/* eslint-disable react-hooks/immutability */
"use client";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { CATS, WAR, downscale, genBarcode, m2, pgStyle, sa, uniqueNumericId } from "@/lib/utils";
import type { Item, Tax } from "@/lib/types";
import Barcode from "../Barcode";
import { Thumb } from "../Bits";
import { Barcode as BarcodeIcon, FolderPlus, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 10;

interface Form { name: string; price: string; cost: string; stock: string; cat: string; sup: string; w: string; sn: string; tx: Tax; code: string }
const blank = (): Form => ({ name: "", price: "", cost: "", stock: "", cat: "", sup: "", w: "No Warranty", sn: "", tx: "T", code: "" });
const fromItem = (i: Item): Form => ({ name: i.name, price: String(i.price ?? ""), cost: String(i.cost ?? ""), stock: String(i.stock ?? ""), cat: i.cat || "", sup: i.sup ? String(i.sup) : "", w: i.w || "No Warranty", sn: i.sn || "", tx: i.tx || "T", code: i.code });
const categoryOrder = (categories: string[]) => [...categories].sort((a, b) =>
  a === "OTHERS" ? 1 : b === "OTHERS" ? -1 : a.localeCompare(b),
);

function LabelModal({ name, price, code }: { name: string; price: number; code: string }) {
  const { closeM } = useApp();
  const [n, setN] = useState(12);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    pgStyle("L");
    const x = box.current; if (!x) return;
    x.style.zoom = "1"; const h = x.scrollHeight; x.style.zoom = String(h > 930 ? Math.max(0.4, 930 / h) : 1);
  });
  const cnt = Math.min(24, Math.max(1, n || 1));
  return (
    <>
      <div className="np space-y-1.5"><label htmlFor="label-count" className="text-sm font-medium">Number of labels (max 24 per Letter page)</label>
        <Input id="label-count" type="number" min={1} max={24} value={n} className="max-w-28" onChange={(e) => setN(+e.target.value)} /></div>
      <div className="grid grid-cols-3 gap-2 print:grid-cols-4" ref={box}>
        {Array.from({ length: cnt }, (_, i) => <div className="break-inside-avoid rounded border border-dashed border-foreground/30 p-2 text-center text-xs print:rounded-none" key={i}><b>{name}</b><br />{m2(price)}<br /><Barcode code={code} height={40} /></div>)}
      </div>
      <p className="np mt-4 flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Close</Button><Button onClick={() => window.print()}><Printer aria-hidden="true" />Print labels (Letter)</Button></p>
    </>
  );
}

function CategoryModal() {
  const { S, save, refresh, rerender, toast, closeM, confirm } = useApp();
  const [name, setName] = useState("");
  const [editCategory, setEditCategory] = useState<string | null>(null);

  const deletedCategories = S.deletedCats || [];
  const categoryList = categoryOrder([...new Set([...CATS, ...(S.cats || []), ...S.items.map((i) => i.cat).filter(Boolean)])]
    .filter((category) => !deletedCategories.includes(category)));

  const resetForm = () => {
    setEditCategory(null);
    setName("");
  };

  const saveCategory = async () => {
    const category = name.trim().replace(/\s+/g, " ").toUpperCase();
    if (!category) return toast("Category name required");
    const existing = [...CATS, ...(S.cats || []), ...S.items.map((i) => i.cat)]
      .filter((c) => !deletedCategories.includes(c));
    if (existing.some((c) => c !== editCategory && c.trim().toUpperCase() === category)) return toast("Category already exists");

    if (editCategory) {
      S.cats = [...(S.cats || []).filter((c) => c !== editCategory), category];
      if (CATS.includes(editCategory)) S.deletedCats = [...new Set([...deletedCategories, editCategory])];
      S.items.forEach((i) => { if (i.cat === editCategory) i.cat = category; });
    } else {
      S.cats = [...(S.cats || []), category];
    }
    if (!(await save())) { await refresh(); return; }
    const wasEditing = Boolean(editCategory);
    resetForm(); rerender(); toast(wasEditing ? "Category updated" : "Category added");
  };

  const deleteCategory = async (category: string) => {
    if (!(await confirm(`Delete category "${category}"? Items using it will become uncategorized.`))) return;
    S.cats = (S.cats || []).filter((c) => c !== category);
    if (CATS.includes(category)) S.deletedCats = [...new Set([...deletedCategories, category])];
    S.items.forEach((i) => { if (i.cat === category) i.cat = ""; });
    if (!(await save())) { await refresh(); return; }
    if (editCategory === category) resetForm();
    rerender(); toast("Category deleted");
  };

  return (
    <div className="space-y-4">
      <div><h2 className="text-lg font-semibold">{editCategory ? "Edit category" : "Add category"}</h2><p className="text-sm text-muted-foreground">Create, rename, or delete inventory categories.</p></div>
      <div className="space-y-1.5"><label htmlFor="category-name" className="text-sm font-medium">Category name</label><Input id="category-name" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveCategory(); } }} /></div>
      <div className="flex justify-end gap-2">
        {editCategory && <Button variant="outline" onClick={resetForm}>Cancel edit</Button>}
        <Button onClick={saveCategory}><FolderPlus aria-hidden="true" />{editCategory ? "Update category" : "Save category"}</Button>
      </div>
      <div className="space-y-2 border-t pt-4">
        <p className="text-sm font-medium">Categories</p>
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {categoryList.map((category) => (
            <div key={category} className="flex items-center justify-between gap-3 rounded-lg border p-2">
              <span className="text-sm font-medium">{category}</span>
              <div className="flex gap-1">
                <Button variant="outline" size="icon-sm" aria-label={`Edit ${category}`} onClick={() => { setEditCategory(category); setName(category); }}><Pencil aria-hidden="true" /></Button>
                <Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${category}`} onClick={() => deleteCategory(category)}><Trash2 aria-hidden="true" /></Button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-end"><Button variant="outline" onClick={closeM}>Close</Button></div>
    </div>
  );
}

function ItemModal({ item }: { item?: Item }) {
  const { S, save, refresh, rerender, toast, modal, closeM } = useApp();
  const [f, setF] = useState<Form>(item ? fromItem(item) : blank());
  const [img, setImg] = useState(item?.img || "");
  const lastLookup = useRef("");

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((o) => ({ ...o, [k]: v }));

  const saveItem = async () => {
    const n = f.name.trim(), p = +f.price;
    if (!n || f.price === "" || isNaN(p)) return toast("Name and price required");
    const o = { name: n, code: f.code.trim() || genBarcode(S.items), price: p, cost: +f.cost || 0, stock: +f.stock || 0, cat: f.cat, sup: f.sup ? +f.sup : undefined, tx: f.tx, sn: f.sn.trim(), w: f.w, img };
    if (S.items.some((x) => x.code === o.code && x.id !== item?.id)) return toast("Barcode already used");
    S.names[o.code] = o.name; lastLookup.current = "";
    if (item) Object.assign(S.items.find((x) => x.id === item.id)!, o); else S.items.push({ id: uniqueNumericId(), ...o });
    if (!(await save())) { await refresh(); return; }
    closeM(); rerender(); toast(item ? "Item updated" : "Item saved");
  };

  /** barcode scan -> fills the name from memory, or Open Food Facts when online */
  const lookup = async () => {
    const code = f.code.trim();
    if (!code || lastLookup.current === code) return;
    lastLookup.current = code;
    const ex = S.items.find((x) => x.code === code);
    if (ex && ex.id !== item?.id) { modal(<ItemModal item={ex} />); return toast("Already in inventory: " + ex.name); }
    if (f.name.trim()) return;
    const k = S.names[code];
    if (k) { set("name", k); return toast("Item name filled"); }
    toast("Looking up item name…");
    try {
      const ac = new AbortController(); setTimeout(() => ac.abort(), 5000);
      const r = await fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code) + ".json?fields=product_name,brands,quantity", { signal: ac.signal });
      const j = await r.json(), p = j.product;
      if (j.status === 1 && p && p.product_name) { set("name", [p.brands && p.brands.split(",")[0], p.product_name, p.quantity].filter(Boolean).join(" ")); return toast("Item name found"); }
    } catch { toast("Name lookup unavailable – type it manually"); return; }
    toast("Name not found – type it once, it is remembered next scan");
  };
  const printForm = () => {
    if (!f.code.trim()) return toast("Generate or scan a barcode first");
    modal(<LabelModal name={f.name || "Item"} price={+f.price || 0} code={f.code.trim()} />);
  };

  const cats = categoryOrder([...new Set([...CATS, ...(S.cats || []), ...(item?.cat ? [item.cat] : [])])]
    .filter((category) => !(S.deletedCats || []).includes(category)));

  return (
    <div className="space-y-4">
      <div><h2 className="text-lg font-semibold">{item ? "Edit item" : "Add item"}</h2><p className="text-sm text-muted-foreground">Manage product details, pricing, stock, and barcode.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div className="space-y-1.5"><label htmlFor="item-name" className="text-sm font-medium">Name</label><Input id="item-name" value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
        <div className="space-y-1.5"><label htmlFor="item-price" className="text-sm font-medium">Price (₱)</label><Input id="item-price" type="number" min={0} step="0.01" value={f.price} onChange={(e) => set("price", e.target.value)} /></div>
        <div className="space-y-1.5"><label htmlFor="item-cost" className="text-sm font-medium">Cost (₱)</label><Input id="item-cost" type="number" min={0} step="0.01" value={f.cost} onChange={(e) => set("cost", e.target.value)} /></div>
        <div className="space-y-1.5"><label htmlFor="item-stock" className="text-sm font-medium">Stock</label><Input id="item-stock" type="number" min={0} step={1} value={f.stock} onChange={(e) => set("stock", e.target.value)} /></div>
        <div className="space-y-1.5"><label htmlFor="item-category" className="text-sm font-medium">Category</label><Select id="item-category" value={f.cat} onChange={(e) => set("cat", e.target.value)}><option value="">— Select category —</option>{cats.map((x) => <option key={x}>{x}</option>)}</Select></div>
        <div className="space-y-1.5"><label htmlFor="item-supplier" className="text-sm font-medium">Supplier</label><Select id="item-supplier" value={f.sup} onChange={(e) => set("sup", e.target.value)}><option value="">— None —</option>{(S.sup || []).map((x) => <option key={x.id} value={String(x.id)}>{x.n}</option>)}</Select></div>
        <div className="space-y-1.5"><label htmlFor="item-warranty" className="text-sm font-medium">Warranty</label><Select id="item-warranty" value={f.w} onChange={(e) => set("w", e.target.value)}>{WAR.map((x) => <option key={x}>{x}</option>)}</Select></div>
        <div className="space-y-1.5"><label htmlFor="item-serial" className="text-sm font-medium">Serial no. (optional)</label><Input id="item-serial" value={f.sn} onChange={(e) => set("sn", e.target.value)} /></div>
        <div className="space-y-1.5"><label htmlFor="item-tax" className="text-sm font-medium">Tax type</label><Select id="item-tax" value={f.tx} onChange={(e) => set("tx", e.target.value as Tax)}>{[["T", "VATable (T)"], ["X", "VAT Exempt (X)"], ["Z", "Zero-rated (Z)"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></div>
        <div className="space-y-1.5 xl:col-span-2"><label htmlFor="item-barcode" className="text-sm font-medium">Barcode (scan, type, or generate)</label><Input id="item-barcode" placeholder="Scan here – name fills automatically" value={f.code} onChange={(e) => { lastLookup.current = ""; set("code", e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lookup(); } }} onBlur={lookup} /></div>
        <div className="space-y-1.5"><label htmlFor="item-photo" className="text-sm font-medium">Photo (optional)</label><Input id="item-photo" type="file" accept="image/*" className="h-auto min-h-9 file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs" onChange={(e) => { const file = e.target.files?.[0]; if (file) downscale(file, 240, "jpeg", (d) => { setImg(d); toast("Photo ready – press Save item"); }); }} /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => { lastLookup.current = ""; set("code", genBarcode(S.items)); toast("Barcode generated – press Print barcode"); }}><BarcodeIcon aria-hidden="true" />Generate barcode</Button>
        <Button variant="outline" onClick={printForm}><Printer aria-hidden="true" />Print barcode</Button>
        <Button onClick={saveItem}><Plus aria-hidden="true" />{item ? "Update item" : "Save item"}</Button>
        <Button variant="outline" onClick={closeM}>Cancel</Button>
      </div>
    </div>
  );
}

export default function InventoryView() {
  const { S, save, refresh, rerender, toast, modal, confirm } = useApp();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<Set<number>>(new Set());

  const ql = q.toLowerCase();
  const VI = S.items.filter((i) =>
    (!category || i.cat === category) &&
    (!ql || i.name.toLowerCase().includes(ql) || i.code.includes(q) || i.cat.toLowerCase().includes(ql)),
  );
  const pageCount = Math.max(1, Math.ceil(VI.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleItems = VI.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const nsel = S.items.filter((i) => sel.has(i.id)).length;
  const allv = VI.length > 0 && VI.every((i) => sel.has(i.id));
  const tgl = (id: number) => setSel((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const selAll = (on: boolean) => setSel((s) => { const n = new Set(s); VI.forEach((i) => (on ? n.add(i.id) : n.delete(i.id))); return n; });

  const delSel = async () => {
    const ids = S.items.filter((i) => sel.has(i.id)).map((i) => i.id);
    if (!ids.length) return toast("Select items first");
    if (!(await confirm("Delete " + ids.length + " selected item(s)? This cannot be undone."))) return;
    S.items = S.items.filter((x) => !sel.has(x.id));
    if (!(await save())) { await refresh(); return; }
    setSel(new Set()); rerender(); toast(ids.length + " item(s) deleted");
  };
  const delItem = async (id: number) => {
    if (!(await confirm("Delete this item?"))) return;
    S.items = S.items.filter((x) => x.id !== id);
    if (!(await save())) { await refresh(); return; }
    sel.delete(id); rerender(); toast("Item deleted");
  };

  const lowL = S.items.filter((i) => i.stock <= sa(S));
  const categoryOptions = categoryOrder([...new Set([...CATS, ...(S.cats || []), ...S.items.map((i) => i.cat).filter(Boolean)])]
    .filter((category) => !(S.deletedCats || []).includes(category)));
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><CardTitle>Inventory <span className="text-muted-foreground">({S.items.length})</span></CardTitle><CardDescription>Search, select, and manage stocked products.</CardDescription></div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => modal(<CategoryModal />)}><FolderPlus aria-hidden="true" />Add category</Button>
              <Button onClick={() => modal(<ItemModal />)}><Plus aria-hidden="true" />Add item</Button>
            </div>
          </div>
          <div className="flex w-full flex-col gap-2 sm:max-w-md sm:flex-row">
            <Input aria-label="Search inventory" placeholder="Search name, barcode, or category…" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} />
            <Select aria-label="Filter by category" value={category} onChange={(e) => { setPage(1); setCategory(e.target.value); }}>
              <option value="">All categories</option>
              {categoryOptions.map((x) => <option key={x}>{x}</option>)}
            </Select>
          </div>
          {lowL.length > 0 && <p className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm font-medium text-destructive">⚠️ Stock alert ({sa(S)} or below): {lowL.map((i) => `${i.name} (${i.stock})`).join(", ")}</p>}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm text-muted-foreground"><b className="text-foreground">{nsel}</b> selected · Click a row to select it.</span>
            <Button variant="outline" size="sm" onClick={() => selAll(true)}>Select all{ql ? " filtered" : ""}</Button>
            <Button variant="outline" size="sm" onClick={() => selAll(false)}>Clear selection</Button>
            <Button variant="destructive" size="sm" disabled={!nsel} onClick={delSel}><Trash2 aria-hidden="true" />Delete selected ({nsel})</Button>
          </div>
          <Table>
            <TableHeader><TableRow><TableHead className="w-10"><input type="checkbox" className="size-4 accent-primary" checked={allv} onChange={(e) => selAll(e.target.checked)} title="Select all filtered items" aria-label="Select all filtered items" /></TableHead><TableHead>Item</TableHead><TableHead>Category</TableHead><TableHead>Barcode</TableHead><TableHead className="text-right">Cost</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="text-right">Stock</TableHead><TableHead className="w-32" /></TableRow></TableHeader>
            <TableBody>
              {visibleItems.map((i) => (
                <TableRow key={i.id} className={`cursor-pointer ${sel.has(i.id) ? "bg-primary/5" : ""}`} onClick={() => tgl(i.id)}>
                  <TableCell><input type="checkbox" className="size-4 accent-primary" checked={sel.has(i.id)} onClick={(e) => e.stopPropagation()} onChange={() => tgl(i.id)} aria-label={`Select ${i.name}`} /></TableCell>
                  <TableCell><div className="flex min-w-48 items-center gap-3"><Thumb i={i} /><span className="min-w-0"><span className="block font-medium">{i.name}</span><small className="block text-muted-foreground">{i.cat} · {i.tx || "T"}{i.sup ? " · " + ((S.sup || []).find((x) => x.id === i.sup)?.n || "") : ""}{i.sn ? " · SN " + i.sn : ""}{i.w && i.w !== "No Warranty" ? " · " + i.w : ""}</small></span></div></TableCell>
                  <TableCell><span className="rounded-full bg-muted px-2 py-1 text-xs font-medium">{i.cat || "Uncategorized"}</span></TableCell>
                  <TableCell className="font-mono text-xs">{i.code}</TableCell><TableCell className="text-right tabular-nums">{m2(i.cost || 0)}</TableCell><TableCell className="text-right tabular-nums">{m2(i.price)}</TableCell>
                  <TableCell className={`text-right font-medium tabular-nums ${i.stock <= sa(S) ? "text-destructive" : ""}`}>{i.stock}</TableCell>
                  <TableCell className="whitespace-nowrap" onClick={(e) => e.stopPropagation()}><div className="flex gap-1"><Button variant="outline" size="icon-sm" aria-label={`Print barcode for ${i.name}`} onClick={() => modal(<LabelModal name={i.name} price={i.price} code={i.code} />)}><Printer aria-hidden="true" /></Button><Button variant="outline" size="icon-sm" aria-label={`Edit ${i.name}`} onClick={() => modal(<ItemModal item={i} />)}><Pencil aria-hidden="true" /></Button><Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${i.name}`} onClick={() => delItem(i.id)}><Trash2 aria-hidden="true" /></Button></div></TableCell>
                </TableRow>
              ))}
              {!VI.length && <TableRow><TableCell colSpan={8} className="h-24 text-center text-muted-foreground">No inventory items match this search.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <Pagination page={currentPage} pageSize={PAGE_SIZE} total={VI.length} onPageChange={setPage} />
        </CardContent>
      </Card>
    </div>
  );
}
