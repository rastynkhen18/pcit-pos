export type Role = "admin" | "cashier";
export type Tax = "T" | "X" | "Z";
export interface User { u: string; p: string; n: string; r: Role; bc?: string; dbId?: string }
export interface Item {
  id: number; name: string; code: string; price: number; cost: number; stock: number;
  cat: string; tx: Tax; sn: string; w: string; img?: string; dbId?: string;
  sup?: number;
}
export interface Line {
  id: number; name: string; price: number; op?: number; cost: number; qty: number;
  tx: Tax; sn: string; w: string; dbId?: string;
}
export interface Cust { n: string; a: string; c: string; t: string; b: string }
export interface RetLine { i: number; name: string; qty: number; price: number; dbId?: string }
export interface Ret {
  id: string; t: number; by: string; ap: string; reason: string; restock: boolean;
  pay: string; shift: number | null; lines: RetLine[]; amt: number; dbId?: string;
}
export interface Sale {
  id: string; t: number; cashier: string; cn: string; shift: number; lines: Line[];
  sub: number; disc: number; dtxt: string; total: number; pay: string; ref: string;
  paid: number; change: number; cust?: Partial<Cust>; dbId?: string; custDbId?: string;
  void?: { t: number; by: string; ap: string; reason: string; shift: number | null };
  rets?: Ret[];
}
export interface Shift {
  id: number; cashier: string; cn: string; start: number; oc: number; end?: number; cc?: number; dbId?: string;
}
export interface Expense {
  id: string; t: number; cat: string; desc: string; amt: number; by: string; edited?: number; dbId?: string; createdByDbId?: string;
}
export interface Company {
  name: string; addr: string; contact: string; tin: string; vtin: string; min: string; sn: string;
  showTin: boolean; logo: string; fit: string; lh: number; foot: string; lfoot: string | null;
  llogo: string; drw: boolean;
  f2?: string | null; vat?: number | ""; sa?: number | ""; paper?: string;
  lw?: number; lhh?: number; lf?: string; lz?: number; lx?: number; ly?: number;
  cover?: string; ct?: boolean; cw?: number; ch?: number; cf?: string; cz?: number; cx?: number; cy?: number;
  pm?: PaymentMethod[]; pw?: number; fa?: "left" | "center" | "right";
  lfa?: "left" | "center" | "right"; lfa2?: "left" | "center" | "right"; lfoot2?: string;
  cd?: CustomerDisplayConfig;
}
export interface CustomerDisplayConfig {
  mon: {
    on: boolean; title: string; welcome: string; promos: string; secs: number; thanks: string;
    thx: number; footer: string; accent: string; size: "n" | "l"; lsrc: "co" | "custom" | "none";
    logoData: string; lsz: "s" | "m" | "l"; name: string; lname: boolean; vat: boolean;
  };
  pole: {
    on: boolean; proto: "cd5220" | "epson" | "plain"; baud: number; w: number; sym: string;
    i1a: string; i2a: string; i1b: string; i2b: string; rot: boolean; ty1: string; ty2: string;
  };
}
export interface Gmail { email?: string; url?: string; key?: string; two?: boolean; ok?: string }
export interface PaymentMethod { n: string; t: "cash" | "ref" | "refopt" | "credit" }
export interface Supplier {
  id: number; n: string; cp: string; ph: string; em: string; ad: string; tin: string;
  pr: string; terms: string; bank: string; lead: string; nt: string; st: "Active" | "Inactive";
}
export interface Delivery {
  id: number; s: number; i: number; name: string; qty: number; cost: number; date: string;
  ref: string; paid: boolean; due: string; paidOn?: string;
}
export interface Employee {
  id: number; n: string; pos: string; rate: number; std: number; otm: number; brk: number;
}
export interface Attendance {
  id: number; e: number; in: number; out: number | null; man?: boolean;
}
export interface Store {
  co: Company; users: User[]; items: Item[]; sales: Sale[]; shifts: Shift[]; exp: Expense[];
  eid: number; seq: number; iid: number; sid: number; bk: { t: number; d: string }[];
  names: Record<string, string>; rid?: number; seedTs?: number; gm?: Gmail;
  cats?: string[]; deletedCats?: string[];
  sup?: Supplier[]; dlv?: Delivery[]; emp?: Employee[]; att?: Attendance[]; ded?: Record<string, Record<string, number>>;
  eidn?: number; aid?: number;
}
