"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { DEF2, LF, downscale, sa, vr } from "@/lib/utils";
import { drwConnect, drwOpen } from "@/lib/drawer";
import { gmCall, maskE } from "@/lib/gmail";
import type { Company, PaymentMethod } from "@/lib/types";
import { CoverImg, LetterLogo, LogoImg } from "../Bits";
import { useReceipt } from "../Receipt";

const W = { width: "100%" } as const;
const FITS = ["contain", "cover", "fill"];

function Slider({ label, unit, min, max, value, onChange }: { label: string; unit: string; min: number; max: number; value: number; onChange: (n: number) => void }) {
  return <div><label>{label}: {value}{unit}</label><input type="range" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} /></div>;
}

function GmailCard() {
  const { S, save, rerender, toast } = useApp();
  const g = S.gm || {};
  const [em, setEm] = useState(g.email || ""), [url, setUrl] = useState(g.url || ""), [key, setKey] = useState(g.key || ""), [two, setTwo] = useState(!!g.two), [showKey, setShowKey] = useState(false);

  const validate = async (test: boolean) => {
    if (!/^[^@\s]+@(gmail|googlemail)\.com$/i.test(em.trim())) return toast("Enter a valid Gmail address"), false;
    if (!/^https:\/\/script\.google\.com\//.test(url.trim())) return toast("Web app URL must start with https://script.google.com/"), false;
    if (!/\/exec$/.test(url.trim().split("?")[0])) return toast("Use the Web app URL that ends with /exec (not /dev or the editor link)"), false;
    if (key.trim().length < 8) return toast("Secret key must be at least 8 characters"), false;
    if (!test && two && (S.gm || {}).ok !== url.trim() + "|" + key.trim()) return toast('Press "Send test email" first and confirm the code arrives, then turn on 2-step login'), false;
    S.gm = { ...(S.gm || {}), email: em.trim(), url: url.trim(), key: key.trim() };
    if (!test) S.gm.two = two;
    if (!(await save())) return false;
    if (!test) { rerender(); toast("Gmail security saved"); }
    return true;
  };
  const ping = async () => {
    if (!(await validate(true))) return; toast("Checking…");
    try { const j = await (await fetch(S.gm!.url!)).json(); toast(j && j.info ? "✅ Connected to the Gmail script" : "Reached a page, but it is not the POS script - check the URL"); }
    catch { toast('❌ Cannot reach it. The URL must end with /exec and "Who has access" must be Anyone'); }
  };
  const test = async () => {
    if (!(await validate(true))) return; toast("Sending test email…");
    try {
      await gmCall(S, "send", { hint: "This is a test - your Gmail security is working." });
      S.gm!.ok = S.gm!.url + "|" + S.gm!.key;
      if (!(await save())) return;
      toast("Test email sent to " + maskE(S.gm!.email) + " - check your inbox");
    }
    catch (e) { toast((e as Error).message); }
  };
  return (
    <div className="card">
      <h2>📧 Gmail security</h2>
      <p><small>Lets you recover a forgotten admin username/password by Gmail, and optionally asks for a Gmail code every time an admin logs in. Needs internet and a one-time setup with the file <b>Gmail-Recovery-Script.gs</b> (steps are inside that file).</small></p>
      <div className="row">
        <div><label>Your Gmail address</label><input style={W} value={em} placeholder="name@gmail.com" onChange={(e) => setEm(e.target.value)} /></div>
        <div style={{ flex: 2 }}><label>Web app URL (from Google Apps Script)</label><input style={W} value={url} placeholder="https://script.google.com/macros/s/.../exec" onChange={(e) => setUrl(e.target.value)} /></div>
        <div><label>Secret key (same as in the script)</label><input type={showKey ? "text" : "password"} style={W} value={key} onChange={(e) => setKey(e.target.value)} /></div>
      </div>
      <p><label style={{ display: "flex", gap: 6, alignItems: "center", color: "var(--tx)" }}><input type="checkbox" checked={two} onChange={(e) => setTwo(e.target.checked)} /> Require a Gmail code when an admin logs in (2-step)</label>
        <small>Turn this on only after the test email arrives. If the internet is down, admins can&apos;t log in unless the device is trusted; cashiers are not affected.</small></p>
      <p><button className="btn" onClick={() => validate(false)}>Save</button> <button className="btn g" onClick={ping}>Check connection</button> <button className="btn g" onClick={test}>Send test email</button> <button className="btn g sm" type="button" onClick={() => setShowKey(!showKey)}>👁 Show key</button></p>
    </div>
  );
}

const PM_DEFAULT: PaymentMethod[] = [
  { n: "Cash", t: "cash" }, { n: "GCash", t: "ref" }, { n: "Bank Transfer", t: "ref" },
  { n: "Credit Card", t: "ref" }, { n: "Credit", t: "credit" }, { n: "Cash Card", t: "ref" },
];

function PaymentMethodsCard() {
  const { S, save, rerender, toast } = useApp();
  const [methods, setMethods] = useState<PaymentMethod[]>(S.co.pm?.length ? S.co.pm : PM_DEFAULT);
  const setMethod = (index: number, patch: Partial<PaymentMethod>) =>
    setMethods((old) => old.map((item, i) => i === index ? { ...item, ...patch } : item));
  const move = (index: number, delta: number) => {
    const next = [...methods], target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setMethods(next);
  };
  const saveMethods = async () => {
    const clean = methods.map((x) => ({ ...x, n: x.n.trim().replace(/\s+/g, " ") })).filter((x) => x.n);
    if (!clean.length) return toast("Keep at least one payment method");
    if (new Set(clean.map((x) => x.n.toLowerCase())).size !== clean.length) return toast("Payment method names must be unique");
    S.co.pm = clean;
    if (!(await save())) return;
    rerender(); toast("Payment methods saved");
  };
  return (
    <div className="card"><h2>💳 Payment methods</h2>
      <p><small>Rename, reorder or remove payment options. Each option can require cash, a reference number, or a customer name for Credit.</small></p>
      {methods.map((method, index) => (
        <div className="pmr" key={index} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
          <input style={{ flex: "2 1 140px" }} maxLength={28} value={method.n} onChange={(e) => setMethod(index, { n: e.target.value })} />
          <select style={{ flex: "3 1 220px" }} value={method.t} onChange={(e) => setMethod(index, { t: e.target.value as PaymentMethod["t"] })}>
            <option value="cash">Cash: asks cash received, shows change</option>
            <option value="ref">Reference no. required</option>
            <option value="refopt">Reference no. optional</option>
            <option value="credit">Credit: customer name required</option>
          </select>
          <button className="btn g sm" onClick={() => move(index, -1)}>↑</button><button className="btn g sm" onClick={() => move(index, 1)}>↓</button>
          <button className="btn r sm" onClick={() => setMethods((old) => old.filter((_, i) => i !== index))}>✕</button>
        </div>
      ))}
      <p><button className="btn g" style={{ fontSize: 20, fontWeight: 700, padding: "2px 18px" }} onClick={() => setMethods((old) => [...old, { n: "", t: "ref" }])}>+</button>{" "}
        <button className="btn" onClick={saveMethods}>Save payment methods</button>{" "}
        <button className="btn g" onClick={() => { S.co.pm = undefined; setMethods(PM_DEFAULT); save().then(rerender); }}>Reset to default list</button></p>
    </div>
  );
}

export default function SettingsView() {
  const { S, save, rerender, toast } = useApp();
  const { letterSample } = useReceipt();
  const c = S.co;
  const up = (p: Partial<Company>) => { Object.assign(c, p); rerender(); };
  const T = (k: keyof Company, label: string) => (
    <div><label>{label}</label><input style={W} value={String(c[k] ?? "")} onChange={(e) => up({ [k]: e.target.value } as Partial<Company>)} /></div>
  );
  const saveCo = async () => {
    c.vat = c.vat === "" || c.vat == null ? 12 : Math.max(0, +c.vat);
    c.sa = c.sa === "" || c.sa == null ? 3 : Math.max(0, Math.floor(+c.sa));
    if (!(await save())) return;
    rerender(); toast("Saved");
  };
  const letterTest = async () => {
    if (!(await save())) return;
    letterSample({ id: "S000000", t: Date.now(), cashier: "x", cn: "Sample", shift: 0, lines: [{ id: 0, name: "Sample item", qty: 2, price: 150, tx: "T", cost: 0, sn: "", w: "" }, { id: 0, name: "Another item", qty: 1, price: 99.5, tx: "T", cost: 0, sn: "", w: "" }], sub: 399.5, disc: 0, dtxt: "", total: 399.5, pay: "Cash", ref: "", paid: 400, change: 0.5 });
  };

  return (
    <>
      <GmailCard />
      <PaymentMethodsCard />
      <div className="card">
        <h2>Company &amp; receipt settings</h2>
        <div className="row">{T("name", "Business name")}{T("addr", "Address")}{T("contact", "Contact")}</div>
        <div className="row">{T("vtin", "VAT REG TIN")}{T("min", "MIN (Machine Identification No.)")}{T("sn", "SN (Serial No.)")}</div>
        <div className="row">{T("tin", "TIN / BIR Reg. No. (optional)")}{T("foot", "Receipt footer")}</div>
        <div className="row">
          <div><label>Receipt paper size (ready to print)</label>
            <select style={W} value={c.paper || "80"} onChange={(e) => up({ paper: e.target.value })}>{[["80", "80mm"], ["58", "58mm"], ["L", "Letter 8.5x11 (narrow, 1 page)"]].map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></div>
          <div><label>VAT %</label><input type="number" min={0} step="0.01" style={W} value={c.vat === "" ? "" : vr(S)} onChange={(e) => up({ vat: e.target.value === "" ? "" : +e.target.value })} /></div>
          <div><label>Stock Alert (low stock at or below)</label><input type="number" min={0} step={1} style={W} value={c.sa === "" ? "" : sa(S)} onChange={(e) => up({ sa: e.target.value === "" ? "" : +e.target.value })} /></div>
        </div>
        <div><label>Receipt footer text (printed after Signature &amp; Thank you; one line per row)</label>
          <textarea rows={11} style={W} value={c.f2 == null ? DEF2 : c.f2} onChange={(e) => up({ f2: e.target.value })} /></div>
        <p><label style={{ display: "inline", color: "var(--tx)" }}><input type="checkbox" checked={c.showTin} onChange={(e) => up({ showTin: e.target.checked })} /> Print TIN / BIR Reg. No. on receipts and reports</label></p>

        <h3>Letter size print (8.5×11, Narrow margins, fits 1 page)</h3>
        <p><small>Own logo and footer text for Letter printing. Set paper size above to Letter to use it automatically, or press 📄 Letter size on any receipt.</small></p>
        <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 600, "png", (d) => { c.llogo = d; save(); rerender(); }); }} />{" "}
        {c.llogo && <button className="btn g sm" onClick={() => { c.llogo = ""; save(); rerender(); }}>Remove letter logo</button>}
        <div className="row">
          <Slider label="Width" unit="px" min={40} max={500} value={c.lw || 160} onChange={(n) => up({ lw: n })} />
          <Slider label="Height" unit="px" min={20} max={250} value={c.lhh || 70} onChange={(n) => up({ lhh: n })} />
          <div><label>Fit</label><select value={c.lf || "contain"} onChange={(e) => up({ lf: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</select></div>
        </div>
        <div className="row">
          <Slider label="Zoom" unit="%" min={100} max={400} value={c.lz || 100} onChange={(n) => up({ lz: n })} />
          <Slider label="Crop left/right" unit="%" min={0} max={100} value={c.lx ?? 50} onChange={(n) => up({ lx: n })} />
          <Slider label="Crop up/down" unit="%" min={0} max={100} value={c.ly ?? 50} onChange={(n) => up({ ly: n })} />
        </div>
        <p>Preview:</p><div className="logoBox">{c.llogo ? <LetterLogo /> : <small>No letter logo yet</small>}</div>
        <label>Letter print footer text (separate from receipt footer; one line per row)</label>
        <textarea rows={4} style={W} value={c.lfoot == null ? LF : c.lfoot} onChange={(e) => up({ lfoot: e.target.value })} />
        <p><button className="btn g sm" onClick={letterTest}>Preview Letter print</button></p>

        <h3>Hardware</h3>
        <p><small>Barcode scanner (keyboard type): scan into the POS box or the Add item barcode box. Printer: pick paper size, then Print. Cash drawer on the printer opens through the printer driver (&quot;open drawer on print&quot;), or press Connect for a USB/serial printer (Chrome/Edge). Monitor/touchscreen: layout adjusts to any screen.</small></p>
        <label style={{ display: "inline", color: "var(--tx)" }}><input type="checkbox" checked={c.drw} onChange={(e) => up({ drw: e.target.checked })} /> Open cash drawer on Cash sales</label>{" "}
        <button className="btn g sm" onClick={() => drwConnect(toast)}>Connect drawer/printer</button> <button className="btn g sm" onClick={() => drwOpen(toast)}>Test open drawer</button>

        <h3>Logo</h3>
        <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 400, "png", (d) => { c.logo = d; save(); rerender(); }); }} />{" "}
        {c.logo && <button className="btn g sm" onClick={() => { c.logo = ""; save(); rerender(); }}>Remove logo</button>}
        <div className="row">
          <div><label>Fit</label><select value={c.fit} onChange={(e) => up({ fit: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</select></div>
          <Slider label="Logo height on receipt" unit="px" min={30} max={140} value={c.lh} onChange={(n) => up({ lh: n })} />
        </div>
        <p>Preview (receipt width):</p><div className="logoBox" style={{ width: 300 }}>{c.logo ? <LogoImg /> : <small>No logo yet</small>}</div>

        <h3>Login cover logo</h3>
        <p><small>Upload a cover image (kept up to 1920×1080). Use the sliders to resize and crop.</small></p>
        <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 1920, "auto", (d) => { c.cover = d; save(); rerender(); }); }} />{" "}
        {c.cover && <button className="btn g sm" onClick={() => { c.cover = ""; save(); rerender(); }}>Remove cover logo</button>}
        <div className="row">
          <Slider label="Width" unit="px" min={100} max={1920} value={c.cw || 260} onChange={(n) => up({ cw: n })} />
          <Slider label="Height" unit="px" min={100} max={1080} value={c.ch || 260} onChange={(n) => up({ ch: n })} />
        </div>
        <div className="row">
          <div><label>Fit (cover = fill and crop)</label><select value={c.cf || "contain"} onChange={(e) => up({ cf: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</select></div>
          <Slider label="Zoom" unit="%" min={100} max={400} value={c.cz || 100} onChange={(n) => up({ cz: n })} />
        </div>
        <div className="row">
          <Slider label="Crop left/right" unit="%" min={0} max={100} value={c.cx ?? 50} onChange={(n) => up({ cx: n })} />
          <Slider label="Crop up/down" unit="%" min={0} max={100} value={c.cy ?? 50} onChange={(n) => up({ cy: n })} />
        </div>
        <p><label style={{ display: "inline", color: "var(--tx)" }}><input type="checkbox" checked={c.ct !== false} onChange={(e) => up({ ct: e.target.checked })} /> Show business name under the cover</label></p>
        <p><button className="btn g sm" onClick={() => { up({ cw: 1920, ch: 1080 }); save(); }}>Full HD 1920×1080</button> <button className="btn g sm" onClick={() => { up({ cz: 100, cx: 50, cy: 50 }); save(); }}>Reset crop</button></p>
        <p>Preview:</p><div className="logoBox" style={{ maxWidth: "100%", overflow: "auto" }}>{c.cover ? <CoverImg /> : <small>No cover logo yet</small>}</div>
        <p><button className="btn" onClick={saveCo}>Save settings</button></p>
      </div>
    </>
  );
}
