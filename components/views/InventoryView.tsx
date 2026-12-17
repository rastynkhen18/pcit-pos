"use client";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { CATS, WAR, downscale, genBarcode, m2, pgStyle, sa, uniqueNumericId } from "@/lib/utils";
import type { Item, Tax } from "@/lib/types";
import Barcode from "../Barcode";
import { Thumb } from "../Bits";

interface Form { name: string; price: string; cost: string; stock: string; cat: string; sup: string; w: string; sn: string; tx: Tax; code: string }
const blank = (): Form => ({ name: "", price: "", cost: "", stock: "", cat: "", sup: "", w: "No Warranty", sn: "", tx: "T", code: "" });
const fromItem = (i: Item): Form => ({ name: i.name, price: String(i.price ?? ""), cost: String(i.cost ?? ""), stock: String(i.stock ?? ""), cat: i.cat || "", sup: i.sup ? String(i.sup) : "", w: i.w || "No Warranty", sn: i.sn || "", tx: i.tx || "T", code: i.code });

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
      <div className="np"><label>Number of labels (max 24 per Letter page)</label>
        <input type="number" min={1} max={24} value={n} style={{ width: 110 }} onChange={(e) => setN(+e.target.value)} /></div>
      <div className="lb" ref={box}>
        {Array.from({ length: cnt }, (_, i) => <div key={i}><b>{name}</b><br />{m2(price)}<br /><Barcode code={code} height={40} /></div>)}
      </div>
      <p className="np" style={{ textAlign: "center" }}><button className="btn g" onClick={closeM}>Close</button> <button className="btn ok" onClick={() => window.print()}>🖨️ Print labels (Letter)</button></p>
    </>
  );
}

