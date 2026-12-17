"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { DEF2, LF, downscale, sa, vr } from "@/lib/utils";
import { drwConnect, drwOpen } from "@/lib/drawer";
import { gmCall, maskE } from "@/lib/gmail";
import type { Company, CustomerDisplayConfig, PaymentMethod } from "@/lib/types";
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
      <p>These are the payment options shown when you press Pay. Rename, reorder or remove them, and press <b>+</b> to add another one. Choose what each option asks for at payment. Past sales keep the name they were saved with.</p>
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

const CD_DEFAULT: CustomerDisplayConfig = {
  mon: {
    on: true, title: "Welcome!", welcome: "Thank you for shopping with us.",
    promos: "Ask about our PC build packages\nFree PC check-up with every service\nWe also repair laptops, printers and CCTV",
    secs: 6, thanks: "Thank you! Please come again.", thx: 8, footer: "", accent: "#1565c0",
    size: "n", lsrc: "co", logoData: "", lsz: "m", name: "", lidle: true, lname: true, vat: true,
  },
  pole: {
    on: false, proto: "cd5220", baud: 9600, w: 20, sym: "P",
    i1a: "WELCOME TO", i2a: "OUR STORE", i1b: "SALES & SERVICE", i2b: "OPEN DAILY",
    rot: true, ty1: "THANK YOU!", ty2: "PLEASE COME AGAIN",
  },
};

