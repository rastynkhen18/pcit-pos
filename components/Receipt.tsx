"use client";
import { useEffect, useRef } from "react";
import { useApp } from "@/lib/store";
import { DEF2, LF, m2, pgStyle, vatCalc, vr, wTxt } from "@/lib/utils";
import type { Sale } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { FileText, Printer, X } from "lucide-react";
import { CE, LetterLogo, LogoImg, VoidBanner } from "./Bits";

const r2 = (n: number) => Math.round(n * 100) / 100;

export function useReceipt() {
  const { S, modal } = useApp();
  return {
    receipt: (id: string) => modal(S.co.paper === "L" ? <LetterModal id={id} /> : <ReceiptModal id={id} />),
    letter: (id: string) => modal(<LetterModal id={id} />),
    letterSample: (s: Sale) => modal(<LetterModal sample={s} />),
  };
}

function CustBlock({ s }: { s: Sale }) {
  const u = s.cust || {};
  if (!(u.n || u.a || u.c || u.t || u.b)) return null;
  return (
    <>
      <hr className="my-1 border-0 border-t border-dashed border-neutral-800" />
      <div>
        {u.n && <>Customer: {u.n}<br /></>}{u.a && <>Address: {u.a}<br /></>}{u.c && <>Contact: {u.c}<br /></>}
        {u.t && <>TIN: {u.t}<br /></>}{u.b && <>Business Style: {u.b}</>}
      </div>
    </>
  );
}

function ReceiptField({ label }: { label: string }) {
  return <div className="flex min-h-5 items-baseline justify-between gap-2 pl-1.5 pt-1"><span className="whitespace-nowrap">{label}</span><i className="min-w-3 flex-1 border-b border-neutral-900" /></div>;
}