export default function InventoryView() {
  const { S, save, refresh, rerender, toast, modal } = useApp();
  const [edit, setEdit] = useState<number | null>(null);
  const [f, setF] = useState<Form>(blank());
  const [img, setImg] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const lastLookup = useRef("");

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((o) => ({ ...o, [k]: v }));
  const startEdit = (i: Item) => { setEdit(i.id); setF(fromItem(i)); setImg(i.img || ""); };
  const reset = () => { setEdit(null); setF(blank()); setImg(""); lastLookup.current = ""; };

  const ql = q.toLowerCase();
  const VI = S.items.filter((i) => !ql || i.name.toLowerCase().includes(ql) || i.code.includes(q));
  const nsel = S.items.filter((i) => sel.has(i.id)).length;
  const allv = VI.length > 0 && VI.every((i) => sel.has(i.id));
  const tgl = (id: number) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const selAll = (on: boolean) => setSel((s) => { const n = new Set(s); VI.forEach((i) => (on ? n.add(i.id) : n.delete(i.id))); return n; });

  const saveItem = async () => {
    const n = f.name.trim(), p = +f.price;
    if (!n || f.price === "" || isNaN(p)) return toast("Name and price required");
    const o = { name: n, code: f.code.trim() || genBarcode(S.items), price: p, cost: +f.cost || 0, stock: +f.stock || 0, cat: f.cat, sup: f.sup ? +f.sup : undefined, tx: f.tx, sn: f.sn.trim(), w: f.w, img };
    if (S.items.some((x) => x.code === o.code && x.id !== edit)) return toast("Barcode already used");
    S.names[o.code] = o.name; lastLookup.current = "";
    if (edit) Object.assign(S.items.find((x) => x.id === edit)!, o); else S.items.push({ id: uniqueNumericId(), ...o });
    if (!(await save())) { await refresh(); return; }
    reset(); rerender();
  };
  const delSel = async () => {
    const ids = S.items.filter((i) => sel.has(i.id)).map((i) => i.id);
    if (!ids.length) return toast("Select items first");
    if (!confirm("Delete " + ids.length + " selected item(s)? This cannot be undone.")) return;
    S.items = S.items.filter((x) => !sel.has(x.id));
    if (edit && ids.includes(edit)) reset();
    if (!(await save())) { await refresh(); return; }
    setSel(new Set()); rerender(); toast(ids.length + " item(s) deleted");
  };
  const delItem = async (id: number) => {
    if (!confirm("Delete this item?")) return;
    S.items = S.items.filter((x) => x.id !== id);
    if (!(await save())) { await refresh(); return; }
    sel.delete(id); if (edit === id) reset(); rerender();
  };

  /** barcode scan -> fills the name from memory, or Open Food Facts when online */
  const lookup = async () => {
    const code = f.code.trim();
    if (!code || lastLookup.current === code) return;
    lastLookup.current = code;
    const ex = S.items.find((x) => x.code === code);
    if (ex && ex.id !== edit) { startEdit(ex); return toast("Already in inventory: " + ex.name); }
    if (f.name.trim()) return;
    const k = S.names[code];
    if (k) { set("name", k); return toast("Item name filled"); }
    toast("Looking up item name…");
    try {
      const ac = new AbortController(); setTimeout(() => ac.abort(), 5000);
      const r = await fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code) + ".json?fields=product_name,brands,quantity", { signal: ac.signal });
      const j = await r.json(), p = j.product;
      if (j.status === 1 && p && p.product_name) { set("name", [p.brands && p.brands.split(",")[0], p.product_name, p.quantity].filter(Boolean).join(" ")); return toast("Item name found"); }
    } catch { /* offline */ }
    toast("Name not found – type it once, it is remembered next scan");
  };
  const printForm = () => {
    if (!f.code.trim()) return toast("Generate or scan a barcode first");
    modal(<LabelModal name={f.name || "Item"} price={+f.price || 0} code={f.code.trim()} />);
  };

  const lowL = S.items.filter((i) => i.stock <= sa(S));
  const cats = (() => { const c = f.cat.trim(); return CATS.includes(c) || !c ? CATS : [c, ...CATS]; })();
  const W = { width: "100%" } as const;
  return (
    <>
      <div className="card">
        <h2>{edit ? "Edit item" : "Add item"}</h2>
        <div className="row">
          <div><label>Name</label><input style={W} value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div><label>Price ₱</label><input type="number" style={W} value={f.price} onChange={(e) => set("price", e.target.value)} /></div>
          <div><label>Cost ₱</label><input type="number" style={W} value={f.cost} onChange={(e) => set("cost", e.target.value)} /></div>
          <div><label>Stock</label><input type="number" style={W} value={f.stock} onChange={(e) => set("stock", e.target.value)} /></div>
          <div><label>Category</label><select style={W} value={f.cat} onChange={(e) => set("cat", e.target.value)}><option value="">— Select category —</option>{cats.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label>Supplier</label><select style={W} value={f.sup} onChange={(e)=>set("sup",e.target.value)}><option value="">— None —</option>{(S.sup||[]).map((x)=><option key={x.id} value={String(x.id)}>{x.n}</option>)}</select></div>
          <div><label>Warranty</label><select style={W} value={f.w} onChange={(e) => set("w", e.target.value)}>{WAR.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label>Serial No. (optional)</label><input style={W} value={f.sn} onChange={(e) => set("sn", e.target.value)} /></div>
          <div><label>Tax type</label><select style={W} value={f.tx} onChange={(e) => set("tx", e.target.value as Tax)}>{[["T", "VATable (T)"], ["X", "VAT Exempt (X)"], ["Z", "Zero-rated (Z)"]].map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></div>
          <div><label>Barcode (scan, type, or generate)</label>
            <input style={W} placeholder="Scan here – name fills automatically" value={f.code} onChange={(e) => { lastLookup.current = ""; set("code", e.target.value); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lookup(); } }} onBlur={lookup} /></div>
          <div><label>Photo (optional)</label>
            <input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) downscale(file, 240, "jpeg", (d) => { setImg(d); toast("Photo ready – press Save item"); }); }} /></div>
        </div>
        <p>
          <button className="btn g" onClick={() => { lastLookup.current = ""; set("code", genBarcode(S.items)); toast("Barcode generated – press Print barcode"); }}>Generate barcode</button>{" "}
          <button className="btn g" onClick={printForm}>🖨️ Print barcode</button>{" "}
          <button className="btn" onClick={saveItem}>Save item</button>{" "}
          {edit && <button className="btn g" onClick={reset}>Cancel</button>}
        </p>
      </div>

      <div className="card wrap">
        <h2>Inventory ({S.items.length})</h2>
        {lowL.length > 0 && <p style={{ color: "var(--er)", fontWeight: 700 }}>⚠️ Stock alert ({sa(S)} or below): {lowL.map((i) => `${i.name} (${i.stock})`).join(", ")}</p>}
        <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 8 }} />
        <div className="np" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <span><b>{nsel}</b> selected</span>
          <button className="btn g sm" onClick={() => selAll(true)}>Select all{ql ? " (shown)" : ""}</button>
          <button className="btn g sm" onClick={() => selAll(false)}>Clear selection</button>
          <button className="btn r sm" disabled={!nsel} style={nsel ? undefined : { opacity: 0.45, cursor: "not-allowed" }} onClick={delSel}>🗑 Delete selected ({nsel})</button>
          <small style={{ color: "var(--mu)" }}>Tip: click a row to select it.</small>
        </div>
        <table className="invt"><tbody>
          <tr><th style={{ width: 34 }}><input type="checkbox" className="ickb" checked={allv} onChange={(e) => selAll(e.target.checked)} title="Select all shown" /></th><th>Item</th><th>Barcode</th><th className="r">Cost</th><th className="r">Price</th><th className="r">Stock</th><th></th></tr>
          {VI.map((i) => (
            <tr key={i.id} className={sel.has(i.id) ? "sl" : ""} onClick={() => tgl(i.id)} style={{ cursor: "pointer" }}>
              <td><input type="checkbox" className="ickb" checked={sel.has(i.id)} onClick={(e) => e.stopPropagation()} onChange={() => tgl(i.id)} /></td>
              <td style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="mini" style={{ width: 44 }}><Thumb i={i} /></span>
                <span>{i.name}<br /><small>{i.cat} · {i.tx || "T"}{i.sup ? " · 🚚 " + ((S.sup||[]).find((x)=>x.id===i.sup)?.n || "") : ""}{i.sn ? " · SN " + i.sn : ""}{i.w && i.w !== "No Warranty" ? " · 🛡 " + i.w : ""}</small></span>
              </td>
              <td>{i.code}</td><td className="r">{m2(i.cost || 0)}</td><td className="r">{m2(i.price)}</td>
              <td className="r" style={i.stock <= sa(S) ? { color: "var(--er)", fontWeight: 700 } : undefined}>{i.stock}</td>
              <td onClick={(e) => e.stopPropagation()}>
                <button className="btn g sm" onClick={() => modal(<LabelModal name={i.name} price={i.price} code={i.code} />)}>Barcode</button>{" "}
                <button className="btn g sm" onClick={() => startEdit(i)}>Edit</button>{" "}
                <button className="btn r sm" onClick={() => delItem(i.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody></table>
      </div>
    </>
  );
}
