"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { DEF2, LF, downscale, sa, vr } from "@/lib/utils";
import { drwConnect, drwOpen } from "@/lib/drawer";
import { gmCall, maskE } from "@/lib/gmail";
import type { Company, CustomerDisplayConfig, PaymentMethod } from "@/lib/types";
import { CoverImg, LetterLogo, LogoImg } from "../Bits";
import { useReceipt } from "../Receipt";
import { ArrowDown, ArrowUp, Cable, Eye, EyeOff, Monitor, Plus, Printer, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const FITS = ["contain", "cover", "fill"];

function Slider({ label, unit, min, max, value, onChange }: { label: string; unit: string; min: number; max: number; value: number; onChange: (n: number) => void }) {
  return <div className="space-y-1.5"><label className="text-sm font-medium">{label}: {value}{unit}</label><Input type="range" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} className="h-6 cursor-pointer border-0 px-0 shadow-none" /></div>;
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
    <Card>
      <CardHeader><CardTitle>Gmail security</CardTitle><CardDescription>Recover forgotten admin credentials and optionally require a Gmail code when an admin logs in.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Requires internet and a one-time setup with <b>Gmail-Recovery-Script.gs</b> (instructions are in that file).</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div className="space-y-1.5"><label htmlFor="gmail-address" className="text-sm font-medium">Your Gmail address</label><Input id="gmail-address" type="email" value={em} placeholder="name@gmail.com" onChange={(e) => setEm(e.target.value)} /></div>
          <div className="space-y-1.5 xl:col-span-1"><label htmlFor="gmail-url" className="text-sm font-medium">Web app URL (from Google Apps Script)</label><Input id="gmail-url" value={url} placeholder="https://script.google.com/macros/s/.../exec" onChange={(e) => setUrl(e.target.value)} /></div>
          <div className="space-y-1.5"><label htmlFor="gmail-key" className="text-sm font-medium">Secret key (same as in the script)</label><div className="flex gap-2"><Input id="gmail-key" type={showKey ? "text" : "password"} value={key} onChange={(e) => setKey(e.target.value)} /><Button type="button" variant="outline" size="icon" aria-label={`${showKey ? "Hide" : "Show"} secret key`} onClick={() => setShowKey(!showKey)}>{showKey ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</Button></div></div>
        </div>
        <div className="space-y-2"><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="size-4 accent-primary" checked={two} onChange={(e) => setTwo(e.target.checked)} />Require a Gmail code when an admin logs in (2-step)</label><p className="text-sm text-muted-foreground">Turn this on only after the test email arrives. If the internet is down, admins can&apos;t log in unless the device is trusted; cashiers are not affected.</p></div>
        <div className="flex flex-wrap gap-2"><Button onClick={() => validate(false)}><Save aria-hidden="true" />Save</Button><Button variant="outline" onClick={ping}>Check connection</Button><Button variant="outline" onClick={test}>Send test email</Button></div>
      </CardContent>
    </Card>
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
  const resetMethods = async () => {
    S.co.pm = undefined;
    setMethods(PM_DEFAULT);
    if (!(await save())) return;
    rerender(); toast("Payment methods reset");
  };
  return (
    <Card>
      <CardHeader><CardTitle>Payment methods</CardTitle><CardDescription>Rename, reorder, or remove options shown during checkout. Past sales keep their saved payment names.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {methods.map((method, index) => (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border p-3" key={index}>
            <Input className="min-w-40 flex-[2_1_140px]" aria-label={`Payment method ${index + 1} name`} maxLength={28} value={method.n} onChange={(e) => setMethod(index, { n: e.target.value })} />
            <Select className="min-w-56 flex-[3_1_220px]" aria-label={`Payment method ${index + 1} type`} value={method.t} onChange={(e) => setMethod(index, { t: e.target.value as PaymentMethod["t"] })}>
              <option value="cash">Cash: asks cash received, shows change</option><option value="ref">Reference no. required</option><option value="refopt">Reference no. optional</option><option value="credit">Credit: customer name required</option>
            </Select>
            <Button variant="outline" size="icon-sm" aria-label={`Move payment method ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></Button>
            <Button variant="outline" size="icon-sm" aria-label={`Move payment method ${index + 1} down`} disabled={index === methods.length - 1} onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></Button>
            <Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Remove payment method ${method.n || index + 1}`} onClick={() => setMethods((old) => old.filter((_, i) => i !== index))}><Trash2 aria-hidden="true" /></Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setMethods((old) => [...old, { n: "", t: "ref" }])}><Plus aria-hidden="true" />Add method</Button><Button onClick={saveMethods}><Save aria-hidden="true" />Save payment methods</Button><Button variant="outline" onClick={resetMethods}><RotateCcw aria-hidden="true" />Reset to default list</Button></div>
      </CardContent>
    </Card>
  );
}

const CD_DEFAULT: CustomerDisplayConfig = {
  mon: {
    on: true, title: "Welcome!", welcome: "Thank you for shopping with us.",
    promos: "Ask about our PC build packages\nFree PC check-up with every service\nWe also repair laptops, printers and CCTV",
    secs: 6, thanks: "Thank you! Please come again.", thx: 8, footer: "", accent: "#1565c0",
    size: "n", lsrc: "co", logoData: "", lsz: "m", name: "", lname: true, vat: true,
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
    const C = config.mon;
    const accent = C.accent || "#1565c0";
    const name = C.name?.trim() || S.co.name;
    const promos = (C.promos || "Ask about our PC build packages\nFree PC check-up with every service\nWe also repair laptops, printers and CCTV").split("\n").filter(Boolean);
    const logo = C.lsrc === "custom" ? (C.logoData || "") : C.lsrc === "none" ? "" : (S.co.logo || "");
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Customer Display</title><style>
      :root{--ac:${accent};font-size:clamp(14px,1.45vw,30px)}*{box-sizing:border-box}html,body{height:100%;margin:0}body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#eef4fb;color:#10264a;display:flex;flex-direction:column;overflow:hidden}
      header{display:flex;align-items:center;gap:1rem;padding:.7rem 1.6rem;background:#fff;border-bottom:.2rem solid var(--ac)}#brand{display:flex;align-items:center;gap:.8rem;min-width:0;flex:1}#brand img{height:var(--lh,3.2rem);width:auto;max-width:40vw;object-fit:contain;background:#fff;border-radius:1rem;padding:.3rem}#brand b{font-size:1.7rem;color:var(--ac);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#clock{color:#5b6f8f;font-size:1rem}#fs{border:0;background:var(--ac);color:#fff;border-radius:.4rem;padding:.35rem .7rem;font-size:1rem}
      #view{flex:1;min-height:0;display:flex}.idle{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:2rem;gap:1rem;background:linear-gradient(135deg,var(--ac),color-mix(in srgb,var(--ac) 55%,#000));color:#fff}.title{font-size:3.6rem;font-weight:700;line-height:1.1}.welcome{font-size:1.7rem;opacity:.92}.promo{margin-top:1.5rem;font-size:1.7rem;min-height:2.2em;padding:.8rem 1.6rem;border-radius:.8rem;background:#ffffff29}
      footer{padding:.6rem 1.6rem;background:#fff;color:#5b6f8f;text-align:center;font-size:1rem;border-top:1px solid #d5e2f2}${C.footer ? "" : ";display:none"}
    </style></head><body><header><div id="brand">${logo ? `<img src="${logo}" alt="">` : ""}<b>${name}</b></div><div id="clock"></div><button id="fs" title="Full screen">⛶</button></header><div id="view"><div class="idle"><div class="title">${C.title || "Welcome!"}</div><div class="welcome">${C.welcome || "Thank you for shopping with us."}</div><div class="promo" id="promo"></div></div></div><footer>${C.footer || ""}</footer><script>
      const promos=${JSON.stringify(promos)},clock=document.getElementById("clock"),fs=document.getElementById("fs");let pi=0;
      function tick(){const d=new Date();clock.textContent=d.toLocaleString("en-PH",{weekday:"long",year:"numeric",month:"long",day:"numeric",hour:"2-digit",minute:"2-digit"})}tick();setInterval(tick,1000);
      const promo=document.getElementById("promo");function rotate(){promo.textContent=promos[pi%promos.length]||"";pi++}rotate();setInterval(rotate,${Math.max(2,C.secs || 6)}*1000);
      fs.onclick=()=>document.documentElement.requestFullscreen?.();
    </script></body></html>`);
    popup.document.close();
  };

  return (
    <Card>
      <CardHeader><CardTitle>Customer display &amp; pole display</CardTitle><CardDescription>Configure the customer-facing second screen and two-line pole display. Texts are editable and follow the active POS sale.</CardDescription></CardHeader>
      <CardContent className="space-y-5">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold">Customer monitor (second screen)</h3><div className="flex flex-wrap gap-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={config.mon.on} onChange={(e) => setMon("on", e.target.checked)} />Enable customer screen</label><Button variant="outline" size="sm" onClick={openCustomerScreen}><Monitor aria-hidden="true" />Open customer screen</Button></div></div>
          <p className="text-sm text-muted-foreground">Open it, drag the window to the customer monitor, then double-click it (or press ⛶) for full screen. Allow pop-ups for this page if the browser blocks it.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><label htmlFor="display-title" className="text-sm font-medium">Welcome headline (idle screen)</label><Input id="display-title" value={config.mon.title} onChange={(e) => setMon("title", e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="display-welcome" className="text-sm font-medium">Welcome message</label><Input id="display-welcome" value={config.mon.welcome} onChange={(e) => setMon("welcome", e.target.value)} /></div>
            <div className="space-y-1.5 sm:col-span-2"><label htmlFor="display-promos" className="text-sm font-medium">Promo / announcement messages (one per line)</label><textarea id="display-promos" rows={4} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" value={config.mon.promos} onChange={(e) => setMon("promos", e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="display-seconds" className="text-sm font-medium">Seconds per promo</label><Input id="display-seconds" type="number" min={2} value={config.mon.secs} onChange={(e) => setMon("secs", Math.max(2, +e.target.value || 2))} /></div>
            <div className="space-y-1.5"><label htmlFor="display-thanks" className="text-sm font-medium">Thank-you message (after payment)</label><Input id="display-thanks" value={config.mon.thanks} onChange={(e) => setMon("thanks", e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="display-thanks-seconds" className="text-sm font-medium">Show thank-you for (seconds)</label><Input id="display-thanks-seconds" type="number" min={2} value={config.mon.thx} onChange={(e) => setMon("thx", Math.max(2, +e.target.value || 2))} /></div>
            <div className="space-y-1.5"><label htmlFor="display-footer" className="text-sm font-medium">Footer text (optional)</label><Input id="display-footer" value={config.mon.footer} onChange={(e) => setMon("footer", e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="display-accent" className="text-sm font-medium">Accent color</label><Input id="display-accent" type="color" className="h-9 p-1" value={config.mon.accent} onChange={(e) => setMon("accent", e.target.value)} /></div>
            <div className="space-y-1.5"><label htmlFor="display-size" className="text-sm font-medium">Text size</label><Select id="display-size" value={config.mon.size} onChange={(e) => setMon("size", e.target.value as "n" | "l")}><option value="n">Normal</option><option value="l">Large</option></Select></div>
          </div>
        </section>
        <section className="space-y-3">
          <h3 className="text-base font-semibold">Logo on the customer screen</h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1.5"><label htmlFor="display-logo-source" className="text-sm font-medium">Logo to show</label><Select id="display-logo-source" value={config.mon.lsrc} onChange={(e) => setMon("lsrc", e.target.value as "co" | "custom" | "none")}><option value="co">Company logo (from Company settings)</option><option value="custom">Custom logo (upload below)</option><option value="none">No logo</option></Select></div>
            <div className="space-y-1.5"><label htmlFor="display-logo-size" className="text-sm font-medium">Logo size (top bar)</label><Select id="display-logo-size" value={config.mon.lsz} onChange={(e) => setMon("lsz", e.target.value as "s" | "m" | "l")}><option value="s">Small</option><option value="m">Medium</option><option value="l">Large</option></Select></div>
            <div className="space-y-1.5"><label htmlFor="display-name" className="text-sm font-medium">Store name (blank uses company name)</label><Input id="display-name" value={config.mon.name} placeholder={S.co.name} onChange={(e) => setMon("name", e.target.value)} /></div>
          </div>
          <div className="flex flex-wrap items-center gap-2"><Input aria-label="Custom customer display logo" type="file" accept="image/*" className="h-auto min-h-9 max-w-md file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs" onChange={(e) => { const file = e.target.files?.[0]; if (file) downscale(file, 800, "auto", (data) => { setMon("logoData", data); setMon("lsrc", "custom"); }); }} /><Button variant="outline" size="sm" onClick={() => { setMon("logoData", ""); setMon("lsrc", "co"); }}>Remove custom logo</Button></div>
          <div className="flex min-h-24 items-center justify-center rounded-lg border bg-muted/20 p-3">{config.mon.lsrc === "co" ? (S.co.logo ? <LogoImg /> : <small className="text-muted-foreground">No company logo set in Company settings</small>) : config.mon.logoData ? <img src={config.mon.logoData} alt="Custom logo" className="max-h-20 max-w-64 object-contain" /> : <small className="text-muted-foreground">No custom logo uploaded yet</small>}</div>
          <div className="flex flex-wrap gap-4 text-sm"><label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-primary" checked={config.mon.lname} onChange={(e) => setMon("lname", e.target.checked)} />Show store name next to logo</label><label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-primary" checked={config.mon.vat} onChange={(e) => setMon("vat", e.target.checked)} />Show VAT line</label></div>
        </section>
        <section className="space-y-3">
          <div><h3 className="text-base font-semibold">Pole display (2-line)</h3><p className="text-sm text-muted-foreground">For serial / USB-serial pole displays. Use Chrome or Edge with Web Serial.</p></div>
          <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={config.pole.on} onChange={(e) => setPole("on", e.target.checked)} />Enable pole display</label><Button variant="outline" size="sm" onClick={() => toast("Connect a USB pole display using Chrome or Edge Web Serial")}><Cable aria-hidden="true" />Connect</Button><Button variant="outline" size="sm" onClick={() => toast("Pole display test text is shown in the preview below")}>Test text</Button><Button variant="outline" size="sm" onClick={() => toast("Pole display disconnected")}>Disconnect</Button><b className="text-sm text-muted-foreground">○ Not connected</b></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5"><label htmlFor="pole-protocol" className="text-sm font-medium">Protocol</label><Select id="pole-protocol" value={config.pole.proto} onChange={(e) => setPole("proto", e.target.value as "cd5220" | "epson" | "plain")}><option value="cd5220">Logic Controls / CD5220</option><option value="epson">Epson DM-D style (ESC/POS)</option><option value="plain">Plain text (two lines)</option></Select></div>
            <div className="space-y-1.5"><label htmlFor="pole-baud" className="text-sm font-medium">Baud rate</label><Select id="pole-baud" value={config.pole.baud} onChange={(e) => setPole("baud", +e.target.value)}>{[2400, 9600, 19200, 38400, 115200].map((baud) => <option key={baud} value={baud}>{baud}</option>)}</Select></div>
            <div className="space-y-1.5"><label htmlFor="pole-width" className="text-sm font-medium">Characters per line</label><Select id="pole-width" value={config.pole.w} onChange={(e) => setPole("w", +e.target.value)}>{[16, 20, 40].map((width) => <option key={width} value={width}>{width}</option>)}</Select></div>
            <div className="space-y-1.5"><label htmlFor="pole-currency" className="text-sm font-medium">Currency symbol</label><Input id="pole-currency" maxLength={3} value={config.pole.sym} onChange={(e) => setPole("sym", e.target.value)} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([["i1a","Idle A – line 1"],["i2a","Idle A – line 2"],["i1b","Idle B – line 1"],["i2b","Idle B – line 2"],["ty1","Thank-you line 1"],["ty2","Thank-you line 2"]] as const).map(([key, label]) => <div className="space-y-1.5" key={key}><label htmlFor={`pole-${key}`} className="text-sm font-medium">{label}</label><Input id={`pole-${key}`} value={config.pole[key]} onChange={(e) => setPole(key, e.target.value)} /></div>)}</div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={config.pole.rot} onChange={(e) => setPole("rot", e.target.checked)} />Alternate Idle A and Idle B every 6 seconds</label>
          <h4 className="text-sm font-semibold">Preview of what the pole shows</h4>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[
            ["Idle A", `${(config.pole.i1a || "").padEnd(config.pole.w)}\n${(config.pole.i2a || "").padEnd(config.pole.w)}`],
            ["Idle B", `${(config.pole.i1b || "").padEnd(config.pole.w)}\n${(config.pole.i2b || "").padEnd(config.pole.w)}`],
            ["Item scanned", "USB Mouse Wireless\n2 x P350.00   P700.00"], ["Total", "TOTAL        3 ITEMS\n          P1,250.50"], ["Paying cash", "TOTAL      P1,250.50\nCASH                 "], ["Change", "CASH       P2,000.00\nCHANGE       P749.50"], ["Thank you", `CHANGE       P749.50\n${(config.pole.ty1 || "THANK YOU!").padEnd(config.pole.w)}`],
          ].map(([label, preview]) => <div className="space-y-1" key={label}><small className="text-muted-foreground">{label}</small><div className="whitespace-pre-wrap rounded-lg border bg-slate-950 p-3 font-mono text-sm text-green-300">{preview}</div></div>)}</div>
        </section>
        <Button onClick={saveDisplay}><Save aria-hidden="true" />Save display settings</Button>
      </CardContent>
    </Card>
  );
}

export default function SettingsView() {
  const { S, save, rerender, toast } = useApp();
  const { letterSample } = useReceipt();
  const [category, setCategory] = useState("📧 Gmail security");
  const c = S.co;
  const up = (p: Partial<Company>) => { Object.assign(c, p); rerender(); };
  const saveCompanyChange = async (message: string) => {
    if (!(await save())) return;
    rerender(); toast(message);
  };
  const T = (k: keyof Company, label: string) => {
    const id = `company-${String(k)}`;
    return <div className="space-y-1.5"><label htmlFor={id} className="text-sm font-medium">{label}</label><Input id={id} value={String(c[k] ?? "")} onChange={(e) => up({ [k]: e.target.value } as Partial<Company>)} /></div>;
  };
  const saveCo = async () => {
    c.vat = c.vat === "" || c.vat == null ? 12 : Math.max(0, +c.vat);
    c.sa = c.sa === "" || c.sa == null ? 3 : Math.max(0, Math.floor(+c.sa));
    if (!(await save())) return;
    rerender(); toast("Saved");
  };
  const letterTest = async () => {
    letterSample({ id: "S000000", t: Date.now(), cashier: "x", cn: "Sample", shift: 0, lines: [{ id: 0, name: "Sample item", qty: 2, price: 150, tx: "T", cost: 0, sn: "", w: "" }, { id: 0, name: "Another item", qty: 1, price: 99.5, tx: "T", cost: 0, sn: "", w: "" }], sub: 399.5, disc: 0, dtxt: "", total: 399.5, pay: "Cash", ref: "", paid: 400, change: 0.5 });
    if (!(await save())) return;
    toast("Settings saved");
  };

  const categories = ["📧 Gmail security", "💳 Payment methods", "🖥 Customer display & pole display", "Company & receipt settings", "Letter size print (8.5×11, Narrow margins, fits 1 page)", "Hardware", "Thermal Printer Logo", "Login cover logo"];
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Settings</CardTitle><CardDescription>Choose an area to configure.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{categories.map((name) => <Button key={name} type="button" variant={category === name ? "default" : "outline"} className="justify-start whitespace-normal text-left" onClick={() => setCategory(name)}>{name}</Button>)}</div>
        </CardContent>
      </Card>

      {category === "📧 Gmail security" && <GmailCard />}
      {category === "💳 Payment methods" && <PaymentMethodsCard />}
      {category === "🖥 Customer display & pole display" && <CustomerDisplayCard />}
      {category === "Company & receipt settings" && (
        <Card><CardHeader><CardTitle>Company &amp; receipt settings</CardTitle><CardDescription>Business details printed on receipts and stock-alert preferences.</CardDescription></CardHeader><CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{T("name", "Business name")}{T("addr", "Address")}{T("contact", "Contact")}{T("vtin", "VAT REG TIN")}{T("min", "MIN (Machine Identification No.)")}{T("sn", "SN (Serial No.)")}{T("tin", "TIN / BIR Reg. No. (optional)")}{T("foot", "Receipt footer")}</div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1.5"><label htmlFor="receipt-paper" className="text-sm font-medium">Receipt paper size</label><Select id="receipt-paper" value={c.paper || "80"} onChange={(e) => up({ paper: e.target.value })}>{[["80", "80mm"], ["58", "58mm"], ["L", "Letter 8.5x11 (narrow, 1 page)"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></div>
            <div className="space-y-1.5"><label htmlFor="receipt-vat" className="text-sm font-medium">VAT %</label><Input id="receipt-vat" type="number" min={0} step="0.01" value={c.vat === "" ? "" : vr(S)} onChange={(e) => up({ vat: e.target.value === "" ? "" : +e.target.value })} /></div>
            <div className="space-y-1.5"><label htmlFor="receipt-stock-alert" className="text-sm font-medium">Stock alert (low stock at or below)</label><Input id="receipt-stock-alert" type="number" min={0} step={1} value={c.sa === "" ? "" : sa(S)} onChange={(e) => up({ sa: e.target.value === "" ? "" : +e.target.value })} /></div>
          </div>
          <div className="space-y-1.5"><label htmlFor="receipt-footer" className="text-sm font-medium">Receipt footer text (after Signature &amp; Thank you; one line per row)</label><textarea id="receipt-footer" rows={8} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" value={c.f2 == null ? DEF2 : c.f2} onChange={(e) => up({ f2: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={c.showTin} onChange={(e) => up({ showTin: e.target.checked })} />Print TIN / BIR Reg. No. on receipts and reports</label>
          <Button onClick={saveCo}><Save aria-hidden="true" />Save settings</Button>
        </CardContent></Card>
      )}
      {category === "Letter size print (8.5×11, Narrow margins, fits 1 page)" && (
        <Card><CardHeader><CardTitle>Letter size print</CardTitle><CardDescription>Customize the logo and footer for letter-sized receipts. Set paper size to Letter to use this automatically.</CardDescription></CardHeader><CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><Input aria-label="Letter receipt logo" type="file" accept="image/*" className="h-auto min-h-9 max-w-md file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 600, "png", (d) => { c.llogo = d; void saveCompanyChange("Letter logo saved"); }); }} />{c.llogo && <Button variant="outline" size="sm" onClick={() => { c.llogo = ""; void saveCompanyChange("Letter logo removed"); }}>Remove letter logo</Button>}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Slider label="Width" unit="px" min={40} max={500} value={c.lw || 160} onChange={(n) => up({ lw: n })} /><Slider label="Height" unit="px" min={20} max={250} value={c.lhh || 70} onChange={(n) => up({ lhh: n })} /><div className="space-y-1.5"><label htmlFor="letter-fit" className="text-sm font-medium">Fit</label><Select id="letter-fit" value={c.lf || "contain"} onChange={(e) => up({ lf: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</Select></div></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Slider label="Zoom" unit="%" min={100} max={400} value={c.lz || 100} onChange={(n) => up({ lz: n })} /><Slider label="Crop left/right" unit="%" min={0} max={100} value={c.lx ?? 50} onChange={(n) => up({ lx: n })} /><Slider label="Crop up/down" unit="%" min={0} max={100} value={c.ly ?? 50} onChange={(n) => up({ ly: n })} /></div>
          <div className="flex min-h-24 items-center justify-center rounded-lg border bg-muted/20 p-3">{c.llogo ? <LetterLogo /> : <small className="text-muted-foreground">No letter logo yet</small>}</div>
          <div className="space-y-1.5"><label htmlFor="letter-footer" className="text-sm font-medium">Letter print footer text (separate from receipt footer; one line per row)</label><textarea id="letter-footer" rows={4} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" value={c.lfoot == null ? LF : c.lfoot} onChange={(e) => up({ lfoot: e.target.value })} /></div>
          <div className="space-y-1.5"><span className="text-sm font-medium">Letter footer alignment</span><div className="flex flex-wrap gap-2">{(["left", "center", "right"] as const).map((alignment) => <Button key={alignment} type="button" size="sm" variant={(c.lfa || "center") === alignment ? "default" : "outline"} onClick={() => up({ lfa: alignment })}>{alignment.charAt(0).toUpperCase() + alignment.slice(1)}</Button>)}</div></div>
          <div className="space-y-1.5"><label htmlFor="letter-footer-2" className="text-sm font-medium">Second letter print footer text (below the first footer)</label><textarea id="letter-footer-2" rows={4} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" value={c.lfoot2 || ""} onChange={(e) => up({ lfoot2: e.target.value })} /></div>
          <div className="space-y-1.5"><span className="text-sm font-medium">Second letter footer alignment</span><div className="flex flex-wrap gap-2">{(["left", "center", "right"] as const).map((alignment) => <Button key={alignment} type="button" size="sm" variant={(c.lfa2 || "center") === alignment ? "default" : "outline"} onClick={() => up({ lfa2: alignment })}>{alignment.charAt(0).toUpperCase() + alignment.slice(1)}</Button>)}</div></div>
          <Button variant="outline" onClick={letterTest}><Printer aria-hidden="true" />Preview Letter print</Button>
        </CardContent></Card>
      )}
      {category === "Hardware" && (
        <Card><CardHeader><CardTitle>Hardware</CardTitle><CardDescription>Connect supported printers, barcode scanners, and cash drawers.</CardDescription></CardHeader><CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">Barcode scanner (keyboard type): scan into the POS box or the Add item barcode box. Printer: pick paper size, then Print. Cash drawer opens through the printer driver or a USB/serial printer.</p>
          <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={c.drw} onChange={(e) => up({ drw: e.target.checked })} />Open cash drawer on Cash sales</label><Button variant="outline" onClick={() => drwConnect(toast)}><Cable aria-hidden="true" />Connect drawer/printer</Button><Button variant="outline" onClick={() => drwOpen(toast)}>Test open drawer</Button></div>
          <Button onClick={saveCo}><Save aria-hidden="true" />Save settings</Button>
        </CardContent></Card>
      )}
      {category === "Thermal Printer Logo" && (
        <Card><CardHeader><CardTitle>Thermal printer logo</CardTitle><CardDescription>Configure the logo printed on thermal receipts.</CardDescription></CardHeader><CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><Input aria-label="Thermal receipt logo" type="file" accept="image/*" className="h-auto min-h-9 max-w-md file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 400, "png", (d) => { c.logo = d; void saveCompanyChange("Thermal logo saved"); }); }} />{c.logo && <Button variant="outline" size="sm" onClick={() => { c.logo = ""; void saveCompanyChange("Thermal logo removed"); }}>Remove logo</Button>}</div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><label htmlFor="thermal-fit" className="text-sm font-medium">Fit</label><Select id="thermal-fit" value={c.fit} onChange={(e) => up({ fit: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</Select></div><Slider label="Logo height on receipt" unit="px" min={30} max={140} value={c.lh} onChange={(n) => up({ lh: n })} /></div>
          <div className="flex min-h-24 w-full max-w-[300px] items-center justify-center rounded-lg border bg-muted/20 p-3">{c.logo ? <LogoImg /> : <small className="text-muted-foreground">No logo yet</small>}</div>
          <Button onClick={saveCo}><Save aria-hidden="true" />Save settings</Button>
        </CardContent></Card>
      )}
      {category === "Login cover logo" && (
        <Card><CardHeader><CardTitle>Login cover logo</CardTitle><CardDescription>Upload a cover image and use the sliders to resize and crop it.</CardDescription></CardHeader><CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><Input aria-label="Login cover image" type="file" accept="image/*" className="h-auto min-h-9 max-w-md file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) downscale(f, 1920, "auto", (d) => { c.cover = d; void saveCompanyChange("Login cover image saved"); }); }} />{c.cover && <Button variant="outline" size="sm" onClick={() => { c.cover = ""; void saveCompanyChange("Login cover image removed"); }}>Remove cover logo</Button>}</div>
          <div className="grid gap-3 sm:grid-cols-2"><Slider label="Width" unit="px" min={100} max={1920} value={c.cw || 260} onChange={(n) => up({ cw: n })} /><Slider label="Height" unit="px" min={100} max={1080} value={c.ch || 260} onChange={(n) => up({ ch: n })} /></div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><label htmlFor="cover-fit" className="text-sm font-medium">Fit</label><Select id="cover-fit" value={c.cf || "contain"} onChange={(e) => up({ cf: e.target.value })}>{FITS.map((x) => <option key={x}>{x}</option>)}</Select></div><Slider label="Zoom" unit="%" min={100} max={400} value={c.cz || 100} onChange={(n) => up({ cz: n })} /></div>
          <div className="grid gap-3 sm:grid-cols-2"><Slider label="Crop left/right" unit="%" min={0} max={100} value={c.cx ?? 50} onChange={(n) => up({ cx: n })} /><Slider label="Crop up/down" unit="%" min={0} max={100} value={c.cy ?? 50} onChange={(n) => up({ cy: n })} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={c.ct !== false} onChange={(e) => up({ ct: e.target.checked })} />Show business name under the cover</label>
          <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => { up({ cw: 1920, ch: 1080 }); void saveCompanyChange("Cover image settings saved"); }}>Full HD 1920×1080</Button><Button variant="outline" size="sm" onClick={() => { up({ cz: 100, cx: 50, cy: 50 }); void saveCompanyChange("Cover crop reset"); }}>Reset crop</Button></div>
          <div className="flex min-h-28 max-w-full items-center justify-center overflow-auto rounded-lg border bg-muted/20 p-3">{c.cover ? <CoverImg /> : <small className="text-muted-foreground">No cover logo yet</small>}</div>
          <Button onClick={saveCo}><Save aria-hidden="true" />Save settings</Button>
        </CardContent></Card>
      )}
    </div>
  );
}
