"use client";
import { useEffect, useRef, useState } from "react";
import { emptyCust, snap, useApp } from "@/lib/store";
import { drawerConnected, drwOpen } from "@/lib/drawer";
import { m2, uniqueId, vatCalc, vr } from "@/lib/utils";
import type { Cust, Line } from "@/lib/types";
import { processPosSale } from "@/lib/supabase/repository";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Banknote,
  BadgePercent,
  Hash,
  LayoutGrid,
  Minus,
  Monitor,
  Percent,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  UserRound,
  WalletCards,
  Clock3,
  Pencil,
  X,
} from "lucide-react";
import { LogoImg } from "../Bits";
import { useReceipt } from "../Receipt";

const isSvc = (S: ReturnType<typeof useApp>["S"], l: Line) =>
  /^services?$/i.test(String(S.items.find((x) => x.id === l.id)?.cat || "").trim());

interface SaleSlot {
  cart: Line[];
  cust: Cust & { open?: boolean };
  disc: { t: "p" | "m"; v: number };
  pay: string;
  cash: string;
  ref: string;
}

const emptySlot = (): SaleSlot => ({
  cart: [],
  cust: { n: "", a: "", c: "", t: "", b: "", open: false },
  disc: { t: "p", v: 0 },
  pay: "Cash",
  cash: "",
  ref: "",
});

function EditLine({ id }: { id: number }) {
  const { S, cart, setCart, closeM, toast } = useApp();
  const l = cart.find((x) => x.id === id);
  const [n, setN] = useState(l?.name || ""), [p, setP] = useState(String(l?.price ?? ""));
  if (!l) return null;
  const apply = () => {
    const pv = +p;
    if (!n.trim()) return toast("Enter a description");
    if (p === "" || !(pv >= 0)) return toast("Enter a valid price");
    setCart(cart.map((x) => (x.id === id ? { ...x, name: n.trim(), price: Math.round(pv * 100) / 100 } : x)));
    closeM();
  };
  return (
    <div className="ck" style={{ minWidth: "min(380px,86vw)" }}>
      <h2>Edit service for this sale</h2>
      <label>Description</label><textarea rows={3} style={{ width: "100%" }} value={n} onChange={(e) => setN(e.target.value)} />
      <label>Price ₱ (each)</label><Input type="number" min={0} step="0.01" style={{ width: "100%" }} value={p} onChange={(e) => setP(e.target.value)} />
      <p><small>Only this sale changes. The inventory price stays {m2(l.op ?? l.price)}.</small></p>
      <p><Button variant="outline" onClick={closeM}>Cancel</Button>{" "}<Button onClick={apply}>Apply</Button></p>
    </div>
  );
}

function QtyModal({ line }: { line: Line }) {
  const { S, cart, setCart, closeM, toast } = useApp();
  const [value, setValue] = useState(line.qty);
  const apply = () => {
    if (!(value >= 0)) return toast("Enter a valid quantity");
    const stock = S.items.find((item) => item.id === line.id)?.stock ?? value;
    if (value > stock) return toast(`Stock limit: ${stock}`);
    if (value === 0) setCart(cart.filter((item) => item.id !== line.id));
    else setCart(cart.map((item) => item.id === line.id ? { ...item, qty: value } : item));
    closeM();
  };
  return (
    <div className="ck" style={{ minWidth: "min(320px,90vw)" }}>
      <h2>Change quantity</h2><p>{line.name}</p>
      <Input type="number" min={0} step={1} inputMode="numeric" style={{ width: "100%", fontSize: 22 }} value={value} onChange={(e) => setValue(Math.floor(+e.target.value || 0))} onKeyDown={(e) => e.key === "Enter" && apply()} />
      <p style={{ marginTop: 12 }}><Button variant="outline" onClick={closeM}>Cancel</Button>{" "}<Button onClick={apply}>Apply</Button></p>
    </div>
  );
}

