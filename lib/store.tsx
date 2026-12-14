"use client";
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import type { Cust, Line, Store, User } from "./types";
import { KEY, defStore, genUserCode } from "./utils";

export const emptyCust = (): Cust => ({ n: "", a: "", c: "", t: "", b: "" });

export interface Disc { t: "p" | "m"; v: number }
export interface AppCtx {
  S: Store; U: User | null; V: string; setV: (v: string) => void;
  rerender: () => void; save: () => void; toast: (t: string) => void;
  modal: (n: ReactNode) => void; closeM: () => void;
  shift: () => Store["shifts"][number] | undefined; admin: () => boolean;
  login: (u: User | null) => void;
  replaceStore: (s: Store) => void;
  cart: Line[]; setCart: (l: Line[]) => void;
  cust: Cust & { open?: boolean }; setCust: (c: Cust & { open?: boolean }) => void;
  disc: Disc; setDisc: (d: Disc) => void;
  pay: string; setPay: (p: string) => void;
}
const Ctx = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(Ctx);

function load(): Store {
  let S: Store | null = null;
  try { S = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { /* ignore */ }
  S = S || defStore();
  S.names = S.names || {}; S.exp = S.exp || []; S.eid = S.eid || 1; S.bk = S.bk || [];
  S.users.forEach((u) => { if (!u.bc) u.bc = genUserCode(S!.users); });
  return S;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const ref = useRef<Store | null>(null);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  const [ready, setReady] = useState(false);
  const [U, setU] = useState<User | null>(null);
  const [V, setV] = useState("pos");
  const [mod, setMod] = useState<ReactNode>(null);
  const [msg, setMsg] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [cust, setCust] = useState<Cust & { open?: boolean }>(emptyCust());
  const [disc, setDisc] = useState<Disc>({ t: "p", v: 0 });
  const [pay, setPay] = useState("Cash");
  const tt = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { ref.current = load(); setReady(true); }, []);
  useEffect(() => { document.body.classList.toggle("mo", !!mod); }, [mod]);

  const rerender = useCallback(() => tick(), []);
  const save = useCallback(() => {
    try { localStorage.setItem(KEY, JSON.stringify(ref.current)); }
    catch { toast("Storage full - use a smaller logo or delete old backups"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toast = useCallback((t: string) => {
    setMsg(t); clearTimeout(tt.current); tt.current = setTimeout(() => setMsg(""), 2800);
  }, []);

  if (!ready || !ref.current) return null;
  const S = ref.current;
  const admin = () => !!U && U.r === "admin";
  const v: AppCtx = {
    S, U, V, setV, rerender, save, toast, modal: setMod, closeM: () => setMod(null),
    shift: () => (U ? S.shifts.find((s) => s.cashier === U.u && !s.end) : undefined),
    admin,
    login: (u) => { setMod(null); setU(u); if (u) setV(u.r === "admin" ? "dash" : "pos"); else { setCart([]); } },
    replaceStore: (s) => { ref.current = s; save(); setU((cur) => (cur ? s.users.find((x) => x.u === cur.u) || null : null)); tick(); },
    cart, setCart, cust, setCust, disc, setDisc, pay, setPay,
  };
  return (
    <Ctx.Provider value={v}>
      <div id="app">{children}</div>
      <div id="modal" style={{ display: mod ? "flex" : "none" }}><div id="mb">{mod}</div></div>
      <div id="toast" style={{ display: msg ? "block" : "none" }}>{msg}</div>
    </Ctx.Provider>
  );
}

/** snapshot used by backups: keeps last 5 */
export function snap(S: Store) {
  S.bk.unshift({ t: Date.now(), d: JSON.stringify({ ...S, bk: [] }) });
  S.bk = S.bk.slice(0, 5);
}
