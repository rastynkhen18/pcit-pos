import type { Line, Sale, Store, Ret } from "./types";

export { cn } from "cn";

export const KEY = "pct_pos_fresh1";
export const RECOVERY_KEY = "W46V-C3JU-W4ZY"; // NOTE: visible in client code; see README
export const DEF2 = ["THIS SERVES AS AN OFFICIAL RECEIPT", "Thank you! Please come again."].join("\n");
export const LF = "Thank you for your purchase!\nThis serves as your official receipt.";
export const EXC = ["Rent", "Utilities", "Salaries", "Supplies", "Transport", "Inventory Purchase", "Repairs", "Others"];
export const CATS = ["PROCESSORS", "MOTHERBOARDS", "GPU", "RAM/MEMORY", "STORAGE", "PERIPHERALS", "MONITOR", "ACCESSORIES", "LAPTOP", "PRINTER", "CCTV CAMERA", "LAPTOP PARTS", "CABLES", "NETWORKING", "SOFTWARE", "SERVICES", "OTHERS"];
export const WAR = ["No Warranty", "7 Days", "1 Month", "1 Year", "2 Year"];
export const VRS = ["Wrong item / entry error", "Customer cancelled", "Wrong price", "Duplicate transaction", "Others"];
export const RRS = ["Defective / not working", "Wrong item", "Customer changed mind", "Warranty replacement", "Others"];

export const m2 = (n: number | string) =>
  "₱" + (+n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const day = (t: number | Date) => new Date(t).toLocaleDateString("en-CA");
export const today = () => day(Date.now());
export const uniqueId = (prefix: string) => prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase();
export const uniqueNumericId = () => Number.parseInt(crypto.randomUUID().replace(/-/g, "").slice(0, 13), 16);

export const defStore = (): Store => ({
  co: { name: "PROTECH PC", addr: "", contact: "", tin: "", vtin: "", min: "", sn: "", showTin: false, logo: "", fit: "contain", lh: 70, foot: "Thank you for shopping with us!", lfoot: null, llogo: "", drw: false },
  users: [{ u: "admin", p: "admin123", n: "Administrator", r: "admin" }],
  items: [], sales: [], shifts: [], exp: [], eid: 1, seq: 1, iid: 1, sid: 1, bk: [], names: {}, cats: [], deletedCats: [],
  sup: [], dlv: [], emp: [], att: [], ded: {}, eidn: 1, aid: 1,
});

export function genBarcode(items: { code: string }[]) {
  let c: string;
  do {
    const b = "20" + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 9e3 + 1e3));
    let t = 0;
    [...b].forEach((d, i) => (t += +d * (i % 2 ? 3 : 1)));
    c = b + ((10 - (t % 10)) % 10);
  } while (items.some((x) => x.code === c));
  return c;
}
export function genUserCode(users: { bc?: string }[]) {
  let c: string;
  do c = "PCU" + String(Math.floor(Math.random() * 9e7 + 1e7));
  while (users.some((u) => u.bc === c));
  return c;
}

export const sa = (S: Store) => { const v = S.co.sa; return v == null || v === "" || isNaN(+v) ? 3 : +v; };
export const vr = (S: Store) => { const v = S.co.vat; return v == null || v === "" || isNaN(+v) ? 12 : +v; };

export function vatCalc(S: Store, L: Pick<Line, "qty" | "price" | "tx">[], sub: number, total: number) {
  let g = 0;
  L.forEach((l) => { if ((l.tx || "T") === "T") g += l.qty * l.price; });
  g *= sub ? total / sub : 1;
  return Math.round((g - g / (1 + vr(S) / 100)) * 100) / 100;
}

export function pgStyle(p: string) {
  let t = document.getElementById("pgs") as HTMLStyleElement | null;
  if (!t) { t = document.createElement("style"); t.id = "pgs"; document.head.appendChild(t); }
  t.textContent = "@media print{@page{size:" + (p === "L" ? "letter portrait" : p === "58" ? "58mm auto" : "80mm auto") + ";margin:" + (p === "L" ? "12.7mm" : "2mm") + "}}";
}

export function wTxt(l: { w?: string }, t: number) {
  const w = l.w;
  if (!w || w === "No Warranty") return "";
  const d = new Date(t);
  if (w === "7 Days") d.setDate(d.getDate() + 7);
  else if (w === "1 Month") d.setMonth(d.getMonth() + 1);
  else if (w === "1 Year") d.setFullYear(d.getFullYear() + 1);
  else if (w === "2 Year") d.setFullYear(d.getFullYear() + 2);
  return "Warranty: " + w + " (until " + d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" }) + ")";
}

export const rtAmt = (s: Sale) => (s.rets || []).reduce((a, r) => a + r.amt, 0);
export const rtQty = (s: Sale, i: number) =>
  (s.rets || []).reduce((a, r) => a + r.lines.filter((l) => l.i === i).reduce((b, l) => b + l.qty, 0), 0);
export const allRets = (S: Store): (Ret & { s: Sale })[] =>
  S.sales.filter((x) => !x.void).flatMap((x) => (x.rets || []).map((r) => ({ ...r, s: x })));
export const lineCost = (S: Store, l: Line) =>
  l.cost != null ? l.cost : S.items.find((i) => i.id === l.id)?.cost || 0;

export function downscale(file: File, max: number, type: "png" | "auto" | "jpeg", cb: (data: string) => void) {
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement("canvas");
      cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      cv.getContext("2d")!.drawImage(im, 0, 0, cv.width, cv.height);
      let d = type === "jpeg" ? cv.toDataURL("image/jpeg", 0.8) : cv.toDataURL("image/png");
      if (type === "auto" && d.length > 1500000) d = cv.toDataURL("image/jpeg", 0.85);
      cb(d);
    };
    im.src = r.result as string;
  };
  r.readAsDataURL(file);
}