function DiscountModal({ kind }: { kind: "p" | "m" }) {
  const { disc, setDisc, closeM, toast } = useApp();
  const [value, setValue] = useState(disc.t === kind ? disc.v : 0);
  const apply = () => {
    if (!(value >= 0)) return toast("Enter a valid discount");
    if (kind === "p" && value > 100) return toast("Percent cannot be more than 100");
    setDisc({ t: kind, v: value });
    closeM();
  };
  return (
    <div className="ck" style={{ minWidth: "min(320px,90vw)" }}>
      <h2>{kind === "p" ? "Discount %" : "Discount amount ₱"}</h2>
      <Input type="number" min={0} step="any" inputMode="decimal" style={{ width: "100%", fontSize: 22 }} value={value} onChange={(e) => setValue(+e.target.value || 0)} onKeyDown={(e) => e.key === "Enter" && apply()} />
      <p style={{ marginTop: 12 }}><Button variant="outline" onClick={() => { setDisc({ t: kind, v: 0 }); closeM(); }}>Remove discount</Button>{" "}<Button onClick={apply}>Apply</Button></p>
    </div>
  );
}

function CustomerModal() {
  const { cust, setCust, closeM } = useApp();
  const [n, setN] = useState(cust.n), [a, setA] = useState(cust.a), [c, setC] = useState(cust.c), [t, setT] = useState(cust.t), [b, setB] = useState(cust.b);
  const apply = () => { setCust({ n, a, c, t, b, open: true }); closeM(); };
  return (
    <div className="ck" style={{ minWidth: "min(380px,92vw)" }}>
      <h2>Customer</h2>
      <label>Name / Company</label><Input style={{ width: "100%" }} value={n} onChange={(e) => setN(e.target.value)} />
      <label>Address</label><Input style={{ width: "100%" }} value={a} onChange={(e) => setA(e.target.value)} />
      <label>Contact No.</label><Input style={{ width: "100%" }} value={c} onChange={(e) => setC(e.target.value)} />
      <label>TIN</label><Input style={{ width: "100%" }} value={t} onChange={(e) => setT(e.target.value)} />
      <label>Business Style</label><Input style={{ width: "100%" }} value={b} onChange={(e) => setB(e.target.value)} />
      <p style={{ marginTop: 12 }}><Button variant="outline" onClick={() => { setCust(emptyCust()); closeM(); }}>Clear</Button>{" "}<Button onClick={apply}>Save</Button></p>
    </div>
  );
}