export function ReceiptModal({ id }: { id: string }) {
  const { S, closeM } = useApp();
  const { letter } = useReceipt();
  const s = S.sales.find((x) => x.id === id);
  const c = S.co, p58 = c.paper === "58";
  useEffect(() => { pgStyle(c.paper || "80"); }, [c.paper]);
  if (!s) return null;
  const g = { T: 0, X: 0, Z: 0 };
  s.lines.forEach((l) => { g[l.tx || "T"] += l.qty * l.price; });
  const k = s.sub ? s.total / s.sub : 1;
  const gT = g.T * k, vs = r2(gT / (1 + vr(S) / 100)), vx = r2(g.X * k), vz = r2(g.Z * k), ts = r2(vs + vx + vz);
  const f2 = (c.f2 == null ? DEF2 : c.f2).split("\n");
  return (
    <>
      <div className="rc mx-auto max-w-full break-words bg-white font-mono leading-tight text-neutral-950" style={{ width: (p58 ? 48 : 72) + "mm", fontSize: p58 ? 10 : 12 }}>
        <VoidBanner s={s} />
        <div className="text-center">
          <LogoImg className="mx-auto mb-1.5 block max-w-full object-contain" /><b>{c.name}</b><br />{c.addr}<br />{c.contact}<br />VAT REG TIN: {c.vtin}<br />MIN: {c.min}<br />SN: {c.sn}
          {c.showTin && c.tin && <><br />TIN/BIR Reg. No.: {c.tin}</>}
        </div>
        <hr className="my-1 border-0 border-t border-dashed border-neutral-800" />
        <div>SALES INVOICE No.: {s.id}<br />{new Date(s.t).toLocaleString()}<br />Cashier: {s.cn}</div>
        <CustBlock s={s} />
        <hr className="my-1 border-0 border-t border-dashed border-neutral-800" />
        <div className="flex items-baseline justify-between gap-2 border-b border-dashed border-neutral-800 font-bold"><span>ITEM</span><span>PRICE</span></div>
        {s.lines.map((l, i) => (
          <div key={i}>
            <div>{l.name}{l.sn && <><br /><small>SN: {l.sn}</small></>}{wTxt(l, s.t) && <><br /><small>{wTxt(l, s.t)}</small></>}</div>
            <div className="flex items-baseline justify-between gap-2"><span>{l.qty} x {m2(l.price)}</span><span className="text-right">{m2(l.qty * l.price)} {l.tx || "T"}</span></div>
          </div>
        ))}
        <hr className="my-1 border-0 border-t border-dashed border-neutral-800" />
        <div className="flex items-baseline justify-between gap-2"><b>Total Qty</b><b>{s.lines.reduce((a, l) => a + l.qty, 0)}</b></div>
        <div className="flex items-baseline justify-between gap-2"><span>Subtotal</span><span>{m2(s.sub)}</span></div>
        {s.disc > 0 && <div className="flex items-baseline justify-between gap-2"><span>Discount ({s.dtxt})</span><span>-{m2(s.disc)}</span></div>}
        <hr className="my-1 border-0 border-t border-dashed border-neutral-800" />
        <div className="flex items-baseline justify-between gap-2"><span>VATable(T)</span><span>{m2(vs)}</span></div>
        <div className="flex items-baseline justify-between gap-2"><span>VAT Exempt(X)</span><span>{m2(vx)}</span></div>
        <div className="flex items-baseline justify-between gap-2"><span>ZERO(Z)</span><span>{m2(vz)}</span></div>
        <div className="flex items-baseline justify-between gap-2"><b>TOTAL SALES</b><b>{m2(ts)}</b></div>
        <div className="flex items-baseline justify-between gap-2"><b>AMOUNT DUE</b><b>{m2(s.total)}</b></div>
        <hr className="my-1 border-0 border-t border-dashed border-neutral-800" />
        <div className="flex items-baseline justify-between gap-2"><span>{s.pay}{s.ref ? ` (${s.ref})` : ""}</span><span>{m2(s.paid)}</span></div>
        {s.pay === "Cash" && <div className="flex items-baseline justify-between gap-2"><span>Change</span><span>{m2(s.change)}</span></div>}
        <hr className="my-1 border-0 border-t border-dashed border-neutral-800" />
        <ReceiptField label="Name:" /><ReceiptField label="PWD/Senior ID:" /><ReceiptField label="TIN:" /><ReceiptField label="Address:" /><ReceiptField label="Business Style:" /><ReceiptField label="Signature:" />
        <div className="mt-3 text-center">{c.foot}</div>
        <hr className="my-1 border-0 border-t border-dashed border-neutral-800" />
        <div className="text-center">{f2.map((t, i) => <span key={i}>{t}<br /></span>)}</div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-3 print:hidden">
        <Button variant="outline" onClick={closeM}><X /> Close</Button>
        <Button className="receipt-thermal-action bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => window.print()}><Printer /> Print receipt</Button>
        <Button className="receipt-letter-action bg-teal-700 text-white hover:bg-teal-800" onClick={() => letter(s.id)}><FileText /> Letter size</Button>
      </div>
    </>
  );
}

