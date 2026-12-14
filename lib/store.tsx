"use client";
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import type { Cust, Line, Store, User } from "./types";
import { genUserCode } from "./utils";
import { loadStoreFromSupabase, persistStore } from "./supabase/repository";

export const emptyCust = (): Cust => ({ n: "", a: "", c: "", t: "", b: "" });
const ensureBadgeCodes = (store: Store) => {
  let updated = false;
  store.users.forEach((user) => {
    if (user.bc) return;
    user.bc = genUserCode(store.users);
    updated = true;
  });
  return updated;
};

export interface Disc { t: "p" | "m"; v: number }
export interface AppCtx {
  S: Store; U: User | null; V: string; setV: (v: string) => void;
  rerender: () => void; save: () => Promise<boolean>; refresh: () => Promise<Store | null>; toast: (t: string) => void;
  modal: (n: ReactNode) => void; closeM: () => void;
  shift: () => Store["shifts"][number] | undefined; admin: () => boolean;
  login: (u: User | null) => void;
  replaceStore: (s: Store) => Promise<boolean>;
  adoptStore: (s: Store) => void;
  cart: Line[]; setCart: (l: Line[]) => void;
  cust: Cust & { open?: boolean }; setCust: (c: Cust & { open?: boolean }) => void;
  disc: Disc; setDisc: (d: Disc) => void;
  pay: string; setPay: (p: string) => void;
}
const Ctx = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: ReactNode }) {
  const ref = useRef<Store | null>(null);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  const [storeState, setStoreState] = useState<Store | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [U, setU] = useState<User | null>(null);
  const [V, setV] = useState("pos");
  const [mod, setMod] = useState<ReactNode>(null);
  const [msg, setMsg] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [cust, setCust] = useState<Cust & { open?: boolean }>(emptyCust());
  const [disc, setDisc] = useState<Disc>({ t: "p", v: 0 });
  const [pay, setPay] = useState("Cash");
  const tt = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [retryCount, setRetryCount] = useState(0);

  const toast = useCallback((t: string) => {
    setMsg(t); clearTimeout(tt.current); tt.current = setTimeout(() => setMsg(""), 2800);
  }, []);
  const refresh = useCallback(async () => {
    try {
      const loaded = await loadStoreFromSupabase();
      if (ensureBadgeCodes(loaded)) await persistStore(loaded);
      ref.current = loaded;
      setStoreState(loaded);
      setU((current) => current ? loaded.users.find((user) => user.u === current.u) || null : null);
      setLoadError("");
      tick();
      return loaded;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load POS data from Supabase.";
      toast(message);
      return null;
    }
  }, [toast]);
  useEffect(() => {
    let active = true;
    loadStoreFromSupabase().then(async (loaded) => {
      if (!active) return;
      if (ensureBadgeCodes(loaded)) await persistStore(loaded);
      if (!active) return;
      ref.current = loaded;
      setStoreState(loaded);
      setLoadError("");
    }).catch((error: unknown) => {
      if (!active) return;
      setLoadError(error instanceof Error ? error.message : "Unable to load POS data from Supabase.");
    }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [retryCount]);
  useEffect(() => { document.body.classList.toggle("mo", !!mod); }, [mod]);

  const rerender = useCallback(() => tick(), []);
  const save = useCallback(async () => {
    if (!ref.current) return false;
    try {
      await persistStore(ref.current);
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to save changes to Supabase.");
      return false;
    }
  }, [toast]);

  if (!ready) return <div className="card">Connecting to Supabase…</div>;
  if (loadError || !storeState) return (
    <div className="card" role="alert">
      <h2>Supabase connection failed</h2>
      <p>{loadError || "POS data could not be loaded."}</p>
      <p>Check the Supabase URL and publishable key in .env, then verify that supabase_pos_schema.sql has been run.</p>
      <button className="btn" onClick={() => setRetryCount((count) => count + 1)}>Retry connection</button>
    </div>
  );
  const S = storeState;
  const admin = () => !!U && U.r === "admin";
  const v: AppCtx = {
    S, U, V, setV, rerender, save, toast, modal: setMod, closeM: () => setMod(null),
    refresh,
    shift: () => (U ? S.shifts.find((s) => s.cashier === U.u && !s.end) : undefined),
    admin,
    login: (u) => { setMod(null); setU(u); if (u) setV(u.r === "admin" ? "dash" : "pos"); else { setCart([]); } },
    replaceStore: async (s) => {
      try {
        await persistStore(s);
        ref.current = s;
        setStoreState(s);
        setU((current) => current ? s.users.find((user) => user.u === current.u) || null : null);
        tick();
        return true;
      } catch (error) {
        toast(error instanceof Error ? error.message : "Unable to restore data to Supabase.");
        return false;
      }
    },
    adoptStore: (s) => {
      ref.current = s;
      setStoreState(s);
      setU((current) => current ? s.users.find((user) => user.u === current.u) || null : null);
      tick();
    },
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