function BrowseModal({ initialQuery = "" }: { initialQuery?: string }) {
  const { S, cart, setCart, closeM, toast } = useApp();
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("");
  const cats = ["", ...new Set(S.items.map((item) => item.cat).filter(Boolean))];
  const filtered = S.items.filter((item) => (!category || item.cat === category) && (!query || item.name.toLowerCase().includes(query.toLowerCase()) || item.code.includes(query)));
  const add = (id: number) => {
    const item = S.items.find((x) => x.id === id);
    if (!item) return;
    const line = cart.find((x) => x.id === id);
    if ((line?.qty || 0) + 1 > item.stock) return toast("Not enough stock: " + item.name);
    setCart(line ? cart.map((x) => x.id === id ? { ...x, qty: x.qty + 1 } : x) : [...cart, { id, name: item.name, price: item.price, op: item.price, cost: item.cost || 0, qty: 1, tx: item.tx || "T", sn: item.sn || "", w: item.w || "" }]);
  };
  return (
    <div className="ck" style={{ width: "min(760px,94vw)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h2 style={{ margin: 0 }}>Items</h2><Button variant="outline" size="sm" onClick={closeM}>Done</Button></div>
      <Input style={{ width: "100%", margin: "8px 0" }} placeholder="Search name or barcode…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="chips">{cats.map((cat) => <Button key={cat} size="sm" variant={category === cat ? "default" : "outline"} onClick={() => setCategory(cat)}>{cat || "All"}</Button>)}</div>
      <div className="grid" style={{ maxHeight: "56vh", overflow: "auto" }}>{filtered.map((item) => <Button key={item.id} variant="outline" className="it h-auto w-full flex-col items-start whitespace-normal p-3 text-left" onClick={() => add(item.id)}><b>{item.name}</b><span className="p">{m2(item.price)}</span><small>Stock: {item.stock}</small></Button>)}</div>
    </div>
  );
}

function PaymentModal({ total, charge }: { total: number; charge: (override?: { method?: string; paid?: number; reference?: string }) => Promise<void> }) {
  const { S, pay, setPay, cust, closeM, toast } = useApp();
  const methods = S.co.pm?.length ? S.co.pm : [
    { n: "Cash", t: "cash" as const }, { n: "GCash", t: "ref" as const },
    { n: "Bank Transfer", t: "ref" as const }, { n: "Credit", t: "credit" as const },
  ];
  const current = methods.some((method) => method.n === pay) ? pay : methods[0]?.n || "Cash";
  const method = methods.find((item) => item.n === current) || methods[0];
  const [cash, setCash] = useState("");
  const [reference, setReference] = useState("");
  const type = method?.t || "ref";
  const change = Math.max((+cash || 0) - total, 0);
  const keypad = (key: string) => {
    if (key === "C") { setCash(""); setReference(""); return; }
    if (key === "<") { if (type === "cash") setCash((v) => v.slice(0, -1)); else setReference((v) => v.slice(0, -1)); return; }
    if (type === "cash") setCash((v) => key === "." ? (v.includes(".") ? v : (v || "0") + ".") : v + key);
    else setReference((v) => v + key);
  };
  const submit = async () => {
    if (type === "cash" && (+cash || 0) < total) return toast("Cash received is less than total");
    if (type === "credit" && !(reference.trim() || cust.n.trim())) return toast("Enter customer name for Credit");
    if (type === "ref" && !reference.trim()) return toast("Enter reference number");
    closeM();
    await charge({ method: method.n, paid: type === "cash" ? +cash || 0 : total, reference: type === "credit" ? (reference.trim() || cust.n.trim()) : reference.trim() });
  };
  return (
    <div className="ck" style={{ width: "min(430px,94vw)" }}>
      <h2>Pay</h2>
      <div className="ckt"><small>Amount due</small><b>{m2(total)}</b></div>
      <label>Payment method</label>
      <div className="pm">{methods.map((item) => <Button key={item.n} variant={current === item.n ? "default" : "outline"} onClick={() => setPay(item.n)}>{item.n}</Button>)}</div>
      {type === "cash" ? <>
        <label>Cash received</label><Input type="number" inputMode="decimal" style={{ width: "100%", fontSize: 22 }} value={cash} onChange={(e) => setCash(e.target.value)} />
        <div className="kp">{[0, 100, 200, 500, 1000].map((amount) => <Button key={amount} variant="outline" size="sm" onClick={() => setCash(amount ? String((+cash || 0) + amount) : String(total))}>{amount ? "+" + amount : "Exact"}</Button>)}</div>
        <p style={{ margin: "6px 0" }}>Change: <b style={{ fontSize: 22 }}>{m2(change)}</b></p>
      </> : type === "credit" ? <>
        <label>Customer name</label><Input style={{ width: "100%" }} value={reference || cust.n} onChange={(e) => setReference(e.target.value)} />
      </> : <>
        <label>Reference no.{type === "refopt" ? " (optional)" : ""}</label><Input style={{ width: "100%" }} inputMode="numeric" value={reference} onChange={(e) => setReference(e.target.value)} />
      </>}
      <div className="kpad" style={{ marginTop: 8 }}>{["7","8","9","4","5","6","1","2","3",".","0","<"].map((key) => <Button key={key} variant="outline" onClick={() => keypad(key)}>{key === "<" ? "⌫" : key}</Button>)}<Button variant="outline" className="col-span-full min-h-10 text-base" onClick={() => keypad("C")}>Clear entry</Button></div>
      <p style={{ marginTop: 12 }}><Button variant="outline" onClick={closeM}>Cancel</Button>{" "}<Button onClick={submit}>Charge {m2(total)}</Button></p>
    </div>
  );
}

export default function PosView() {
  const { S, U, cart, setCart, cust, setCust, disc, setDisc, pay, setPay, shift, setV, save, adoptStore, rerender, toast, modal } = useApp();
  const { receipt } = useReceipt();
  const [q, setQ] = useState(""), [tn, setTn] = useState(""), [rf, setRf] = useState("");
  const [selectedLine, setSelectedLine] = useState<number>(0);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [currentSale, setCurrentSale] = useState(0);
  const [saleSlots, setSaleSlots] = useState<SaleSlot[]>([emptySlot(), emptySlot(), emptySlot()]);
  const [clock, setClock] = useState(() => new Date());
  const sc = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!matchMedia("(pointer:coarse)").matches) sc.current?.focus(); }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const sub = cart.reduce((a, l) => a + l.price * l.qty, 0);
  let d = disc.t === "p" ? (sub * Math.min(Math.max(disc.v, 0), 100)) / 100 : Math.min(Math.max(disc.v, 0), sub);
  d = Math.round(d * 100) / 100;
  const T = { sub, d, total: Math.round((sub - d) * 100) / 100 };
  const PM_DEFAULT = ["Cash", "GCash", "Bank Transfer", "Credit"];
  const paymentMethods = S.co.pm?.length ? S.co.pm.map((method) => method.n) : PM_DEFAULT;

  const add = (id: number) => {
    const i = S.items.find((x) => x.id === id), l = cart.find((x) => x.id === id);
    if (!i) return;
    if ((l ? l.qty : 0) + 1 > i.stock) return toast("Not enough stock: " + i.name);
    setCart(l ? cart.map((x) => (x.id === id ? { ...x, qty: x.qty + 1 } : x))
      : [...cart, { id, name: i.name, price: i.price, op: i.price, cost: i.cost || 0, qty: 1, tx: i.tx || "T", sn: i.sn || "", w: i.w || "" }]);
  };
  const qty = (id: number, dl: number) => {
    const i = S.items.find((x) => x.id === id)!;
    setCart(cart.flatMap((l) => {
      if (l.id !== id) return [l];
      let n = l.qty + dl;
      if (n > i.stock) { n = i.stock; toast("Stock limit"); }
      return n <= 0 ? [] : [{ ...l, qty: n }];
    }));
  };
  const onScanKey = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const search = q.trim();
    if (!search) return;
    const exact = S.items.find((x) => x.code === search);
    if (exact) { setQ(""); add(exact.id); return; }
    const matches = S.items.filter((x) =>
      x.name.toLowerCase().includes(search.toLowerCase()) || x.code.includes(search),
    );
    if (matches.length === 1) { setQ(""); add(matches[0].id); return; }
    modal(<BrowseModal initialQuery={search} />);
  };
  const charge = async (override?: { method?: string; paid?: number; reference?: string }) => {
    const sh = shift();
    if (!sh) return toast("Open your shift first (Shift tab)");
    if (!cart.length) return toast("Cart is empty");
    const method = override?.method || pay;
    const tnum = override?.paid ?? (+tn || 0);
    const ref = override?.reference ?? (rf || (method === "Credit" ? cust.n : ""));
    if (method === "Cash" && tnum < T.total) return toast("Cash received is less than total");
    if (method === "Credit" && !ref.trim()) return toast("Enter customer name for Credit");
    const methodType = S.co.pm?.find((item) => item.n === method)?.t || (method === "Cash" ? "cash" : method === "Credit" ? "credit" : "ref");
    if (methodType === "ref" && !ref.trim()) return toast("Enter reference number");
    const cu = { n: cust.n.trim(), a: cust.a.trim(), c: cust.c.trim(), t: cust.t.trim(), b: cust.b.trim() };
    const receiptNumber = uniqueId("S");
    let updated: typeof S;
    try {
      updated = await processPosSale({
        store: S, cashier: U!, shift: sh, receiptNumber, customer: cu, lines: cart.map((line) => ({ ...line })),
        discountType: disc.t === "p" ? "percent" : "fixed",
        discountInput: disc.t === "p" ? Math.min(Math.max(disc.v, 0), 100) : T.d,
        paymentMethod: method, paymentReference: ref, amountPaid: method === "Cash" ? tnum : T.total,
      });
    } catch (error) {
      return toast(error instanceof Error ? error.message : "Unable to process the sale.");
    }
    const sale = updated.sales.find((candidate) => candidate.id === receiptNumber);
    if (!sale) return toast("Sale was recorded, but Supabase did not return its receipt. Reload before retrying.");
    adoptStore(updated);
    if (updated.sales.length % 10 === 0) {
      snap(updated);
      await save();
    }
    if (pay === "Cash" && S.co.drw && drawerConnected()) drwOpen(toast);
    clearAll(); setDisc({ t: "p", v: 0 }); setQ(""); setTn(""); setRf(""); rerender();
    receipt(sale.id);
  };

  const cd = (k: keyof typeof cust, v: string) => setCust({ ...cust, [k]: v });
  const clearAll = () => {
    setCart([]); setCust(emptyCust()); setSelectedLine(0); setDisc({ t: "p", v: 0 }); setPay("Cash"); setTn(""); setRf("");
    setCustomerOpen(false);
    setSaleSlots((slots) => slots.map((slot, index) => index === currentSale ? emptySlot() : slot));
  };
  const switchSale = (nextSale: number) => {
    if (nextSale === currentSale) return;
    const updated = saleSlots.map((slot, index) => index === currentSale
      ? { cart: [...cart], cust: { ...cust, open: customerOpen }, disc: { ...disc }, pay, cash: tn, ref: rf }
      : slot);
    const target = updated[nextSale];
    setSaleSlots(updated);
    setCart(target.cart.map((line) => ({ ...line })));
    setCust({ ...target.cust });
    setDisc({ ...target.disc });
    setPay(target.pay);
    setTn(target.cash);
    setRf(target.ref);
    setCustomerOpen(!!target.cust.open);
    setSelectedLine(0);
    setQ("");
    setCurrentSale(nextSale);
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      const match = /^Digit([1-3])$/.exec(event.code);
      if (!match) return;
      event.preventDefault();
      switchSale(Number(match[1]) - 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
  const removeSelected = () => {
    if (!selectedLine) return toast("Tap an item row first");
    setCart(cart.filter((line) => line.id !== selectedLine));
    setSelectedLine(0);
  };
  const changeSelectedQty = () => {
    const line = cart.find((item) => item.id === selectedLine);
    if (!line) return toast("Tap an item row first");
    modal(<QtyModal line={line} />);
  };
  const setPercentDiscount = () => {
    modal(<DiscountModal kind="p" />);
  };
  const setFixedDiscount = () => {
    modal(<DiscountModal kind="m" />);
  };
  const initials = (name: string) => (name.trim().charAt(0) || "W").toUpperCase();
  const itemCode = (id: number) => S.items.find((item) => item.id === id)?.code || "";
  const reprint = () => {
    const latest = [...S.sales].reverse().find((sale) => !sale.void);
    if (!latest) return toast("No completed sale to reprint");
    receipt(latest.id);
  };
  const openCustomerScreen = () => {
    const popup = window.open("", "_blank", "popup,width=1280,height=720");
    if (!popup) return toast("Pop-ups are blocked. Allow pop-ups, then try again.");
    const C = S.co.cd?.mon;
    const accent = C?.accent || "#1565c0";
    const name = C?.name?.trim() || S.co.name;
    const promos = (C?.promos || "Ask about our PC build packages\nFree PC check-up with every service\nWe also repair laptops, printers and CCTV").split("\n").filter(Boolean);
    const logo = C?.lsrc === "custom" ? (C.logoData || "") : C?.lsrc === "none" ? "" : (S.co.logo || "");
    const rows = cart.map((line, index) => `<tr class="${line.id === selectedLine ? "hl" : ""}"><td class="num">${index + 1}</td><td>${line.name}</td><td class="q">${line.qty}</td><td class="r">${m2(line.price)}</td><td class="r amount">${m2(line.price * line.qty)}</td></tr>`).join("");
    const vat = vatCalc(S, cart, T.sub, T.total);
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Customer Display</title><style>
      :root{--ac:${accent};font-size:clamp(14px,1.45vw,30px)}*{box-sizing:border-box}html,body{height:100%;margin:0}body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#eef4fb;color:#10264a;display:flex;flex-direction:column;overflow:hidden}
      header{display:flex;align-items:center;gap:1rem;padding:.7rem 1.6rem;background:#fff;border-bottom:.2rem solid var(--ac)}#brand{display:flex;align-items:center;gap:.8rem;min-width:0;flex:1}#brand img{height:var(--lh,3.2rem);width:auto;max-width:40vw;object-fit:contain;background:#fff;border-radius:1rem;padding:.3rem}#brand b{font-size:1.7rem;color:var(--ac);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#clock{color:#5b6f8f;font-size:1rem}#fs{border:0;background:var(--ac);color:#fff;border-radius:.4rem;padding:.35rem .7rem;font-size:1rem}
      #view{flex:1;min-height:0;display:flex}.idle{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:2rem;gap:1rem;background:linear-gradient(135deg,var(--ac),color-mix(in srgb,var(--ac) 55%,#000));color:#fff}.bigl{max-height:9rem;max-width:60%;object-fit:contain;background:#fff;border-radius:1rem;padding:.7rem 1.2rem}.title{font-size:3.6rem;font-weight:700;line-height:1.1}.welcome{font-size:1.7rem;opacity:.92}.promo{margin-top:1.5rem;font-size:1.7rem;min-height:2.2em;padding:.8rem 1.6rem;border-radius:.8rem;background:#ffffff29}
      .sale{flex:1;display:grid;grid-template-columns:1fr 34%;min-height:0}.list{overflow:auto;background:#fff;margin:1rem 0 1rem 1rem;border-radius:.6rem;box-shadow:0 .1rem .6rem #0001}table{width:100%;border-collapse:collapse}th{position:sticky;top:0;background:var(--ac);color:#fff;text-align:left;padding:.7rem .8rem;font-size:.9rem}td{padding:.75rem .8rem;border-bottom:1px solid #e4edf8;font-size:1.25rem}.num{color:#8aa0bf;width:3rem}.q{text-align:center;width:6rem}.r{text-align:right;white-space:nowrap}.amount{font-weight:700}tr.hl td{background:color-mix(in srgb,var(--ac) 14%,#fff)}
      .side{margin:1rem;background:var(--ac);color:#fff;border-radius:.8rem;padding:1.4rem;display:flex;flex-direction:column;gap:.7rem;overflow:auto}.lb{letter-spacing:.14em;opacity:.85;font-size:.9rem}.amt{font-size:3.6rem;font-weight:300;line-height:1.05;word-break:break-all}.line{display:flex;justify-content:space-between;gap:1rem;font-size:1.05rem;opacity:.95}.paybox{margin-top:auto;background:#ffffff29;border-radius:.6rem;padding:1rem}.pm{font-weight:700;font-size:1.2rem}
      footer{padding:.6rem 1.6rem;background:#fff;color:#5b6f8f;text-align:center;font-size:1rem;border-top:1px solid #d5e2f2}${C?.footer ? "" : ";display:none"}@media(max-width:800px){.sale{grid-template-columns:1fr;grid-template-rows:1fr auto}.list{margin:.6rem}.side{margin:.6rem}}
    </style></head><body><header><div id="brand">${logo ? `<img src="${logo}" alt="">` : ""}<b>${name}</b></div><div id="clock"></div><button id="fs" title="Full screen">⛶</button></header><div id="view">${cart.length ? `<div class="sale"><div class="list"><table><thead><tr><th>#</th><th>Item</th><th class="q">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table></div><div class="side"><small class="lb">TOTAL AMOUNT</small><div class="amt">${m2(T.total)}</div><div class="line"><span>${n} item${n === 1 ? "" : "s"}</span><span>Subtotal ${m2(T.sub)}</span></div>${T.d ? `<div class="line"><span>Discount</span><b>-${m2(T.d)}</b></div>` : ""}${C?.vat !== false ? `<div class="line"><span>VAT included</span><span>${m2(vat)}</span></div>` : ""}<div class="paybox"><div class="pm">Payment: ${pay}</div></div></div></div>` : `<div class="idle">${logo && C?.lidle !== false ? `<img class="bigl" src="${logo}" alt="">` : ""}<div class="title">${C?.title || "Welcome!"}</div><div class="welcome">${C?.welcome || "Thank you for shopping with us."}</div><div class="promo" id="promo"></div></div>`}</div><footer>${C?.footer || ""}</footer><script>
      const promos=${JSON.stringify(promos)},clock=document.getElementById("clock"),fs=document.getElementById("fs");let pi=0;
      function tick(){const d=new Date();clock.textContent=d.toLocaleString("en-PH",{weekday:"long",year:"numeric",month:"long",day:"numeric",hour:"2-digit",minute:"2-digit"})}tick();setInterval(tick,1000);
      ${cart.length ? "" : `const promo=document.getElementById("promo");function rotate(){promo.textContent=promos[pi%promos.length]||"";pi++}rotate();setInterval(rotate,${Math.max(2,C?.secs||6)}*1000);`}
      fs.onclick=()=>document.documentElement.requestFullscreen?.();
    </script></body></html>`);
    popup.document.close();
  };
  const payNow = async () => {
    if (!cart.length) return toast("Cart is empty");
    if (!shift()) return toast("Open your shift first (Shift tab)");
    modal(<PaymentModal total={T.total} charge={charge} />);
  };
  const n = cart.reduce((sum, line) => sum + line.qty, 0);
  const documentNumber = `S${String(S.sid).padStart(6, "0")}`;
  const search = q.trim();
  const searchMatches = search
    ? S.items.filter((item) =>
        item.name.toLowerCase().includes(search.toLowerCase()) || item.code.includes(search),
      ).slice(0, 8)
    : [];

  return (
    <div className="xp">
      <div className="xp-top">
        <div className="xp-brand">
          {S.co.logo ? <LogoImg h={54} /> : null}
          <div><b>{S.co.name}</b><small>POINT OF SALE</small></div>
        </div>
        <div className="xp-tot"><small>TOTAL</small><div className="xp-amt">{m2(T.total)}</div><div className="xp-sub">Subtotal {m2(T.sub)} · Discount -{m2(T.d)} · VAT {m2(vatCalc(S, cart, T.sub, T.total))}</div></div>
      </div>
      <div className="xp-info">
        <div><small>DOCUMENT</small><b className="xp-doc">{documentNumber}</b></div>
        <div><small>CASHIER</small><span className="av">{initials(U?.n || "")}</span><b>{U?.n}</b></div>
        <div><small>CUSTOMER</small><span className="av">{initials(cust.n || "")}</span><b>{cust.n || "Walk-in customer"}</b></div>
        <div><small>PAYMENT</small><b>{pay}</b></div>
        <div><small>SHIFT</small><b style={{ color: shift() ? "#15803d" : "#c0392b" }}>{shift() ? "Open" : "Not open"}</b></div>
      </div>
      <div className="xp-tabs np">
        {saleSlots.map((slot, index) => {
          const current = index === currentSale;
          const data = current ? { cart, cust, disc } : slot;
          const count = data.cart.reduce((sum, line) => sum + line.qty, 0);
          const subtotal = data.cart.reduce((sum, line) => sum + line.price * line.qty, 0);
          let discount = data.disc.t === "p"
            ? subtotal * Math.min(Math.max(data.disc.v, 0), 100) / 100
            : Math.min(Math.max(data.disc.v, 0), subtotal);
          discount = Math.round(discount * 100) / 100;
          const waitingTotal = m2(Math.round((subtotal - discount) * 100) / 100);
          return (
            <button key={index} className={`xp-tab ${current ? "on" : ""} ${count && !current ? "has" : ""}`} onClick={() => switchSale(index)} title={`Alt+${index + 1}`}>
              Sale {index + 1}{count && !current ? " · waiting" : ""}
              <small>{count ? `${data.cust.n || "Walk-in"} · ${count} item${count > 1 ? "s" : ""} · ${waitingTotal}` : "Empty"}</small>
            </button>
          );
        })}
      </div>
      <div className="xp-main">
        <div className="xp-left">
          <div className="xp-search">
            <Search className="xp-search-icon size-4" aria-hidden="true" />
            <Input ref={sc} className="sc xp-sc pl-10" placeholder="Scan barcode or type item name, then press Enter…" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onScanKey} />
            {searchMatches.length > 0 && (
              <div className="xp-search-results">
                {searchMatches.map((item) => (
                  <Button key={item.id} type="button" variant="ghost" className="xp-search-result h-auto w-full justify-between rounded-none border-b border-border px-3 py-2 text-left" onClick={() => { setQ(""); add(item.id); sc.current?.focus(); }}>
                    <span><b>{item.name}</b><small>{item.code} · Stock: {item.stock}</small></span>
                    <b className="p">{m2(item.price)}</b>
                  </Button>
                ))}
              </div>
            )}
          </div>
          {customerOpen && (
            <details className="cdn" open onToggle={(e) => setCustomerOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary>👤 Customer details (optional)</summary>
              <Input placeholder="Name / Company" value={cust.n} onChange={(e) => cd("n", e.target.value)} />
              <Input placeholder="Address" value={cust.a} onChange={(e) => cd("a", e.target.value)} />
              <Input placeholder="Contact No." value={cust.c} onChange={(e) => cd("c", e.target.value)} />
              <Input placeholder="TIN" value={cust.t} onChange={(e) => cd("t", e.target.value)} />
              <Input placeholder="Business Style" value={cust.b} onChange={(e) => cd("b", e.target.value)} />
            </details>
          )}
          <div className="xp-tbl">
            <table>
              <thead><tr><th>ITEM ID</th><th>DESCRIPTION</th><th style={{ textAlign: "center" }}>QUANTITY</th><th className="r">PRICE</th><th>TAX</th><th className="r">TOTAL</th><th /></tr></thead>
              <tbody>{cart.map((line) => (
                <tr key={line.id} data-id={line.id} className={selectedLine === line.id ? "sel" : ""} onClick={() => setSelectedLine(selectedLine === line.id ? 0 : line.id)}>
                  <td>{itemCode(line.id)}</td>
                  <td>{line.name}{line.op != null && line.op !== line.price ? <><br /><small>list {m2(line.op)}</small></> : null}</td>
                  <td style={{ whiteSpace: "nowrap", textAlign: "center" }}>
                    <Button variant="outline" size="icon-sm" aria-label={`Decrease ${line.name} quantity`} onClick={(e) => { e.stopPropagation(); qty(line.id, -1); }}><Minus /></Button>{" "}<b>{line.qty}</b>{" "}
                    <Button variant="outline" size="icon-sm" aria-label={`Increase ${line.name} quantity`} onClick={(e) => { e.stopPropagation(); qty(line.id, 1); }}><Plus /></Button>
                  </td>
                  <td className="r">{m2(line.price)}</td><td>{line.tx || "T"}</td><td className="r"><b>{m2(line.price * line.qty)}</b></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {isSvc(S, line) && <Button variant="outline" size="icon-sm" onClick={(e) => { e.stopPropagation(); modal(<EditLine id={line.id} />); }} title="Edit service" aria-label={`Edit ${line.name}`}><Pencil /></Button>}
                    {" "}<Button variant="destructive" size="icon-sm" onClick={(e) => { e.stopPropagation(); setCart(cart.filter((item) => item.id !== line.id)); if (selectedLine === line.id) setSelectedLine(0); }} title="Remove item" aria-label={`Remove ${line.name}`}><X /></Button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
            {!cart.length && <div className="xp-vac"><div style={{ fontSize: 46 }}>📷</div><b>Ready to scan</b><small>Scanned items will appear here</small></div>}
          </div>
        </div>
        <div className="xp-tiles">
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={clearAll} title="New Sale"><em>F1</em><span><Plus className="size-5" /></span>New Sale</Button>
          <Button className="xp-t go h-auto flex-col gap-1.5 whitespace-normal px-2 py-2 text-xs" onClick={payNow} title="Pay"><em>F2</em><span><ShoppingCart className="size-5" /></span>Pay</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={reprint} title="Reprint Receipt"><em>F3</em><span><Printer className="size-5" /></span>Reprint Receipt</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={removeSelected} title="Delete Item"><em>F4</em><span><Trash2 className="size-5" /></span>Delete Item</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={() => modal(<CustomerModal />)} title="Set Customer"><em>F5</em><span><UserRound className="size-5" /></span>Set Customer</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={changeSelectedQty} title="Change Qty"><em>F6</em><span><Hash className="size-5" /></span>Change Qty</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={() => setPay("Credit")} title="Credit Sale"><em>F7</em><span><WalletCards className="size-5" /></span>Credit Sale</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={setPercentDiscount} title="Discount Percent"><em>F8</em><span><Percent className="size-5" /></span>Discount %</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={setFixedDiscount} title="Discount Amount"><em>F9</em><span><BadgePercent className="size-5" /></span>Discount Amount</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={() => modal(<BrowseModal />)} title="Browse Items"><em>F10</em><span><LayoutGrid className="size-5" /></span>Browse Items</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={() => drwOpen(toast)} title="Open Drawer"><em>F11</em><span><Banknote className="size-5" /></span>Open Drawer</Button>
          <Button variant="outline" className="xp-t h-auto flex-col gap-1.5 whitespace-normal border-border bg-card px-2 py-2 text-xs" onClick={() => setV("shift")} title="Shift"><em>F12</em><span><Clock3 className="size-5" /></span>Shift</Button>
        </div>
      </div>
      <div className="xp-bar">
        <div>Prices include VAT ({vr(S)}%)<br />Item count : {n}</div>
        <div><Button variant="outline" size="sm" onClick={openCustomerScreen}><Monitor /> Customer screen</Button></div>
        <div style={{ textAlign: "right" }}>
          <span>{clock.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })} {clock.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })}</span>
          <br />User : {U?.n} ({U?.r})
        </div>
      </div>
    </div>
  );
}
