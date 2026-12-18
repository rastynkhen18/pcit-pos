"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { m2 } from "@/lib/utils";
import { useApp } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Item, Sale } from "@/lib/types";
import { Eye, EyeOff } from "lucide-react";

export function LogoImg({ h, className }: { h?: number; className?: string }) {
  const { S } = useApp(); const c = S.co;
  if (!c.logo) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={c.logo} alt="logo" style={{ height: h || c.lh, width: h ? "auto" : "100%", maxWidth: "100%", objectFit: c.fit as never }} />;
}
export function LetterLogo() {
  const { S } = useApp(); const c = S.co;
  if (!c.llogo) return null;
  const z = (c.lz || 100) / 100, x = c.lx ?? 50, y = c.ly ?? 50;
  return (
    <div style={{ width: c.lw || 160, height: c.lhh || 70, overflow: "hidden" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={c.llogo} style={{ width: "100%", height: "100%", display: "block", objectFit: (c.lf || "contain") as never, objectPosition: `${x}% ${y}%`, transform: `scale(${z})`, transformOrigin: `${x}% ${y}%` }} />
    </div>
  );
}
export function CoverImg() {
  const { S } = useApp(); const c = S.co;
  if (!c.cover) return null;
  const z = (c.cz || 100) / 100, x = c.cx ?? 50, y = c.cy ?? 50;
  return (
    <div style={{ width: c.cw || 260, height: c.ch || 260, maxWidth: "100%", maxHeight: "100vh", overflow: "hidden", margin: "0 auto" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="cover logo" src={c.cover} style={{ width: "100%", height: "100%", display: "block", objectFit: (c.cf || "contain") as never, objectPosition: `${x}% ${y}%`, transform: `scale(${z})`, transformOrigin: `${x}% ${y}%` }} />
    </div>
  );
}

const EM: [RegExp, string][] = [[/mouse/i, "🖱️"], [/keyboard/i, "⌨️"], [/flash|drive|ssd|hdd|disk|memory card/i, "💾"], [/cable|hdmi|adapter|wire/i, "🔌"], [/laptop|notebook/i, "💻"], [/monitor|screen|display|tv/i, "🖥️"], [/printer|ink|toner/i, "🖨️"], [/head|ear|speaker/i, "🎧"], [/router|wifi|lan/i, "📶"], [/cam/i, "📷"], [/ram|cpu|processor|motherboard/i, "🧠"], [/charger|battery|ups|power/i, "🔋"]];
export function Thumb({ i }: { i: Item }) {
  let h = 0;
  for (const c of i.name) h = (h * 31 + c.charCodeAt(0)) % 360;
  const m = EM.find((x) => x[0].test(i.name + " " + i.cat));
  return (
    <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-card text-4xl text-center" style={{ background: i.img ? "#fff" : `linear-gradient(135deg,hsl(${h} 70% 92%),hsl(${h} 60% 78%))` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {i.img ? <img className="size-full object-contain" src={i.img} alt="" /> : m ? m[1] : "📦"}
    </div>
  );
}

/** contentEditable field that keeps caret position (initial text set once) */
export function CE({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const r = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (r.current) r.current.textContent = value; /* eslint-disable-next-line */ }, []);
  return (
    <span ref={r} className="ce block min-h-5 min-w-0 flex-1 rounded bg-amber-100 px-1.5 py-px outline-none empty:before:text-muted-foreground empty:before:content-[attr(data-ph)] focus-visible:bg-amber-50 focus-visible:ring-2 focus-visible:ring-ring/40 print:bg-transparent print:empty:before:hidden" contentEditable suppressContentEditableWarning data-ph="click to type"
      onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}
      onInput={(e) => { const el = e.currentTarget; if (!el.innerText.trim()) el.innerHTML = ""; onChange(el.innerText.trim()); }} />
  );
}

export function VoidBanner({ s }: { s: Sale }) {
  const n = (s.rets || []).reduce((a, r) => a + r.amt, 0);
  return (
    <>
      {s.void && <div style={{ textAlign: "center", fontWeight: 700, border: "2px solid #000", padding: 2, margin: "4px 0" }}>*** VOID ***<br /><small>{s.void.reason}</small></div>}
      {(s.rets || []).length > 0 && <div style={{ textAlign: "center", fontWeight: 700 }}>RETURNED: {m2(n)}</div>}
    </>
  );
}

export function PwField({ id, value, onChange, auto }: { id?: string; value: string; onChange: (v: string) => void; auto?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <Input id={id} type={show ? "text" : "password"} value={value} autoComplete={auto || "off"} style={{ flex: 1, minWidth: 0 }} onChange={(e) => onChange(e.target.value)} />
      <Button variant="outline" size="icon" type="button" onClick={() => setShow(!show)} title={show ? "Hide password" : "Show password"} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff /> : <Eye />}</Button>
    </div>
  );
}
export const Row = ({ children }: { children: ReactNode }) => <div className="row">{children}</div>;
