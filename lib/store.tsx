"use client";
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import type { Cust, Line, Store, User } from "./types";
import { defStore, genUserCode, KEY } from "./utils";
import { loadStoreFromSupabase, persistStore } from "./supabase/repository";
import { Button } from "@/components/ui/button";
import { Toaster, toast as toastManager } from "@/components/ui/toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

export const emptyCust = (): Cust => ({ n: "", a: "", c: "", t: "", b: "" });
const SESSION_USER_KEY = `${KEY}_session_user`;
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
export type DateRange = "all" | "today" | "week" | "month" | "year" | "lastYear";
export interface AppCtx {
  S: Store; U: User | null; V: string; setV: (v: string) => void; loading: boolean; hasSession: boolean; sessionKnown: boolean;
  rerender: () => void; save: () => Promise<boolean>; refresh: () => Promise<Store | null>; toast: (t: string, type?: "success") => void;
  modal: (n: ReactNode) => void; closeM: () => void; confirm: (message: string) => Promise<boolean>;
  shift: () => Store["shifts"][number] | undefined; admin: () => boolean;
  login: (u: User | null) => void;
  replaceStore: (s: Store) => Promise<boolean>;
  adoptStore: (s: Store) => void;
  cart: Line[]; setCart: (l: Line[]) => void;
  cust: Cust & { open?: boolean }; setCust: (c: Cust & { open?: boolean }) => void;
  disc: Disc; setDisc: (d: Disc) => void;
  pay: string; setPay: (p: string) => void;
  dateRange: DateRange; setDateRange: (range: DateRange) => void;
  globalSearch: string; setGlobalSearch: (query: string) => void;
}
const Ctx = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: ReactNode }) {
  const ref = useRef<Store | null>(null);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  const [storeState, setStoreState] = useState<Store>(() => defStore());
  const [loading, setLoading] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [sessionKnown, setSessionKnown] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [U, setU] = useState<User | null>(null);
  const [V, setV] = useState("pos");
  const [mod, setMod] = useState<ReactNode>(null);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);
  const [cart, setCart] = useState<Line[]>([]);
  const [cust, setCust] = useState<Cust & { open?: boolean }>(emptyCust());
  const [disc, setDisc] = useState<Disc>({ t: "p", v: 0 });
  const [pay, setPay] = useState("Cash");
  const [dateRange, setDateRange] = useState<DateRange>("today");
  const [globalSearch, setGlobalSearch] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const toast = useCallback((t: string, type?: "success") => {
    toastManager.add({
      title: type === "success" ? "Saved" : undefined,
      description: t,
      type: type || "info",
      timeout: 2800,
    });
  }, []);
  const confirmResolver = useRef<((confirmed: boolean) => void) | null>(null);
  const confirm = useCallback((message: string) => {
    confirmResolver.current?.(false);
    setConfirmMessage(message);
    return new Promise<boolean>((resolve) => {
      confirmResolver.current = resolve;
    });
  }, []);
  const resolveConfirm = useCallback((confirmed: boolean) => {
    const resolve = confirmResolver.current;
    confirmResolver.current = null;
    setConfirmMessage(null);
    resolve?.(confirmed);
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
    let savedUsername: string | null = null;
    let sessionReadError = false;
    try {
      savedUsername = sessionStorage.getItem(SESSION_USER_KEY);
    } catch (error) {
      console.error("Unable to restore the login session.", error);
      sessionReadError = true;
    }
    Promise.resolve().then(() => {
      if (!active) return;
      setHasSession(Boolean(savedUsername));
      setSessionKnown(true);
      if (sessionReadError) toast("Unable to restore your login session.");
    });
    loadStoreFromSupabase().then(async (loaded) => {
      if (!active) return;
      if (ensureBadgeCodes(loaded)) await persistStore(loaded);
      if (!active) return;
      ref.current = loaded;
      setStoreState(loaded);
      setLoading(false);
      const sessionUser = savedUsername ? loaded.users.find((user) => user.u === savedUsername) || null : null;
      if (savedUsername && !sessionUser) {
        try {
          sessionStorage.removeItem(SESSION_USER_KEY);
        } catch (error) {
          console.error("Unable to clear an invalid login session.", error);
        }
      }
      setHasSession(Boolean(sessionUser));
      setSessionKnown(true);
      setU(sessionUser);
      setV(sessionUser?.r === "admin" ? "dash" : "pos");
      setLoadError("");
    }).catch((error: unknown) => {
      if (!active) return;
      setLoading(false);
      setLoadError(error instanceof Error ? error.message : "Unable to load POS data from Supabase.");
    });
    return () => { active = false; };
  }, [retryCount, toast]);
  useEffect(() => {
    document.body.style.overflow = mod || confirmMessage ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mod, confirmMessage]);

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

  if (loadError) return (
    <div className="m-5 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm" role="alert">
      <h2 className="mb-2.5 text-base font-semibold">Supabase connection failed</h2>
      <p className="mb-3 text-sm text-muted-foreground">{loadError || "POS data could not be loaded."}</p>
      <p className="mb-3 text-sm text-muted-foreground">Check the Supabase URL and publishable key in .env, then verify that supabase_pos_schema.sql has been run.</p>
      <button className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" onClick={() => setRetryCount((count) => count + 1)}>Retry connection</button>
    </div>
  );
  const S = storeState;
  const admin = () => !!U && U.r === "admin";
  const v: AppCtx = {
    S, U, V, setV, loading, hasSession, sessionKnown, rerender, save, toast, modal: setMod, closeM: () => setMod(null), confirm,
    refresh,
    shift: () => (U ? S.shifts.find((s) => s.cashier === U.u && !s.end) : undefined),
    admin,
    login: (u) => {
      setMod(null);
      try {
        if (u) sessionStorage.setItem(SESSION_USER_KEY, u.u);
        else sessionStorage.removeItem(SESSION_USER_KEY);
      } catch (error) {
        console.error("Unable to persist the login session.", error);
        toast("Login could not be saved for page refresh.");
      }
      setHasSession(Boolean(u));
      setU(u);
      if (u) {
        setV(u.r === "admin" ? "dash" : "pos");
        setLoading(true);
        void refresh().finally(() => setLoading(false));
      } else {
        setCart([]);
        setLoading(false);
      }
    },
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
    cart, setCart, cust, setCust, disc, setDisc, pay, setPay, dateRange, setDateRange,
    globalSearch, setGlobalSearch,
  };
  return (
    <Ctx.Provider value={v}>
      <Toaster toastManager={toastManager}>
      <div id="app" className={mod ? "print:hidden" : ""}>{children}</div>
      <Dialog open={Boolean(mod)} onOpenChange={(open) => { if (!open) setMod(null); }}>
        <DialogContent className="max-h-[min(90dvh,900px)] w-full max-w-[min(100%,760px)] overflow-y-auto rounded-lg border border-border bg-background p-6 text-foreground shadow-lg max-[600px]:p-4 has-[.rc]:w-fit has-[.rc]:max-w-[min(100%,520px)] has-[.rc]:p-3.5 has-[.rc]:pt-12 has-[.lt]:max-w-[8.5in] has-[.lt]:p-5 has-[.lt]:pt-14 has-[.browse-items-modal]:top-[4vh] has-[.browse-items-modal]:translate-y-0 has-[.browse-items-modal]:w-[min(800px,calc(100vw-2rem))] has-[.browse-items-modal]:max-w-none has-[.browse-items-modal]:overflow-hidden max-[600px]:has-[.lt]:px-2 max-[600px]:has-[.lt]:pb-2 max-[600px]:has-[.lt]:pt-12
        [&_.btn]:inline-flex [&_.btn]:min-h-9 [&_.btn]:items-center [&_.btn]:justify-center [&_.btn]:gap-1.5 [&_.btn]:rounded-lg [&_.btn]:border [&_.btn]:border-transparent [&_.btn]:bg-primary [&_.btn]:px-3 [&_.btn]:py-1.5 [&_.btn]:text-sm [&_.btn]:font-medium [&_.btn]:text-primary-foreground [&_.btn]:transition-colors [&_.btn]:hover:bg-primary/90 [&_.btn]:focus-visible:outline-none [&_.btn]:focus-visible:ring-2 [&_.btn]:focus-visible:ring-ring [&_.btn]:disabled:pointer-events-none [&_.btn]:disabled:opacity-50
        [&_.btn.g]:border-input [&_.btn.g]:bg-background [&_.btn.g]:text-foreground [&_.btn.g]:hover:bg-accent [&_.btn.r]:bg-destructive [&_.btn.r]:text-white [&_.btn.ok]:bg-[var(--ok)] [&_.btn.ok]:text-white [&_.btn.sm]:min-h-7 [&_.btn.sm]:px-2 [&_.btn.sm]:py-1 [&_.btn.sm]:text-xs [&_.np]:print:hidden
        [&_h2]:mb-2.5 [&_h2]:text-base [&_h2]:font-semibold [&_label]:mb-1 [&_label]:mt-2 [&_label]:block [&_label]:text-xs [&_label]:font-medium [&_label]:text-muted-foreground
        [&_input:not([type=checkbox]):not([type=radio])]:min-h-9 [&_input:not([type=checkbox]):not([type=radio])]:rounded-lg [&_input:not([type=checkbox]):not([type=radio])]:border [&_input:not([type=checkbox]):not([type=radio])]:border-input [&_input:not([type=checkbox]):not([type=radio])]:bg-background [&_input:not([type=checkbox]):not([type=radio])]:px-2.5 [&_input:not([type=checkbox]):not([type=radio])]:py-1.5 [&_input:not([type=checkbox]):not([type=radio])]:text-sm
        [&_select]:min-h-9 [&_select]:rounded-lg [&_select]:border [&_select]:border-input [&_select]:bg-background [&_select]:px-2.5 [&_select]:py-1.5 [&_select]:text-sm [&_textarea]:min-h-9 [&_textarea]:rounded-lg [&_textarea]:border [&_textarea]:border-input [&_textarea]:bg-background [&_textarea]:px-2.5 [&_textarea]:py-1.5 [&_textarea]:text-sm
        print:contents print:static print:block print:w-full print:max-w-none print:translate-x-0 print:translate-y-0 print:top-auto print:left-auto print:overflow-visible print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none print:ring-0 print:[&_.np]:hidden print:[&_.ce]:bg-transparent print:[&_.ce]:p-0">
          <DialogTitle className="sr-only">POS dialog</DialogTitle>
          {mod}
        </DialogContent>
      </Dialog>
      <Dialog open={confirmMessage !== null} onOpenChange={(open) => { if (!open) resolveConfirm(false); }}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <div className="space-y-2">
            <DialogTitle>Confirm action</DialogTitle>
            <DialogDescription>{confirmMessage}</DialogDescription>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => resolveConfirm(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => resolveConfirm(true)}>Confirm</Button>
          </div>
        </DialogContent>
      </Dialog>
      </Toaster>
    </Ctx.Provider>
  );
}

/** snapshot used by backups: keeps last 5 */
export function snap(S: Store) {
  S.bk.unshift({ t: Date.now(), d: JSON.stringify({ ...S, bk: [] }) });
  S.bk = S.bk.slice(0, 5);
}