export function LetterModal({ id, sample }: { id?: string; sample?: Sale }) {
  const { S, closeM, save } = useApp();
  const s = sample || S.sales.find((x) => x.id === id);
  const root = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    pgStyle("L");
    const x = root.current; if (!x) return;
    x.style.zoom = "1";
    const h = x.scrollHeight;
    x.style.zoom = String(h > 930 ? Math.max(0.4, 930 / h) : 1);
  });
  useEffect(() => () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      void save();
    }
  }, [save]);
  if (!s) return null;
  const c = S.co;
  const setCust = (f: "n" | "a" | "c" | "t" | "b", v: string) => {
    const x = S.sales.find((a) => a.id === s.id);
    if (x) {
      x.cust = x.cust || {}; x.cust[f] = v;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => { saveTimer.current = undefined; void save(); }, 350);
    }
  };
  const row = (label: string, f: "n" | "a" | "c" | "t" | "b") => (
    <div className="flex items-center gap-2 print:[&:has(.ce:empty)]:hidden"><b className="w-32 shrink-0">{label}:</b><CE value={(s.cust || {})[f] || ""} onChange={(v) => setCust(f, v)} /></div>
  );
  return (
    <>
      <div className="lt box-border mx-auto w-full max-w-[8.5in] bg-white p-[18px] font-sans text-xs leading-[1.35] text-neutral-950 max-[600px]:p-2.5 max-[600px]:[&_img]:max-w-[130px] print:min-h-[10in] print:w-[8.5in] print:max-w-none print:p-[0.2in] print:break-inside-avoid" ref={root}>
        <VoidBanner s={s} />
        <div className="flex items-start justify-between gap-4 max-[600px]:gap-2">
          <div><LetterLogo /></div>
          <div style={{ textAlign: "right" }}>
            <b className="text-base leading-normal">{c.name}</b><br />{c.addr}<br />{c.contact}<br />VAT REG TIN: {c.vtin} · MIN: {c.min} · SN: {c.sn}
            {c.showTin && c.tin && <><br />TIN/BIR Reg. No.: {c.tin}</>}
          </div>
        </div>
        <hr className="my-1 border-0 border-t border-neutral-800" />
        <div className="flex items-start justify-between gap-4 max-[600px]:gap-2"><b>SALES INVOICE No.: {s.id}</b><span>{new Date(s.t).toLocaleString()}</span><span>Cashier: {s.cn}</span></div>
        <div className="mt-2.5 rounded-md border border-neutral-400 p-2">
          <b>CUSTOMER DETAILS</b>
          {row("Name / Company", "n")}{row("Address", "a")}{row("Contact No.", "c")}{row("TIN", "t")}{row("Business Style", "b")}
        </div>
        <p className="my-0.5 text-[11px] text-neutral-600 print:hidden">Tip: click a yellow field to type or edit the customer details before printing (blank fields are not printed).</p>
        <table className="mt-1.5 w-full border-collapse text-xs">
          <tbody>
            <tr><th className="border-b-2 border-neutral-900 px-1.5 py-1 text-left font-bold">#</th><th className="border-b-2 border-neutral-900 px-1.5 py-1 text-left font-bold">Item</th><th className="border-b-2 border-neutral-900 px-1.5 py-1 text-right font-bold">Qty</th><th className="border-b-2 border-neutral-900 px-1.5 py-1 text-right font-bold">Price</th><th className="border-b-2 border-neutral-900 px-1.5 py-1 text-right font-bold">Amount</th></tr>
            {s.lines.map((l, n) => (
              <tr key={n}>
                <td className="border-b border-neutral-300 px-1.5 py-1">{n + 1}</td>
                <td className="border-b border-neutral-300 px-1.5 py-1">{l.name}{l.sn && <small> SN: {l.sn}</small>}{wTxt(l, s.t) && <small> {wTxt(l, s.t)}</small>}</td>
                <td className="border-b border-neutral-300 px-1.5 py-1 text-right">{l.qty}</td><td className="border-b border-neutral-300 px-1.5 py-1 text-right">{m2(l.price)}</td><td className="border-b border-neutral-300 px-1.5 py-1 text-right">{m2(l.qty * l.price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto mt-1.5 w-[55%]">
          <div className="flex justify-between gap-3"><span>Subtotal</span><span>{m2(s.sub)}</span></div>
          {s.disc > 0 && <div className="flex justify-between gap-3"><span>Discount</span><span>-{m2(s.disc)}</span></div>}
          <div className="flex justify-between gap-3"><span>Less: Withholding Tax</span><span>{m2(vatCalc(S, s.lines, s.sub, s.total))}</span></div>
          <div className="flex justify-between gap-3 text-[15px]"><b>AMOUNT DUE</b><b>{m2(s.total)}</b></div>
          <div className="flex justify-between gap-3"><span>{s.pay}{s.ref ? ` (${s.ref})` : ""}</span><span>{m2(s.paid)}</span></div>
          {s.pay === "Cash" && <div className="flex justify-between gap-3"><span>Change</span><span>{m2(s.change)}</span></div>}
        </div>
        <div className="mt-12 w-[40%] border-t border-neutral-900 pt-0.5 text-center text-[11px]">Customer Signature</div>
        <div style={{ textAlign: "center", marginTop: 12, whiteSpace: "pre-line" }}>{c.lfoot == null ? LF : c.lfoot}</div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-3 print:hidden">
        <Button variant="outline" onClick={closeM}><X /> Close</Button>
        <Button className="receipt-thermal-action bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => window.print()}><Printer /> Print Letter (1 page)</Button>
      </div>
    </>
  );
}
