export type Role = "admin" | "cashier";
export type Tax = "T" | "X" | "Z";
export interface User { u: string; p: string; n: string; r: Role; bc?: string; dbId?: string }
export interface Item {
  id: number; name: string; code: string; price: number; cost: number; stock: number;
  cat: string; tx: Tax; sn: string; w: string; img?: string; dbId?: string;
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
}
export interface Gmail { email?: string; url?: string; key?: string; two?: boolean; ok?: string }
export interface Store {
  co: Company; users: User[]; items: Item[]; sales: Sale[]; shifts: Shift[]; exp: Expense[];
  eid: number; seq: number; iid: number; sid: number; bk: { t: number; d: string }[];
  names: Record<string, string>; rid?: number; seedTs?: number; gm?: Gmail;
}
