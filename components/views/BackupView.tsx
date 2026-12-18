"use client";
import { useState } from "react";
import { snap, useApp } from "@/lib/store";
import type { Store } from "@/lib/types";
import { Download, HardDriveDownload, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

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
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Copy to another computer / device</CardTitle><CardDescription>Export a JSON copy for another POS device connected to the same Supabase project.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <p>Download a file that contains your <b>usernames, passwords, items and settings</b>. Restoring it replaces the destination POS data.</p>
          <div className="flex flex-wrap gap-2"><Button onClick={() => portable(false)}><Download aria-hidden="true" />Portable copy (accounts, items, settings)</Button><Button variant="outline" onClick={() => portable(true)}><Download aria-hidden="true" />Full copy (+ sales history)</Button></div>
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-muted-foreground">POS devices connected to the same Supabase project share live data. Export files contain passwords and business records, so keep them private and secure.</p>
          <div className="max-w-md space-y-1.5"><label htmlFor="backup-file" className="text-sm font-medium">Restore from file</label><Input id="backup-file" type="file" accept="application/json,.json" className="h-auto min-h-9 file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs" onChange={(e) => fromFile(e.target.files?.[0])} /></div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Backup &amp; restore</CardTitle><CardDescription>Data is saved to Supabase. A snapshot is also kept at every shift open/close and every 10 sales (last 5 kept).</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <Button onClick={async () => { snap(S); if (!(await save())) return; rerender(); toast("Backup saved"); }}><HardDriveDownload aria-hidden="true" />Backup now</Button>
          {!!S.bk.length && <div className="divide-y rounded-lg border">{S.bk.map((b, i) => <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2" key={b.t}><span className="text-sm">{new Date(b.t).toLocaleString()}</span><Button variant="outline" size="sm" onClick={() => restore(S.bk[i].d)}><RotateCcw aria-hidden="true" />Restore</Button></div>)}</div>}
          <div className="space-y-1.5"><label htmlFor="backup-copy" className="text-sm font-medium">Copy full backup (paste into Notepad and keep safe)</label><textarea id="backup-copy" readOnly className="min-h-24 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" value={d} onClick={(e) => e.currentTarget.select()} /></div>
          <div className="space-y-1.5"><label htmlFor="backup-restore" className="text-sm font-medium">Restore from pasted backup</label><textarea id="backup-restore" className="min-h-24 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" value={paste} onChange={(e) => setPaste(e.target.value)} /></div>
          <Button variant="destructive" onClick={() => restore(paste)}><RotateCcw aria-hidden="true" />Restore pasted backup</Button>
        </CardContent>
      </Card>
    </div>
  );
}