function CustomerDisplayCard() {
  const { S, save, rerender, toast } = useApp();
  const [config, setConfig] = useState<CustomerDisplayConfig>(() => ({
    mon: { ...CD_DEFAULT.mon, ...(S.co.cd?.mon || {}) },
    pole: { ...CD_DEFAULT.pole, ...(S.co.cd?.pole || {}) },
  }));
  const setMon = <K extends keyof CustomerDisplayConfig["mon"]>(key: K, value: CustomerDisplayConfig["mon"][K]) =>
    setConfig((old) => ({ ...old, mon: { ...old.mon, [key]: value } }));
  const setPole = <K extends keyof CustomerDisplayConfig["pole"]>(key: K, value: CustomerDisplayConfig["pole"][K]) =>
    setConfig((old) => ({ ...old, pole: { ...old.pole, [key]: value } }));
  const saveDisplay = async () => {
    S.co.cd = config;
    if (!(await save())) return;
    rerender(); toast("Customer display settings saved");
  };
  const openCustomerScreen = () => {
    const popup = window.open("", "_blank", "popup,width=1280,height=720");
    if (!popup) return toast("Pop-ups are blocked. Allow pop-ups, then try again.");
    const accent = config.mon.accent || "#1565c0";
    popup.document.write(`<!doctype html><html><head><title>Customer Display</title><style>body{margin:0;background:${accent};color:#fff;font-family:system-ui;display:grid;place-items:center;height:100vh;text-align:center}.wrap{max-width:900px;padding:32px}.title{font-size:64px;font-weight:800}.welcome{font-size:30px;margin-top:16px}.promo{margin-top:36px;padding:16px 24px;border-radius:12px;background:#ffffff22;font-size:24px}</style></head><body><div class="wrap"><div class="title">${config.mon.title || "Welcome!"}</div><div class="welcome">${config.mon.welcome || ""}</div><div class="promo">${(config.mon.promos || "").split("\n").filter(Boolean)[0] || ""}</div></div></body></html>`);
    popup.document.close();
  };

  return (
    <div className="card">
      <h2>🖥 Customer display &amp; pole display</h2>
      <p><small>Shows the customer what they are buying (items, quantity, total, change) on a second monitor and on a 2-line pole display. It follows the sale tab currently open on the POS screen. All texts below are editable.</small></p>
      <h3>Customer monitor (second screen)</h3>
      <p><label style={{ display: "inline-flex", gap: 6, alignItems: "center", color: "var(--tx)" }}><input type="checkbox" checked={config.mon.on} onChange={(e) => setMon("on", e.target.checked)} /> Enable customer screen</label>{" "}
        <button className="btn g sm" onClick={openCustomerScreen}>🖥 Open customer screen</button></p>
      <p><small>Open it, drag the window to the customer monitor, then double-click it (or press ⛶) for full screen. Allow pop-ups for this page if the browser blocks it. Keep that window open beside the POS.</small></p>
      <div className="row">
        <div><label>Welcome headline (idle screen)</label><input style={W} value={config.mon.title} onChange={(e) => setMon("title", e.target.value)} /></div>
        <div style={{ flex: 2 }}><label>Welcome message</label><input style={W} value={config.mon.welcome} onChange={(e) => setMon("welcome", e.target.value)} /></div>
      </div>
      <label>Promo / announcement messages (one per line, shown in turns while idle)</label><textarea rows={4} style={W} value={config.mon.promos} onChange={(e) => setMon("promos", e.target.value)} />
      <div className="row">
        <div><label>Seconds per promo</label><input type="number" min={2} style={W} value={config.mon.secs} onChange={(e) => setMon("secs", Math.max(2, +e.target.value || 2))} /></div>
        <div style={{ flex: 2 }}><label>Thank-you message (after payment)</label><input style={W} value={config.mon.thanks} onChange={(e) => setMon("thanks", e.target.value)} /></div>
        <div><label>Show thank-you for (seconds)</label><input type="number" min={2} style={W} value={config.mon.thx} onChange={(e) => setMon("thx", Math.max(2, +e.target.value || 2))} /></div>
      </div>
      <div className="row">
        <div style={{ flex: 2 }}><label>Footer text (bottom of the customer screen, optional)</label><input style={W} value={config.mon.footer} onChange={(e) => setMon("footer", e.target.value)} /></div>
        <div><label>Accent color</label><input type="color" style={{ width: "100%", height: 38 }} value={config.mon.accent} onChange={(e) => setMon("accent", e.target.value)} /></div>
        <div><label>Text size</label><select style={W} value={config.mon.size} onChange={(e) => setMon("size", e.target.value as "n" | "l")}><option value="n">Normal</option><option value="l">Large</option></select></div>
      </div>
      <h4>Logo on the customer screen</h4>
      <div className="row">
        <div><label>Logo to show</label><select style={W} value={config.mon.lsrc} onChange={(e) => setMon("lsrc", e.target.value as "co" | "custom" | "none")}><option value="co">Company logo (from Company settings)</option><option value="custom">Custom logo (upload below)</option><option value="none">No logo</option></select></div>
        <div><label>Logo size (top bar)</label><select style={W} value={config.mon.lsz} onChange={(e) => setMon("lsz", e.target.value as "s" | "m" | "l")}><option value="s">Small</option><option value="m">Medium</option><option value="l">Large</option></select></div>
        <div style={{ flex: 2 }}><label>Store name shown (leave blank to use the company name)</label><input style={W} value={config.mon.name} placeholder={S.co.name} onChange={(e) => setMon("name", e.target.value)} /></div>
      </div>
      <p><input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) downscale(file, 800, "auto", (data) => { setMon("logoData", data); setMon("lsrc", "custom"); }); }} />{" "}<button className="btn g sm" type="button" onClick={() => { setMon("logoData", ""); setMon("lsrc", "co"); }}>Remove custom logo</button></p>
      <div className="logoBox">{config.mon.lsrc === "co" ? (S.co.logo ? <LogoImg /> : <small>No company logo set in Company settings</small>) : config.mon.logoData ? <img src={config.mon.logoData} alt="Custom logo" style={{ maxHeight: 80, maxWidth: 260, objectFit: "contain" }} /> : <small>No custom logo uploaded yet</small>}</div>
      <p><label style={{ display: "inline-flex", gap: 6, alignItems: "center", color: "var(--tx)" }}><input type="checkbox" checked={config.mon.lidle} onChange={(e) => setMon("lidle", e.target.checked)} /> Show logo large on welcome screen</label>{" "}
        <label style={{ display: "inline-flex", gap: 6, alignItems: "center", color: "var(--tx)" }}><input type="checkbox" checked={config.mon.lname} onChange={(e) => setMon("lname", e.target.checked)} /> Show store name next to logo</label>{" "}
        <label style={{ display: "inline-flex", gap: 6, alignItems: "center", color: "var(--tx)" }}><input type="checkbox" checked={config.mon.vat} onChange={(e) => setMon("vat", e.target.checked)} /> Show VAT line</label></p>

      <h3>Pole display (2-line)</h3>
      <p><small>For serial / USB-serial pole displays. Use Chrome or Edge with Web Serial.</small></p>
      <p><label style={{ display: "inline-flex", gap: 6, alignItems: "center", color: "var(--tx)" }}><input type="checkbox" checked={config.pole.on} onChange={(e) => setPole("on", e.target.checked)} /> Enable pole display</label>{" "}
        <button className="btn g sm" type="button" onClick={() => toast("Connect a USB pole display using Chrome or Edge Web Serial")}>🔌 Connect</button>{" "}
        <button className="btn g sm" type="button" onClick={() => toast("Pole display test text is shown in the preview below")}>Test text</button>{" "}
        <button className="btn g sm" type="button" onClick={() => toast("Pole display disconnected")}>Disconnect</button>{" "}
        <b style={{ marginLeft: 8 }}>○ Not connected</b></p>
      <div className="row">
        <div><label>Protocol</label><select style={W} value={config.pole.proto} onChange={(e) => setPole("proto", e.target.value as "cd5220" | "epson" | "plain")}><option value="cd5220">Logic Controls / CD5220 (ESC Q A, ESC Q B)</option><option value="epson">Epson DM-D style (ESC/POS)</option><option value="plain">Plain text (two lines)</option></select></div>
        <div><label>Baud rate</label><select style={W} value={config.pole.baud} onChange={(e) => setPole("baud", +e.target.value)}>{[2400, 9600, 19200, 38400, 115200].map((baud) => <option key={baud} value={baud}>{baud}</option>)}</select></div>
        <div><label>Characters per line</label><select style={W} value={config.pole.w} onChange={(e) => setPole("w", +e.target.value)}>{[16, 20, 40].map((width) => <option key={width} value={width}>{width}</option>)}</select></div>
        <div><label>Currency symbol</label><input style={W} maxLength={3} value={config.pole.sym} onChange={(e) => setPole("sym", e.target.value)} /></div>
      </div>
      <div className="row"><div><label>Idle A – line 1</label><input style={W} value={config.pole.i1a} onChange={(e) => setPole("i1a", e.target.value)} /></div><div><label>Idle A – line 2</label><input style={W} value={config.pole.i2a} onChange={(e) => setPole("i2a", e.target.value)} /></div><div><label>Idle B – line 1</label><input style={W} value={config.pole.i1b} onChange={(e) => setPole("i1b", e.target.value)} /></div><div><label>Idle B – line 2</label><input style={W} value={config.pole.i2b} onChange={(e) => setPole("i2b", e.target.value)} /></div></div>
      <div className="row"><div><label>Thank-you line 1</label><input style={W} value={config.pole.ty1} onChange={(e) => setPole("ty1", e.target.value)} /></div><div><label>Thank-you line 2</label><input style={W} value={config.pole.ty2} onChange={(e) => setPole("ty2", e.target.value)} /></div></div>
      <p><label style={{ display: "inline-flex", gap: 6, alignItems: "center", color: "var(--tx)" }}><input type="checkbox" checked={config.pole.rot} onChange={(e) => setPole("rot", e.target.checked)} /> Alternate Idle A and Idle B every 6 seconds</label></p>
      <h3>Preview of what the pole shows</h3>
      <div className="vfdw">
        {[
          ["Idle A", `${(config.pole.i1a || "").padEnd(config.pole.w)}\n${(config.pole.i2a || "").padEnd(config.pole.w)}`],
          ["Idle B", `${(config.pole.i1b || "").padEnd(config.pole.w)}\n${(config.pole.i2b || "").padEnd(config.pole.w)}`],
          ["Item scanned", `USB Mouse Wireless\n2 x P350.00   P700.00`],
          ["Total", `TOTAL        3 ITEMS\n          P1,250.50`],
          ["Paying cash", `TOTAL      P1,250.50\nCASH                 `],
          ["Change", `CASH       P2,000.00\nCHANGE       P749.50`],
          ["Thank you", `CHANGE       P749.50\n${(config.pole.ty1 || "THANK YOU!").padEnd(config.pole.w)}`],
        ].map(([label, preview]) => <div key={label}><small>{label}</small><div className="vfd">{preview}</div></div>)}
      </div>
      <p><button className="btn" onClick={saveDisplay}>Save display settings</button></p>
    </div>
  );
}

