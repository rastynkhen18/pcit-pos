"use client";
import { useState } from "react";
import { snap, useApp } from "@/lib/store";
import type { Store } from "@/lib/types";

export default function BackupView() {
  const { S, save, rerender, toast, replaceStore } = useApp();
  const [paste, setPaste] = useState("");

  const restore = async (d: string) => {
    try {
      const o = JSON.parse(d) as Store;
      if (!o.co || !o.items) throw 0;
      o.bk = S.bk; o.exp = o.exp || []; o.eid = o.eid || 1; o.names = o.names || {};
      if (await replaceStore(o)) toast("Restored");
    } catch { toast("Invalid backup data"); }
  };
  /** Replaces the old "portable HTML copy": download a JSON file, open it with Restore on another device. */
  const portable = (full: boolean) => {
    const o: Store = { ...S, bk: [] };
    if (!full) { o.sales = []; o.shifts = []; o.exp = []; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(o)], { type: "application/json" }));
    a.download = "PROTECHPC-POS-" + (full ? "full" : "portable") + ".json"; a.click();
    toast("Copy downloaded");
  };
  const fromFile = (f?: File) => { if (!f) return; const r = new FileReader(); r.onload = () => { void restore(String(r.result)); }; r.readAsText(f); };
  const d = JSON.stringify({ ...S, bk: [] });

  return (
    <>
      <div className="card">
        <h2>📦 Copy to another computer / device</h2>
        <p>Download a file that contains your <b>usernames, passwords, items and settings</b>. Restore it in a POS connected to the same Supabase project to replace its current data.</p>
        <p><button className="btn ok" onClick={() => portable(false)}>⬇ Portable copy (accounts, items, settings)</button> <button className="btn g" onClick={() => portable(true)}>⬇ Full copy (+ sales history)</button></p>
        <p><small>POS devices connected to the same Supabase project share live data. The file contains passwords and business records, so keep it private and secure.</small></p>
        <label>Restore from file</label>
        <input type="file" accept="application/json,.json" onChange={(e) => fromFile(e.target.files?.[0])} />
      </div>
      <div className="card">
        <h2>Backup &amp; restore</h2>
        <p>Data is saved to Supabase. A snapshot is also kept at every shift open/close and every 10 sales (last 5 kept).</p>
        <p><button className="btn" onClick={async () => { snap(S); if (!(await save())) return; rerender(); toast("Backup saved"); }}>Backup now</button></p>
        {S.bk.map((b, i) => <div className="flex items-center justify-between gap-2 border-b border-border py-2" key={b.t}><span>{new Date(b.t).toLocaleString()}</span><button className="btn g sm" onClick={() => restore(S.bk[i].d)}>Restore</button></div>)}
        <h3>Copy full backup (paste into Notepad and keep safe)</h3>
        <textarea readOnly style={{ width: "100%", height: 90 }} value={d} onClick={(e) => e.currentTarget.select()} />
        <h3>Restore from pasted backup</h3>
        <textarea style={{ width: "100%", height: 90 }} value={paste} onChange={(e) => setPaste(e.target.value)} />
        <p><button className="btn r" onClick={() => restore(paste)}>Restore pasted backup</button></p>
      </div>
    </>
  );
}
