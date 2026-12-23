"use client";
import { useEffect, useRef, useState } from "react";
import { emptyCust, snap, useApp } from "@/lib/store";
import { drawerConnected, drwOpen } from "@/lib/drawer";
import { m2, vatCalc, vr } from "@/lib/utils";
import type { Cust, Line } from "@/lib/types";
import { getNextReceiptNumber, processPosSale } from "@/lib/supabase/repository";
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
  documentNumber: string;
}

const emptySlot = (documentNumber = ""): SaleSlot => ({
  cart: [],
  cust: { n: "", a: "", c: "", t: "", b: "", open: false },
  disc: { t: "p", v: 0 },
  pay: "Cash",
  cash: "",
  ref: "",
  documentNumber,
});

const formatDocumentNumber = (sequence: number) => `S${String(sequence).padStart(6, "0")}`;
const documentSequence = (documentNumber: string) => {
  const match = /^S([0-9]+)$/.exec(documentNumber);
  return match ? Number(match[1]) : null;
};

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
    <div className="flex flex-col gap-1 text-foreground" style={{ minWidth: "min(380px,86vw)" }}>
      <h2>Edit service for this sale</h2>
      <label>Description</label><textarea rows={3} style={{ width: "100%" }} value={n} onChange={(e) => setN(e.target.value)} />
      <label>Price ₱ (each)</label><Input type="number" min={0} step="0.01" style={{ width: "100%" }} value={p} onChange={(e) => setP(e.target.value)} />
      <p><small>Only this sale changes. The inventory price stays {m2(l.op ?? l.price)}.</small></p>
      <div className="mt-3 flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button onClick={apply}>Apply</Button></div>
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
    <div className="flex flex-col gap-1 text-foreground" style={{ minWidth: "min(320px,90vw)" }}>
      <h2>Change quantity</h2><p>{line.name}</p>
      <Input type="number" min={0} step={1} inputMode="numeric" style={{ width: "100%", fontSize: 22 }} value={value} onChange={(e) => setValue(Math.floor(+e.target.value || 0))} onKeyDown={(e) => e.key === "Enter" && apply()} />
      <div className="mt-3 flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button onClick={apply}>Apply</Button></div>
    </div>
  );
}

function DiscountModal({ kind }: { kind: "p" | "m" }) {
  const { disc, setDisc, closeM, toast } = useApp();
  const [value, setValue] = useState(disc.t === kind && disc.v !== 0 ? String(disc.v) : "");
  const apply = () => {
    const discount = value === "" ? 0 : Number(value);
    if (!Number.isFinite(discount) || discount < 0) return toast("Enter a valid discount");
    if (kind === "p" && discount > 100) return toast("Percent cannot be more than 100");
    setDisc({ t: kind, v: discount });
    closeM();
  };
  return (
    <div className="flex flex-col gap-1 text-foreground" style={{ minWidth: "min(320px,90vw)" }}>
      <h2>{kind === "p" ? "Discount %" : "Discount amount ₱"}</h2>
      <Input type="number" min={0} step="any" inputMode="decimal" style={{ width: "100%", fontSize: 22 }} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && apply()} />
      <div className="mt-3 flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => { setDisc({ t: kind, v: 0 }); closeM(); }}>Remove discount</Button><Button onClick={apply}>Apply</Button></div>
    </div>
  );
}

function CustomerModal() {
  const { cust, setCust, closeM } = useApp();
  const [n, setN] = useState(cust.n), [a, setA] = useState(cust.a), [c, setC] = useState(cust.c), [t, setT] = useState(cust.t), [b, setB] = useState(cust.b);
  const apply = () => { setCust({ n, a, c, t, b, open: true }); closeM(); };
  return (
    <div className="flex flex-col gap-1 text-foreground" style={{ minWidth: "min(380px,92vw)" }}>
      <h2>Customer</h2>
      <label>Name / Company</label><Input style={{ width: "100%" }} value={n} onChange={(e) => setN(e.target.value)} />
      <label>Address</label><Input style={{ width: "100%" }} value={a} onChange={(e) => setA(e.target.value)} />
      <label>Contact No.</label><Input style={{ width: "100%" }} value={c} onChange={(e) => setC(e.target.value)} />
      <label>TIN</label><Input style={{ width: "100%" }} value={t} onChange={(e) => setT(e.target.value)} />
      <label>Business Style</label><Input style={{ width: "100%" }} value={b} onChange={(e) => setB(e.target.value)} />
      <div className="mt-3 flex justify-end gap-2"><Button variant="outline" onClick={() => { setCust(emptyCust()); closeM(); }}>Clear</Button><Button onClick={apply}>Save</Button></div>
    </div>
  );
}