export default function SettingsView() {
  const { S, save, rerender, toast } = useApp();
  const { letterSample } = useReceipt();
  const [category, setCategory] = useState("📧 Gmail security");
  const [menuOpen, setMenuOpen] = useState(false);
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
      <div className="card setnav">
        <button className="btn" type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          ☰ <span>{category}</span>
        </button>
        {menuOpen && (
          <div className="setnav-list">
            {["📧 Gmail security", "💳 Payment methods", "🖥 Customer display & pole display", "Company & receipt settings", "Letter size print (8.5×11, Narrow margins, fits 1 page)", "Hardware", "Thermal Printer Logo", "Login cover logo"].map((name) =>
              <button key={name} type="button" className={`btn g ${category === name ? "active" : ""}`} onClick={() => { setCategory(name); setMenuOpen(false); }}>{name}</button>)}
          </div>
        )}
      </div>

      {category === "📧 Gmail security" && <GmailCard />}
      {category === "💳 Payment methods" && <PaymentMethodsCard />}
      {category === "🖥 Customer display & pole display" && <CustomerDisplayCard />}
      {category === "Company & receipt settings" && (
        <div className="card">
          <h2>Company &amp; receipt settings</h2>
          <div className="row">{T("name", "Business name")}{T("addr", "Address")}{T("contact", "Contact")}</div>
          <div className="row">{T("vtin", "VAT REG TIN")}{T("min", "MIN (Machine Identification No.)")}{T("sn", "SN (Serial No.)")}</div>
          <div className="row">{T("tin", "TIN / BIR Reg. No. (optional)")}{T("foot", "Receipt footer")}</div>
          <div className="row">
            <div><label>Receipt paper size (ready to print)</label><select style={W} value={c.paper || "80"} onChange={(e) => up({ paper: e.target.value })}>{[["80", "80mm"], ["58", "58mm"], ["L", "Letter 8.5x11 (narrow, 1 page)"]].map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></div>
            <div><label>VAT %</label><input type="number" min={0} step="0.01" style={W} value={c.vat === "" ? "" : vr(S)} onChange={(e) => up({ vat: e.target.value === "" ? "" : +e.target.value })} /></div>
            <div><label>Stock Alert (low stock at or below)</label><input type="number" min={0} step={1} style={W} value={c.sa === "" ? "" : sa(S)} onChange={(e) => up({ sa: e.target.value === "" ? "" : +e.target.value })} /></div>
          </div>
          <div><label>Receipt footer text (printed after Signature &amp; Thank you; one line per row)</label><textarea rows={11} style={W} value={c.f2 == null ? DEF2 : c.f2} onChange={(e) => up({ f2: e.target.value })} /></div>
          <p><label style={{ display: "inline", color: "var(--tx)" }}><input type="checkbox" checked={c.showTin} onChange={(e) => up({ showTin: e.target.checked })} /> Print TIN / BIR Reg. No. on receipts and reports</label></p>
          <p><button className="btn" onClick={saveCo}>Save settings</button></p>
        </div>
      )}
      {category === "Letter size print (8.5×11, Narrow margins, fits 1 page)" && (
        <div className="card">
          <h2>Letter size print</h2>
          <p><small>Own logo and footer text for Letter printing. Set paper size above to Letter to use it automatically, or press Letter size on any receipt.</small></p>
          <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 600, "png", (d) => { c.llogo = d; save(); rerender(); }); }} />{" "}{c.llogo && <button className="btn g sm" onClick={() => { c.llogo = ""; save(); rerender(); }}>Remove letter logo</button>}
          <div className="row"><Slider label="Width" unit="px" min={40} max={500} value={c.lw || 160} onChange={(n) => up({ lw: n })} /><Slider label="Height" unit="px" min={20} max={250} value={c.lhh || 70} onChange={(n) => up({ lhh: n })} /><div><label>Fit</label><select value={c.lf || "contain"} onChange={(e) => up({ lf: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</select></div></div>
          <div className="row"><Slider label="Zoom" unit="%" min={100} max={400} value={c.lz || 100} onChange={(n) => up({ lz: n })} /><Slider label="Crop left/right" unit="%" min={0} max={100} value={c.lx ?? 50} onChange={(n) => up({ lx: n })} /><Slider label="Crop up/down" unit="%" min={0} max={100} value={c.ly ?? 50} onChange={(n) => up({ ly: n })} /></div>
          <p>Preview:</p><div className="logoBox">{c.llogo ? <LetterLogo /> : <small>No letter logo yet</small>}</div>
          <label>Letter print footer text (separate from receipt footer; one line per row)</label><textarea rows={4} style={W} value={c.lfoot == null ? LF : c.lfoot} onChange={(e) => up({ lfoot: e.target.value })} />
          <p><button className="btn g sm" onClick={letterTest}>Preview Letter print</button></p>
        </div>
      )}
      {category === "Hardware" && (
        <div className="card"><h2>Hardware</h2><p><small>Barcode scanner (keyboard type): scan into the POS box or the Add item barcode box. Printer: pick paper size, then Print. Cash drawer opens through the printer driver or a USB/serial printer.</small></p><label style={{ display: "inline", color: "var(--tx)" }}><input type="checkbox" checked={c.drw} onChange={(e) => up({ drw: e.target.checked })} /> Open cash drawer on Cash sales</label>{" "}<button className="btn g sm" onClick={() => drwConnect(toast)}>Connect drawer/printer</button>{" "}<button className="btn g sm" onClick={() => drwOpen(toast)}>Test open drawer</button><p><button className="btn" onClick={saveCo}>Save settings</button></p></div>
      )}
      {category === "Thermal Printer Logo" && (
        <div className="card"><h2>Thermal printer logo</h2><input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 400, "png", (d) => { c.logo = d; save(); rerender(); }); }} />{" "}{c.logo && <button className="btn g sm" onClick={() => { c.logo = ""; save(); rerender(); }}>Remove logo</button>}<div className="row"><div><label>Fit</label><select value={c.fit} onChange={(e) => up({ fit: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</select></div><Slider label="Logo height on receipt" unit="px" min={30} max={140} value={c.lh} onChange={(n) => up({ lh: n })} /></div><p>Preview:</p><div className="logoBox" style={{ width: 300 }}>{c.logo ? <LogoImg /> : <small>No logo yet</small>}</div><p><button className="btn" onClick={saveCo}>Save settings</button></p></div>
      )}
      {category === "Login cover logo" && (
        <div className="card"><h2>Login cover logo</h2><p><small>Upload a cover image and use the sliders to resize and crop.</small></p><input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 1920, "auto", (d) => { c.cover = d; save(); rerender(); }); }} />{" "}{c.cover && <button className="btn g sm" onClick={() => { c.cover = ""; save(); rerender(); }}>Remove cover logo</button>}<div className="row"><Slider label="Width" unit="px" min={100} max={1920} value={c.cw || 260} onChange={(n) => up({ cw: n })} /><Slider label="Height" unit="px" min={100} max={1080} value={c.ch || 260} onChange={(n) => up({ ch: n })} /></div><div className="row"><div><label>Fit</label><select value={c.cf || "contain"} onChange={(e) => up({ cf: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</select></div><Slider label="Zoom" unit="%" min={100} max={400} value={c.cz || 100} onChange={(n) => up({ cz: n })} /></div><div className="row"><Slider label="Crop left/right" unit="%" min={0} max={100} value={c.cx ?? 50} onChange={(n) => up({ cx: n })} /><Slider label="Crop up/down" unit="%" min={0} max={100} value={c.cy ?? 50} onChange={(n) => up({ cy: n })} /></div><p><label style={{ display: "inline", color: "var(--tx)" }}><input type="checkbox" checked={c.ct !== false} onChange={(e) => up({ ct: e.target.checked })} /> Show business name under the cover</label></p><p><button className="btn g sm" onClick={() => { up({ cw: 1920, ch: 1080 }); save(); }}>Full HD 1920×1080</button>{" "}<button className="btn g sm" onClick={() => { up({ cz: 100, cx: 50, cy: 50 }); save(); }}>Reset crop</button></p><p>Preview:</p><div className="logoBox" style={{ maxWidth: "100%", overflow: "auto" }}>{c.cover ? <CoverImg /> : <small>No cover logo yet</small>}</div><p><button className="btn" onClick={saveCo}>Save settings</button></p></div>
      )}
    </>
  );
}