function BrowseModal({ initialQuery = "" }: { initialQuery?: string }) {
  const { S, cart, setCart, toast } = useApp();
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("");
  const categories = [...new Set(S.items.map((item) => item.cat).filter(Boolean))];
  const otherCategories = categories.filter((cat) => /^others?$/i.test(cat.trim()));
  const cats = ["", ...categories.filter((cat) => !/^others?$/i.test(cat.trim())), ...otherCategories];
  const filtered = S.items.filter((item) => (!category || item.cat === category) && (!query || item.name.toLowerCase().includes(query.toLowerCase()) || item.code.includes(query)));
  const add = (id: number) => {
    const item = S.items.find((x) => x.id === id);
    if (!item) return;
    const line = cart.find((x) => x.id === id);
    if ((line?.qty || 0) + 1 > item.stock) return toast("Not enough stock: " + item.name);
    setCart(line ? cart.map((x) => x.id === id ? { ...x, qty: x.qty + 1 } : x) : [...cart, { id, name: item.name, price: item.price, op: item.price, cost: item.cost || 0, qty: 1, tx: item.tx || "T", sn: item.sn || "", w: item.w || "" }]);
  };
  return (
    <div className="browse-items-modal flex min-h-0 min-w-0 flex-col gap-4 text-foreground">
      <div className="flex shrink-0 flex-col gap-4">
        <div className="pr-8">
          <h2 className="m-0 text-lg font-semibold">Items</h2>
          <p className="mt-1 text-sm text-muted-foreground">Search the catalog or choose a category.</p>
        </div>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search items by name or barcode" className="h-11 !pl-10" placeholder="Search name or barcode…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">{cats.map((cat) => <Button key={cat} size="sm" variant={category === cat ? "default" : "outline"} className="max-w-full whitespace-normal text-left" onClick={() => setCategory(cat)}>{cat || "All"}</Button>)}</div>
      </div>
      <div className="grid min-h-0 min-w-0 grid-cols-1 gap-3 overflow-x-hidden overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3" style={{ maxHeight: "56vh" }}>
        {filtered.map((item) => <Button key={item.id} variant="outline" aria-label={`Add ${item.name} to cart`} className="h-auto min-h-28 w-full min-w-0 flex-col items-start gap-2 overflow-hidden rounded-xl p-3 text-left whitespace-normal" onClick={() => add(item.id)}>
          <span className="line-clamp-3 w-full min-w-0 break-words text-sm leading-5 font-semibold [overflow-wrap:anywhere]">{item.name}</span>
          <span className="w-full min-w-0 font-semibold text-primary">{m2(item.price)}</span>
          <span className="w-full min-w-0 text-xs text-muted-foreground">Stock: {item.stock}</span>
        </Button>)}
        {!filtered.length && <p className="col-span-full rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">No items match your search.</p>}
      </div>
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
    <div className="flex flex-col gap-1 text-foreground" style={{ width: "min(430px,94vw)" }}>
      <h2>Pay</h2>
      <div className="mb-3 rounded-lg border border-border bg-muted px-3.5 py-3"><small className="block text-muted-foreground">Amount due</small><b className="block text-3xl text-primary">{m2(total)}</b></div>
      <label>Payment method</label>
      <div className="mb-2 grid grid-cols-2 gap-2">{methods.map((item) => <Button key={item.n} variant={current === item.n ? "default" : "outline"} onClick={() => setPay(item.n)}>{item.n}</Button>)}</div>
      {type === "cash" ? <>
        <label>Cash received</label><Input type="number" inputMode="decimal" style={{ width: "100%", fontSize: 22 }} value={cash} onChange={(e) => setCash(e.target.value)} />
        <div className="my-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5">{[0, 100, 200, 500, 1000].map((amount) => <Button key={amount} variant="outline" size="sm" onClick={() => setCash(amount ? String((+cash || 0) + amount) : String(total))}>{amount ? "+" + amount : "Exact"}</Button>)}</div>
        <p style={{ margin: "6px 0" }}>Change: <b style={{ fontSize: 22 }}>{m2(change)}</b></p>
      </> : type === "credit" ? <>
        <label>Customer name</label><Input style={{ width: "100%" }} value={reference || cust.n} onChange={(e) => setReference(e.target.value)} />
      </> : <>
        <label>Reference no.{type === "refopt" ? " (optional)" : ""}</label><Input style={{ width: "100%" }} inputMode="numeric" value={reference} onChange={(e) => setReference(e.target.value)} />
      </>}
      <div className="mt-2 grid grid-cols-3 gap-1.5 [&_button]:h-12 [&_button]:text-lg [&_button]:font-semibold">{["7","8","9","4","5","6","1","2","3",".","0","<"].map((key) => <Button key={key} variant="outline" onClick={() => keypad(key)}>{key === "<" ? "⌫" : key}</Button>)}<Button variant="outline" className="col-span-full min-h-10 text-base" onClick={() => keypad("C")}>Clear entry</Button></div>
      <div className="mt-3 flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button onClick={submit}>Charge {m2(total)}</Button></div>
    </div>
  );
}

export default function PosView() {
  const { S, U, cart, setCart, cust, setCust, disc, setDisc, pay, setPay, shift, setV, save, adoptStore, rerender, toast, modal } = useApp();
  const { receipt } = useReceipt();
  const [q, setQ] = useState(""), [tn, setTn] = useState(""), [rf, setRf] = useState("");
  const [selectedLine, setSelectedLine] = useState<number>(0);
  const [draggedLineId, setDraggedLineId] = useState(0);
  const [dropLineId, setDropLineId] = useState(0);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [currentSale, setCurrentSale] = useState(0);
  const [saleSlots, setSaleSlots] = useState<SaleSlot[]>(() => [
    emptySlot(formatDocumentNumber(S.sid)),
    emptySlot(formatDocumentNumber(S.sid + 1)),
    emptySlot(formatDocumentNumber(S.sid + 2)),
  ]);
  const [clock, setClock] = useState(() => new Date());
  const sc = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!matchMedia("(pointer:coarse)").matches) sc.current?.focus(); }, []);

  const reorderCart = (draggedId: number, targetId: number) => {
    if (draggedId === targetId) return;
    const fromIndex = cart.findIndex((line) => line.id === draggedId);
    const targetIndex = cart.findIndex((line) => line.id === targetId);
    if (fromIndex < 0 || targetIndex < 0) return;
    const next = [...cart];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(fromIndex < targetIndex ? targetIndex - 1 : targetIndex, 0, moved);
    setCart(next);
  };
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
    let receiptNumber: string;
    let processed: Awaited<ReturnType<typeof processPosSale>>;
    try {
      receiptNumber = await getNextReceiptNumber();
      processed = await processPosSale({
        store: S, cashier: U!, shift: sh, receiptNumber, customer: cu, lines: cart.map((line) => ({ ...line })),
        discountType: disc.t === "p" ? "percent" : "fixed",
        discountInput: disc.t === "p" ? Math.min(Math.max(disc.v, 0), 100) : T.d,
        paymentMethod: method, paymentReference: ref, amountPaid: method === "Cash" ? tnum : T.total,
      });
    } catch (error) {
      return toast(error instanceof Error ? error.message : "Unable to process the sale.");
    }
    const updated = processed.store;
    const sale = updated.sales.find((candidate) => candidate.id === processed.receiptNumber);
    if (!sale) return toast("Sale was recorded, but Supabase did not return its receipt. Reload before retrying.");
    adoptStore(updated);
    toast("Sale saved: " + sale.id, "success");
    if (updated.sales.length % 10 === 0) {
      snap(updated);
      await save();
    }
    if (pay === "Cash" && S.co.drw && drawerConnected()) drwOpen(toast);
    clearAll(processed.receiptNumber, receiptNumber); setDisc({ t: "p", v: 0 }); setQ(""); setTn(""); setRf(""); rerender();
    receipt(sale.id);
  };

  const cd = (k: keyof typeof cust, v: string) => setCust({ ...cust, [k]: v });
  const clearAll = (completedDocumentNumber?: string, checkedDocumentNumber?: string) => {
    setCart([]); setCust(emptyCust()); setSelectedLine(0); setDisc({ t: "p", v: 0 }); setPay("Cash"); setTn(""); setRf("");
    setCustomerOpen(false);
    setSaleSlots((slots) => {
      const currentSlot = slots[currentSale];
      const completedSequence = completedDocumentNumber ? documentSequence(completedDocumentNumber) : null;
      const currentSequence = documentSequence(currentSlot.documentNumber);
      const checkedSequence = checkedDocumentNumber ? documentSequence(checkedDocumentNumber) : null;
      if (completedSequence == null || currentSequence == null) {
        return slots.map((slot, index) => index === currentSale ? emptySlot(slot.documentNumber) : slot);
      }
      if (checkedSequence != null && checkedSequence !== currentSequence) {
        return slots.map((slot, index) => index === currentSale
          ? emptySlot(formatDocumentNumber(completedSequence + 1))
          : slot);
      }
      let nextSequence = completedSequence + 1;
      const updated = slots.map((slot, index) => {
        if (index === currentSale) return emptySlot();
        if (completedSequence !== currentSequence) {
          const documentNumber = formatDocumentNumber(nextSequence++);
          return { ...slot, documentNumber };
        }
        return slot;
      });
      updated[currentSale] = emptySlot(formatDocumentNumber(
        completedSequence === currentSequence
          ? Math.max(...slots.map((slot) => documentSequence(slot.documentNumber) || 0)) + 1
          : nextSequence,
      ));
      return updated;
    });
  };
  const switchSale = (nextSale: number) => {
    if (nextSale === currentSale) return;
    const updated = saleSlots.map((slot, index) => index === currentSale
      ? { ...slot, cart: [...cart], cust: { ...cust, open: customerOpen }, disc: { ...disc }, pay, cash: tn, ref: rf }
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
    const customerName = cust.n.trim().toLocaleLowerCase();
    if (!customerName) return toast("Input customer first");
    const currentCustomer = {
      n: customerName,
      a: cust.a.trim().toLocaleLowerCase(),
      c: cust.c.trim().toLocaleLowerCase(),
      t: cust.t.trim().toLocaleLowerCase(),
      b: cust.b.trim().toLocaleLowerCase(),
    };
    const latest = [...S.sales].reverse().find((sale) => {
      if (sale.void) return false;
      const saleCustomer = sale.cust || {};
      if ((saleCustomer.n || "").trim().toLocaleLowerCase() !== currentCustomer.n) return false;
      return (["a", "c", "t", "b"] as const).every((field) =>
        !currentCustomer[field] || (saleCustomer[field] || "").trim().toLocaleLowerCase() === currentCustomer[field],
      );
    });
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
      #view{flex:1;min-height:0;display:flex}.idle{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:2rem;gap:1rem;background:linear-gradient(135deg,var(--ac),color-mix(in srgb,var(--ac) 55%,#000));color:#fff}.title{font-size:3.6rem;font-weight:700;line-height:1.1}.welcome{font-size:1.7rem;opacity:.92}.promo{margin-top:1.5rem;font-size:1.7rem;min-height:2.2em;padding:.8rem 1.6rem;border-radius:.8rem;background:#ffffff29}
      .sale{flex:1;display:grid;grid-template-columns:1fr 34%;min-height:0}.list{overflow:auto;background:#fff;margin:1rem 0 1rem 1rem;border-radius:.6rem;box-shadow:0 .1rem .6rem #0001}table{width:100%;border-collapse:collapse}th{position:sticky;top:0;background:var(--ac);color:#fff;text-align:left;padding:.7rem .8rem;font-size:.9rem}td{padding:.75rem .8rem;border-bottom:1px solid #e4edf8;font-size:1.25rem}.num{color:#8aa0bf;width:3rem}.q{text-align:center;width:6rem}.r{text-align:right;white-space:nowrap}.amount{font-weight:700}tr.hl td{background:color-mix(in srgb,var(--ac) 14%,#fff)}
      .side{margin:1rem;background:var(--ac);color:#fff;border-radius:.8rem;padding:1.4rem;display:flex;flex-direction:column;gap:.7rem;overflow:auto}.lb{letter-spacing:.14em;opacity:.85;font-size:.9rem}.amt{font-size:3.6rem;font-weight:300;line-height:1.05;word-break:break-all}.line{display:flex;justify-content:space-between;gap:1rem;font-size:1.05rem;opacity:.95}.paybox{margin-top:auto;background:#ffffff29;border-radius:.6rem;padding:1rem}.pm{font-weight:700;font-size:1.2rem}
      footer{padding:.6rem 1.6rem;background:#fff;color:#5b6f8f;text-align:center;font-size:1rem;border-top:1px solid #d5e2f2}${C?.footer ? "" : ";display:none"}@media(max-width:800px){.sale{grid-template-columns:1fr;grid-template-rows:1fr auto}.list{margin:.6rem}.side{margin:.6rem}}
    </style></head><body><header><div id="brand">${logo ? `<img src="${logo}" alt="">` : ""}<b>${name}</b></div><div id="clock"></div><button id="fs" title="Full screen">⛶</button></header><div id="view">${cart.length ? `<div class="sale"><div class="list"><table><thead><tr><th>#</th><th>Item</th><th class="q">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table></div><div class="side"><small class="lb">TOTAL AMOUNT</small><div class="amt">${m2(T.total)}</div><div class="line"><span>${n} item${n === 1 ? "" : "s"}</span><span>Subtotal ${m2(T.sub)}</span></div>${T.d ? `<div class="line"><span>Discount</span><b>-${m2(T.d)}</b></div>` : ""}${C?.vat !== false ? `<div class="line"><span>VAT included</span><span>${m2(vat)}</span></div>` : ""}<div class="paybox"><div class="pm">Payment: ${pay}</div></div></div></div>` : `<div class="idle"><div class="title">${C?.title || "Welcome!"}</div><div class="welcome">${C?.welcome || "Thank you for shopping with us."}</div><div class="promo" id="promo"></div></div>`}</div><footer>${C?.footer || ""}</footer><script>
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
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        const functionKey = /^F([1-9]|1[0-2])$/.exec(event.key || event.code);
        if (functionKey) {
          event.preventDefault();
          switch (Number(functionKey[1])) {
            case 1: clearAll(); break;
            case 2: payNow(); break;
            case 3: reprint(); break;
            case 4: removeSelected(); break;
            case 5: modal(<CustomerModal />); break;
            case 6: changeSelectedQty(); break;
            case 7: setPercentDiscount(); break;
            case 8: setFixedDiscount(); break;
            case 9: setPay("Credit"); break;
            case 10: modal(<BrowseModal />); break;
            case 11: drwOpen(toast); break;
            case 12: setV("shift"); break;
          }
          return;
        }
      }
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      const match = /^Digit([1-3])$/.exec(event.code);
      if (!match) return;
      event.preventDefault();
      switchSale(Number(match[1]) - 1);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  });
  const n = cart.reduce((sum, line) => sum + line.qty, 0);
  const documentNumber = saleSlots[currentSale]?.documentNumber || formatDocumentNumber(S.sid);
  const search = q.trim();
  const searchMatches = search
    ? S.items.filter((item) =>
        item.name.toLowerCase().includes(search.toLowerCase()) || item.code.includes(search),
      ).slice(0, 8)
    : [];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-muted text-foreground">
      <div className="flex min-h-[92px] items-center justify-between gap-4 border-b border-border bg-card px-5 py-3.5 max-[720px]:min-h-[70px] max-[720px]:px-3 max-[720px]:py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0"><b className="block overflow-hidden text-ellipsis whitespace-nowrap text-xl leading-tight max-[720px]:max-w-[140px] max-[720px]:text-base">{S.co.name}</b><small className="mt-1 block text-[0.68rem] font-semibold tracking-[0.16em] text-muted-foreground max-[720px]:hidden">POINT OF SALE</small></div>
        </div>
        <div className="shrink-0 text-right"><small className="mb-1 block text-[0.68rem] font-semibold tracking-wide text-muted-foreground max-[720px]:hidden">TOTAL</small><div className="text-[clamp(30px,4vw,48px)] font-bold leading-none tracking-tight text-primary max-[420px]:text-[26px]">{m2(T.total)}</div><div className="mt-1 flex justify-end gap-4 text-xs text-muted-foreground max-[720px]:hidden"><span>Subtotal {m2(T.sub)}</span><span>Discount -{m2(T.d)}</span><span>VAT {m2(vatCalc(S, cart, T.sub, T.total))}</span></div></div>
      </div>
      <div className="flex min-h-16 items-center justify-between gap-x-5 gap-y-2 overflow-x-auto border-b border-border bg-card px-5 py-2.5 max-[720px]:justify-start max-[720px]:px-3 [&>div]:min-w-0 [&_small]:mb-1 [&_small]:block [&_small]:text-[0.68rem] [&_small]:font-semibold [&_small]:tracking-wide [&_small]:text-muted-foreground [&_b]:text-sm [&_.av]:mr-2 [&_.av]:inline-flex [&_.av]:size-[26px] [&_.av]:items-center [&_.av]:justify-center [&_.av]:rounded-full [&_.av]:border [&_.av]:border-border [&_.av]:bg-secondary [&_.av]:text-xs [&_.av]:font-semibold [&_.av]:text-secondary-foreground [&_.av]:align-middle max-[720px]:[&>div:nth-child(2)]:hidden max-[420px]:[&>div:nth-child(4)]:hidden">
        <div><small>DOCUMENT</small><b className="text-primary">{documentNumber}</b></div>
        <div><small>CASHIER</small><span className="mr-2 inline-flex size-[26px] items-center justify-center rounded-full border border-border bg-secondary text-xs font-semibold text-secondary-foreground align-middle">{initials(U?.n || "")}</span><b>{U?.n}</b></div>
        <div><small>CUSTOMER</small><span className="mr-2 inline-flex size-[26px] items-center justify-center rounded-full border border-border bg-secondary text-xs font-semibold text-secondary-foreground align-middle">{initials(cust.n || "")}</span><b>{cust.n || "Walk-in customer"}</b></div>
        <div><small>PAYMENT</small><b>{pay}</b></div>
        <div><small>SHIFT</small><b className={shift() ? "text-[var(--ok)]" : "text-destructive"}>{shift() ? "Open" : "Not open"}</b></div>
      </div>
      <div className="flex gap-2 px-3.5 pt-3 max-[720px]:gap-1.5 max-[720px]:px-2 max-[720px]:pt-2 print:hidden">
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
            <Button key={index} variant={current ? "secondary" : "outline"} className={`h-auto min-w-0 max-w-[320px] flex-1 flex-col items-start rounded-lg px-3 py-2 text-left text-xs font-semibold max-[720px]:px-2 ${current ? "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15" : count ? "border-amber-400/50" : ""}`} onClick={() => switchSale(index)} title={`Alt+${index + 1}`}>
              <span>{`Sale ${index + 1}${count && !current ? " · waiting" : ""}`}</span>
              <small className={`mt-0.5 block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[0.68rem] font-normal ${current ? "text-primary/80" : "text-muted-foreground"}`}>{count ? `${data.cust.n || "Walk-in"} · ${count} item${count > 1 ? "s" : ""} · ${waitingTotal}` : "Empty"}</small>
            </Button>
          );
        })}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_264px] gap-3 p-3 max-[960px]:grid-cols-[minmax(0,1fr)_230px] max-[720px]:grid-cols-1 max-[720px]:grid-rows-[minmax(240px,1fr)_auto] max-[720px]:gap-2.5 max-[720px]:p-2">
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="relative z-10 mb-2.5">
            <Input ref={sc} className="h-11 pl-3 text-base" placeholder="Scan barcode or type item name, then press Enter…" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onScanKey} />
            {searchMatches.length > 0 && (
              <div className="absolute left-0 right-0 top-[calc(100%-1px)] max-h-[280px] overflow-y-auto rounded-b-lg border border-border bg-popover shadow-xl">
                {searchMatches.map((item) => (
                  <Button key={item.id} type="button" variant="ghost" className="h-auto w-full justify-between rounded-none border-b border-border px-3 py-2 text-left" onClick={() => { setQ(""); add(item.id); sc.current?.focus(); }}>
                    <span className="flex min-w-0 flex-col"><b>{item.name}</b><small className="text-muted-foreground">{item.code} · Stock: {item.stock}</small></span>
                    <b className="font-semibold text-primary">{m2(item.price)}</b>
                  </Button>
                ))}
              </div>
            )}
          </div>
          {customerOpen && (
            <details className="my-2 rounded-lg border border-dashed border-border bg-muted p-2.5" open onToggle={(e) => setCustomerOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary className="cursor-pointer font-medium">👤 Customer details (optional)</summary>
              <Input placeholder="Name / Company" value={cust.n} onChange={(e) => cd("n", e.target.value)} />
              <Input placeholder="Address" value={cust.a} onChange={(e) => cd("a", e.target.value)} />
              <Input placeholder="Contact No." value={cust.c} onChange={(e) => cd("c", e.target.value)} />
              <Input placeholder="TIN" value={cust.t} onChange={(e) => cd("t", e.target.value)} />
              <Input placeholder="Business Style" value={cust.b} onChange={(e) => cd("b", e.target.value)} />
            </details>
          )}
          <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-border bg-card max-[720px]:min-h-[220px] max-[720px]:max-h-[48vh] [&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:whitespace-nowrap [&_th]:bg-muted [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-[0.68rem] [&_th]:tracking-wide [&_td]:px-2.5 [&_td]:py-2 [&_td]:text-[0.82rem] max-[720px]:[&_th]:p-2 max-[720px]:[&_td]:p-2">
            <table>
              <thead><tr><th>ITEM ID</th><th>DESCRIPTION</th><th>QUANTITY</th><th>PRICE</th><th>TAX</th><th>TOTAL</th><th /></tr></thead>
              <tbody>{cart.map((line) => (
                <tr key={line.id} data-id={line.id} draggable className={`cursor-pointer ${selectedLine === line.id ? "bg-primary/10" : ""} ${draggedLineId === line.id ? "opacity-50" : ""} ${dropLineId === line.id && draggedLineId !== line.id ? "border-t-2 border-t-primary" : ""} hover:bg-accent/70`} onClick={() => setSelectedLine(selectedLine === line.id ? 0 : line.id)} onDragStart={(e) => { if ((e.target as HTMLElement).closest("button")) { e.preventDefault(); return; } e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(line.id)); setDraggedLineId(line.id); setDropLineId(0); }} onDragEnd={() => { setDraggedLineId(0); setDropLineId(0); }} onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDropLineId(line.id); }} onDrop={(e) => { e.preventDefault(); const draggedId = Number(e.dataTransfer.getData("text/plain")); reorderCart(draggedId, line.id); setDraggedLineId(0); setDropLineId(0); }}>
                  <td>{itemCode(line.id)}</td>
                  <td>{line.name}{line.op != null && line.op !== line.price ? <><br /><small>list {m2(line.op)}</small></> : null}</td>
                  <td style={{ whiteSpace: "nowrap", textAlign: "left" }}>
                    <Button variant="outline" size="icon-sm" aria-label={`Decrease ${line.name} quantity`} onClick={(e) => { e.stopPropagation(); qty(line.id, -1); }}><Minus /></Button>{" "}<b>{line.qty}</b>{" "}
                    <Button variant="outline" size="icon-sm" aria-label={`Increase ${line.name} quantity`} onClick={(e) => { e.stopPropagation(); qty(line.id, 1); }}><Plus /></Button>
                  </td>
                  <td style={{ textAlign: "left" }}>{m2(line.price)}</td><td>{line.tx || "T"}</td><td style={{ textAlign: "left" }}><b>{m2(line.price * line.qty)}</b></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <div className="inline-flex items-center gap-2">
                      <Button variant="destructive" size="icon-sm" onClick={(e) => { e.stopPropagation(); setCart(cart.filter((item) => item.id !== line.id)); if (selectedLine === line.id) setSelectedLine(0); }} title="Remove item" aria-label={`Remove ${line.name}`}><X /></Button>
                      {isSvc(S, line) && <Button variant="outline" size="icon-sm" onClick={(e) => { e.stopPropagation(); modal(<EditLine id={line.id} />); }} title="Edit service" aria-label={`Edit ${line.name}`}><Pencil /></Button>}
                    </div>
                  </td>
                </tr>
              ))}</tbody>
            </table>
            {!cart.length && <div className="flex min-h-[220px] flex-col items-center justify-center gap-1.5 text-center text-muted-foreground max-[720px]:min-h-40"><div className="mb-1 grid size-14 place-items-center rounded-[18px] bg-muted text-2xl">📷</div><b className="text-base text-foreground">Ready to scan</b><small>Scanned items will appear here</small></div>}
          </div>
        </div>
        <div className="grid min-h-0 grid-cols-2 grid-rows-6 gap-2 max-[720px]:h-auto max-[720px]:grid-cols-4 max-[720px]:grid-rows-none max-[720px]:auto-rows-[68px] max-[420px]:grid-cols-3">
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={() => clearAll()} title="New Sale"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F1</em><span><Plus className="size-5" /></span>New Sale</Button>
          <Button className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={payNow} title="Pay"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-primary-foreground/70 max-[720px]:hidden">F2</em><span><ShoppingCart className="size-5" /></span>Pay</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={reprint} title="Reprint Receipt"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F3</em><span><Printer className="size-5" /></span>Reprint Receipt</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={removeSelected} title="Delete Item"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F4</em><span><Trash2 className="size-5" /></span>Delete Item</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={() => modal(<CustomerModal />)} title="Set Customer"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F5</em><span><UserRound className="size-5" /></span>Set Customer</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={changeSelectedQty} title="Change Qty"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F6</em><span><Hash className="size-5" /></span>Change Qty</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={setPercentDiscount} title="Discount Percent"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F7</em><span><Percent className="size-5" /></span>Discount %</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={setFixedDiscount} title="Discount Amount"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F8</em><span><BadgePercent className="size-5" /></span>Discount Amount</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={() => setPay("Credit")} title="Credit Sale"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F9</em><span><WalletCards className="size-5" /></span>Credit Sale</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={() => modal(<BrowseModal />)} title="Browse Items"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F10</em><span><LayoutGrid className="size-5" /></span>Browse Items</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={() => drwOpen(toast)} title="Open Drawer"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F11</em><span><Banknote className="size-5" /></span>Open Drawer</Button>
          <Button variant="outline" className="relative flex min-h-0 h-auto flex-col gap-1.5 whitespace-normal rounded-xl border-border bg-card px-2 py-2 text-xs font-medium max-[720px]:text-[0.68rem] max-[420px]:min-h-[62px]" onClick={() => setV("shift")} title="Shift"><em className="absolute left-2 top-1.5 text-[0.62rem] not-italic text-muted-foreground max-[720px]:hidden">F12</em><span><Clock3 className="size-5" /></span>Shift</Button>
        </div>
      </div>
      <div className="flex min-h-12 items-center justify-between gap-x-5 gap-y-2 border-t border-border bg-card px-4 py-2 text-xs text-muted-foreground max-[720px]:px-3 max-[720px]:[&>div:last-child]:hidden">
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
