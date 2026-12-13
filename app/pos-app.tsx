"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import JsBarcode from "jsbarcode";
import { normalizeUsername } from "@/lib/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type View = "dash" | "pos" | "shift" | "sales" | "cli" | "inv" | "rep" | "usr" | "set" | "bak";
type Payment = "Cash" | "GCash" | "Bank Transfer" | "Credit";
type Role = "admin" | "cashier";
type Profile = { id: string; username: string; full_name: string; role: Role };
type Product = {
  id: string; name: string; barcode: string; category: string | null; serial_number: string | null;
  item_type: "product" | "service"; price: number; cost: number; stock: number; tax_type: "T" | "X" | "Z";
  image_path: string | null; is_active: boolean;
};
type Shift = { id: string; cashier_id: string; opened_at: string; opening_cash: number; closed_at: string | null; counted_cash: number | null };
type Sale = {
  id: string; receipt_number: string; cashier_id: string; shift_id: string | null; customer_id: string | null; customer_snapshot: Record<string, string>;
  sold_at: string; subtotal: number; discount_amount: number; total: number; payment_method: Payment;
  payment_reference: string | null; amount_paid: number; change_amount: number;
};
type Customer = { id: string; full_name: string | null; address: string | null; contact: string | null; tin: string | null; business_style: string | null };
type SaleItem = {
  sale_id: string; product_id?: string | null; product_name: string; quantity: number; unit_price: number; unit_cost: number;
  serial_number: string | null; tax_type: "T" | "X" | "Z"; line_total: number;
};
type CheckoutSale = {
  customer: Record<string, string>;
  items: { product_id: string; quantity: number; name?: string; price?: number }[];
  discountType: string | null; discountInput: number; payment: Payment; reference: string; amountPaid: number;
};
type ReceiptPrompt = { sale: Sale; items: SaleItem[]; cashierName: string };
type Expense = { id: string; category: string; description: string; amount: number; incurred_at: string; created_by: string | null };
type Settings = {
  id: number; business_name: string; address: string | null; contact: string | null; tin: string | null; vat_tin: string | null;
  min_number: string | null; serial_number: string | null; show_tin: boolean; vat_rate: number; low_stock_threshold: number;
  receipt_footer: string | null; letter_footer: string | null; paper_size: "58" | "80" | "L";
};
type ImageFit = "contain" | "cover" | "fill";
type AppearanceSettings = {
  receiptLogo: string; receiptLogoFit: ImageFit; receiptLogoHeight: number; receiptFooterText: string;
  letterLogo: string; letterLogoWidth: number; letterLogoHeight: number; letterLogoFit: ImageFit;
  letterLogoZoom: number; letterLogoX: number; letterLogoY: number;
  loginCover: string; loginCoverWidth: number; loginCoverHeight: number; loginCoverFit: ImageFit;
  loginCoverZoom: number; loginCoverX: number; loginCoverY: number; showBusinessName: boolean;
  openDrawerOnCash: boolean;
};
type DrawerPort = {
  open: (options: { baudRate: number }) => Promise<void>;
  writable: WritableStream<Uint8Array> | null;
};
type WebSerialApi = { requestPort: () => Promise<DrawerPort> };
type CartLine = { product: Product; quantity: number; name: string; price: number };
type CustomerDraft = { full_name: string; address: string; contact: string; tin: string; business_style: string };
type Notice = { kind: "error" | "success"; text: string };

const tabs: { id: View; label: string }[] = [
  { id: "dash", label: "🏠 Dashboard" }, { id: "pos", label: "🛒 POS" }, { id: "shift", label: "⏱ Shift" },
  { id: "sales", label: "🧾 Sales" }, { id: "cli", label: "👤 Clients" }, { id: "inv", label: "📦 Inventory" },
  { id: "rep", label: "📊 Reports" }, { id: "usr", label: "👥 Users" }, { id: "set", label: "⚙️ Settings" },
  { id: "bak", label: "💾 Backup" },
];
const cashierViews: readonly View[] = ["pos", "shift", "sales", "cli"];
const inventoryCategories = [
  "PROCESSORS", "MOTHERBOARDS", "GPU", "RAM/MEMORY", "STORAGE", "PERIPHERALS", "MONITOR", "ACCESSORIES",
  "LAPTOP", "PRINTER", "CCTV CAMERA", "LAPTOP PARTS", "CABLES", "NETWORKING", "SOFTWARE", "SERVICES", "OTHERS",
];
const inputClass = "max-w-full rounded-lg border border-[#23304d] bg-[#0a1120] px-2 py-2 text-sm text-[#e8edf8] outline-none focus:outline-2 focus:outline-[#2dd4bf]";
const buttonClass = "cursor-pointer rounded-lg border-0 bg-[#0f766e] px-[14px] py-[9px] text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45";
const ghostClass = "cursor-pointer rounded-lg border border-[#23304d] bg-[#0a1120] px-[14px] py-[9px] text-sm font-semibold text-[#e8edf8] disabled:cursor-not-allowed disabled:opacity-45";
const panelClass = "mb-3 rounded-xl border border-[#23304d] bg-[#111b31] p-3";
const labelClass = "mb-0.5 mt-1.5 block text-xs text-[#93a1bd]";
const tableClass = "w-full border-collapse text-left max-[800px]:text-[12.5px] [&_td]:border-b [&_td]:border-[#23304d] [&_td]:px-2 [&_td]:py-1.5 [&_th]:border-b [&_th]:border-[#23304d] [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-xs [&_th]:text-[#93a1bd]";
const money = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value || 0);
const dateTime = (value: string) => new Date(value).toLocaleString();
const localDateKey = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
const appearanceStorageKey = "pct-pos-appearance-settings-v1";
const appearanceChangeEvent = "pct-pos-appearance-settings-change";
const storageUnavailableSnapshot = "\u0000storage-unavailable";
const defaultAppearanceSettings = (): AppearanceSettings => ({
  receiptLogo: "", receiptLogoFit: "contain", receiptLogoHeight: 70, receiptFooterText: "",
  letterLogo: "", letterLogoWidth: 160, letterLogoHeight: 70, letterLogoFit: "contain",
  letterLogoZoom: 100, letterLogoX: 50, letterLogoY: 50,
  loginCover: "", loginCoverWidth: 260, loginCoverHeight: 260, loginCoverFit: "contain",
  loginCoverZoom: 100, loginCoverX: 50, loginCoverY: 50, showBusinessName: true,
  openDrawerOnCash: false,
});
function getAppearanceSnapshot() {
  try {
    return window.localStorage.getItem(appearanceStorageKey) ?? "";
  } catch {
    return storageUnavailableSnapshot;
  }
}
function getServerAppearanceSnapshot() {
  return "";
}
function subscribeToAppearanceSettings(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(appearanceChangeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(appearanceChangeEvent, onChange);
  };
}
function parseAppearanceSnapshot(snapshot: string): { settings: AppearanceSettings; error: string } {
  const defaults = defaultAppearanceSettings();
  if (snapshot === storageUnavailableSnapshot) {
    return { settings: defaults, error: "Browser storage is unavailable. Appearance settings cannot be loaded." };
  }
  if (!snapshot) return { settings: defaults, error: "" };
  try {
    const stored: unknown = JSON.parse(snapshot);
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) throw new Error("Saved settings have an invalid format.");
    const values = stored as Record<string, unknown>;
    const image = (value: unknown) => typeof value === "string" && /^data:image\/(?:png|jpeg|webp);base64,/.test(value) ? value : "";
    const fit = (value: unknown, fallback: ImageFit): ImageFit =>
      value === "contain" || value === "cover" || value === "fill" ? value : fallback;
    const number = (value: unknown, min: number, max: number, fallback: number) =>
      typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
    return {
      settings: {
        receiptLogo: image(values.receiptLogo),
        receiptLogoFit: fit(values.receiptLogoFit, defaults.receiptLogoFit),
        receiptLogoHeight: number(values.receiptLogoHeight, 30, 140, defaults.receiptLogoHeight),
        receiptFooterText: typeof values.receiptFooterText === "string" ? values.receiptFooterText : defaults.receiptFooterText,
        letterLogo: image(values.letterLogo),
        letterLogoWidth: number(values.letterLogoWidth, 40, 500, defaults.letterLogoWidth),
        letterLogoHeight: number(values.letterLogoHeight, 20, 250, defaults.letterLogoHeight),
        letterLogoFit: fit(values.letterLogoFit, defaults.letterLogoFit),
        letterLogoZoom: number(values.letterLogoZoom, 100, 400, defaults.letterLogoZoom),
        letterLogoX: number(values.letterLogoX, 0, 100, defaults.letterLogoX),
        letterLogoY: number(values.letterLogoY, 0, 100, defaults.letterLogoY),
        loginCover: image(values.loginCover),
        loginCoverWidth: number(values.loginCoverWidth, 100, 1920, defaults.loginCoverWidth),
        loginCoverHeight: number(values.loginCoverHeight, 100, 1080, defaults.loginCoverHeight),
        loginCoverFit: fit(values.loginCoverFit, defaults.loginCoverFit),
        loginCoverZoom: number(values.loginCoverZoom, 100, 400, defaults.loginCoverZoom),
        loginCoverX: number(values.loginCoverX, 0, 100, defaults.loginCoverX),
        loginCoverY: number(values.loginCoverY, 0, 100, defaults.loginCoverY),
        showBusinessName: typeof values.showBusinessName === "boolean" ? values.showBusinessName : defaults.showBusinessName,
        openDrawerOnCash: typeof values.openDrawerOnCash === "boolean" ? values.openDrawerOnCash : defaults.openDrawerOnCash,
      },
      error: "",
    };
  } catch (error) {
    return { settings: defaults, error: `Saved appearance settings could not be loaded: ${errorMessage(error)}` };
  }
}
function saveAppearanceSnapshot(settings: AppearanceSettings) {
  window.localStorage.setItem(appearanceStorageKey, JSON.stringify(settings));
  window.dispatchEvent(new Event(appearanceChangeEvent));
}
function useAppearanceSettings() {
  const snapshot = useSyncExternalStore(subscribeToAppearanceSettings, getAppearanceSnapshot, getServerAppearanceSnapshot);
  return useMemo(() => parseAppearanceSnapshot(snapshot), [snapshot]);
}
async function resizeSettingImage(file: File, maxDimension: number, maxLength: number, format: "image/png" | "image/jpeg") {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > 15_000_000) throw new Error("Choose an image smaller than 15 MB.");
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Unable to read the selected image."));
    reader.onerror = () => reject(new Error("Unable to read the selected image."));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const preview = new window.Image();
    preview.onload = () => resolve(preview);
    preview.onerror = () => reject(new Error("The selected image could not be decoded."));
    preview.src = source;
  });
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to prepare the selected image.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const result = format === "image/png" ? canvas.toDataURL(format) : canvas.toDataURL(format, 0.82);
  if (result.length > maxLength) throw new Error("That image is too large after resizing. Choose a smaller image.");
  return result;
}
const isServiceProduct = (product: Product) => product.item_type === "service"
  || /^services?$/i.test(product.category?.trim() ?? "");
function errorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object") {
    if ("message" in error && typeof error.message === "string" && error.message.trim()) return error.message;
    if ("error_description" in error && typeof error.error_description === "string" && error.error_description.trim()) {
      return error.error_description;
    }
  }
  return "Something went wrong.";
}
const randomHex = (length = 4) => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(length)),
  byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();

function Field({ name, label, value, onChange, type = "text", placeholder, min, max, step, required, readOnly, autoComplete }: {
  name?: string;
  label: string; value: string | number; onChange?: (value: string) => void; type?: string; placeholder?: string;
  min?: number; max?: number; step?: number; required?: boolean; readOnly?: boolean; autoComplete?: string;
}) {
  return <label className="block min-w-[120px] flex-1">
    <span className={labelClass}>{label}</span>
    <input className={`${inputClass} w-full`} name={name} type={type} value={onChange ? value : undefined} defaultValue={onChange ? undefined : value}
      onChange={onChange ? event => onChange(event.target.value) : undefined} placeholder={placeholder} min={min} max={max}
      step={step} required={required} readOnly={readOnly} autoComplete={autoComplete} />
  </label>;
}

function SelectField({ label, value, onChange, options }: {
  label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[];
}) {
  return <label className="block min-w-[120px] flex-1"><span className={labelClass}>{label}</span>
    <select className={`${inputClass} w-full`} value={value} onChange={event => onChange(event.target.value)}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

function Button({ children, onClick, kind = "primary", disabled = false, type = "button", className = "", ariaLabel }: {
  children: ReactNode; onClick?: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; type?: "button" | "submit";
  className?: string; ariaLabel?: string;
}) {
  return <button type={type} onClick={onClick} disabled={disabled}
    aria-label={ariaLabel} className={`${kind === "ghost" ? ghostClass : buttonClass} ${kind === "danger" ? "!bg-[#b42318]" : ""} ${className}`}>{children}</button>;
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`${panelClass} ${className}`}>{children}</section>;
}

function Table({ headings, children, empty, scrollable = true, className = "" }: {
  headings: ReactNode[]; children?: ReactNode; empty?: string; scrollable?: boolean; className?: string;
}) {
  const hasRows = children != null && (!Array.isArray(children) || children.length > 0);
  return <div className={scrollable ? "overflow-x-auto" : "w-full min-w-0 overflow-hidden"}><table className={`${tableClass} ${className}`}><thead><tr>{headings.map((heading, index) =>
    <th key={index}>{heading}</th>)}</tr></thead>
    <tbody>{hasRows ? children : <tr><td colSpan={headings.length}>{empty ?? "No records found."}</td></tr>}</tbody>
  </table></div>;
}

function FullScreen() {
  return <Button kind="ghost" onClick={() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  }}>⛶ Full screen</Button>;
}

function usePrintRequest() {
  const [printing, setPrinting] = useState(false);
  const printingRef = useRef(false);
  const cooldownUntil = useRef(0);
  const resetTimer = useRef<number | null>(null);
  const finishPrinting = useCallback(() => {
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = null;
    printingRef.current = false;
    cooldownUntil.current = Date.now() + 1000;
    setPrinting(false);
  }, []);

  useEffect(() => {
    window.addEventListener("afterprint", finishPrinting);
    return () => {
      window.removeEventListener("afterprint", finishPrinting);
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    };
  }, [finishPrinting]);

  const print = useCallback(() => {
    if (printingRef.current || Date.now() < cooldownUntil.current) return;
    printingRef.current = true;
    setPrinting(true);
    resetTimer.current = window.setTimeout(finishPrinting, 120_000);
    window.print();
  }, [finishPrinting]);

  return { printing, print };
}

const defaultSettings = (businessName: string): Settings => ({
  id: 1, business_name: businessName, address: null, contact: null, tin: null, vat_tin: null, min_number: null,
  serial_number: null, show_tin: false, vat_rate: 12, low_stock_threshold: 3, receipt_footer: "Thank you for shopping with us!",
  letter_footer: null, paper_size: "80",
});

export default function POSApp() {
  const { settings: appearance, error: appearanceError } = useAppearanceSettings();
  const [connection] = useState(() => {
    if (typeof window === "undefined") return { client: null, error: "" };
    try {
      return { client: getSupabaseBrowserClient(), error: "" };
    } catch (error) {
      return { client: null, error: errorMessage(error) };
    }
  });
  const supabase = connection.client;
  const configurationError = connection.error;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<Settings>(defaultSettings("PROACTIVE COMPUTER TRADING"));
  const [view, setView] = useState<View>("dash");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoringSession, setRestoringSession] = useState(true);
  const [receiptPrompt, setReceiptPrompt] = useState<ReceiptPrompt | null>(null);
  const drawerPort = useRef<DrawerPort | null>(null);
  const [drawerConnected, setDrawerConnected] = useState(false);

  const refresh = useCallback(async (client: NonNullable<typeof supabase>, profileId: string) => {
    const [profileResult, productsResult, shiftsResult, salesResult, customersResult, itemsResult, expensesResult, settingsResult] = await Promise.all([
      client.from("profiles").select("id, username, full_name, role").eq("id", profileId).single(),
      client.from("products").select("*").order("name"),
      client.from("shifts").select("*").order("opened_at", { ascending: false }).limit(500),
      client.from("sales").select("*").order("sold_at", { ascending: false }).limit(1000),
      client.from("customers").select("*").order("created_at", { ascending: false }).limit(1000),
      client.from("sale_items").select("sale_id, product_id, product_name, quantity, unit_price, unit_cost, serial_number, tax_type, line_total").limit(5000),
      client.from("expenses").select("*").order("incurred_at", { ascending: false }).limit(1000),
      client.from("company_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    const results = [profileResult, productsResult, shiftsResult, salesResult, customersResult, itemsResult, expensesResult, settingsResult];
    const failed = results.find(result => result.error);
    if (failed?.error) throw failed.error;
    if (!profileResult.data) throw new Error("No matching profile was found.");

    const refreshedProfile = profileResult.data as Profile;
    setProfile(refreshedProfile);
    if (refreshedProfile.role === "cashier") setView("pos");
    setProducts((productsResult.data ?? []) as Product[]);
    setShifts((shiftsResult.data ?? []) as Shift[]);
    setSales((salesResult.data ?? []) as Sale[]);
    setCustomers((customersResult.data ?? []) as Customer[]);
    setSaleItems((itemsResult.data ?? []) as SaleItem[]);
    setExpenses((expensesResult.data ?? []) as Expense[]);
    setSettings((settingsResult.data as Settings | null) ?? defaultSettings("PROACTIVE COMPUTER TRADING"));
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const profileId = window.sessionStorage.getItem("pos_profile_id");
    let active = true;
    const timer = window.setTimeout(() => {
      if (!profileId) {
        setRestoringSession(false);
        return;
      }

      void refresh(supabase, profileId).catch(error => {
        if (active) {
          window.sessionStorage.removeItem("pos_profile_id");
          setNotice({ kind: "error", text: errorMessage(error) });
        }
      }).finally(() => {
        if (active) setRestoringSession(false);
      });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [refresh, supabase]);

  const currentShift = shifts.find(shift => shift.cashier_id === profile?.id && !shift.closed_at) ?? null;
  const posProfileId = profile?.id ?? "signed-out";
  const businessName = settings.business_name || "PROACTIVE COMPUTER TRADING";

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget);
    try {
      setBusy(true);
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: normalizeUsername(String(form.get("username") ?? "")),
          password: String(form.get("password") ?? ""),
        }),
      });
      const result = await response.json() as { profile?: Profile; error?: string };
      if (!response.ok || !result.profile) throw new Error(result.error ?? "Unable to log in.");
      await refresh(supabase, result.profile.id);
      window.sessionStorage.setItem("pos_profile_id", result.profile.id);
      setView(result.profile.role === "cashier" ? "pos" : "dash");
      setNotice(null);
    } catch (error) {
      setNotice({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    window.sessionStorage.removeItem("pos_profile_id");
    setProfile(null);
    setReceiptPrompt(null);
    setProducts([]);
    setShifts([]);
    setSales([]);
    setCustomers([]);
    setSaleItems([]);
    setExpenses([]);
    setNotice(null);
  }

  async function runAction(action: () => Promise<void>, success?: string): Promise<boolean> {
    try {
      setBusy(true);
      await action();
      if (success) setNotice({ kind: "success", text: success });
      return true;
    } catch (error) {
      setNotice({ kind: "error", text: errorMessage(error) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function reload() {
    if (!supabase || !profile) return;
    await refresh(supabase, profile.id);
  }

  async function chargeSale(sale: CheckoutSale): Promise<boolean> {
    if (!supabase || !profile || !currentShift) {
      setNotice({ kind: "error", text: "Open a shift before charging a sale." });
      return false;
    }

    let saleCommitted = false;
    setBusy(true);
    try {
      const receiptNumber = `PCT-${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}-${randomHex()}`;
      const { data: saleId, error } = await supabase.rpc("process_pos_sale", {
        p_cashier_id: profile.id,
        p_receipt_number: receiptNumber,
        p_shift_id: currentShift.id,
        p_customer: sale.customer,
        p_items: sale.items,
        p_discount_type: sale.discountType,
        p_discount_input: sale.discountInput,
        p_payment_method: sale.payment,
        p_payment_reference: sale.reference,
        p_amount_paid: sale.amountPaid,
      });
      if (error) throw error;
      saleCommitted = true;

      const issues: string[] = [];
      let savedReceipt: ReceiptPrompt | null = null;
      try {
        if (typeof saleId !== "string" || !saleId) throw new Error("The saved sale did not return a receipt ID.");
        const [saleResult, itemsResult] = await Promise.all([
          supabase.from("sales").select("*").eq("id", saleId).single(),
          supabase.from("sale_items")
            .select("sale_id, product_id, product_name, quantity, unit_price, unit_cost, serial_number, tax_type, line_total")
            .eq("sale_id", saleId),
        ]);
        if (saleResult.error) throw saleResult.error;
        if (itemsResult.error) throw itemsResult.error;
        if (!saleResult.data || !itemsResult.data?.length) throw new Error("The saved receipt details could not be found.");

        const itemOrder = new Map(sale.items.map((item, index) => [item.product_id, index]));
        const orderedItems = (itemsResult.data as SaleItem[]).sort((left, right) =>
          (itemOrder.get(left.product_id ?? "") ?? Number.MAX_SAFE_INTEGER)
          - (itemOrder.get(right.product_id ?? "") ?? Number.MAX_SAFE_INTEGER));
        savedReceipt = { sale: saleResult.data as Sale, items: orderedItems, cashierName: profile.full_name };
      } catch (error) {
        issues.push(`Receipt preview could not be loaded: ${errorMessage(error)}`);
      }

      try {
        await reload();
      } catch (error) {
        issues.push(`POS data could not be refreshed: ${errorMessage(error)}`);
      }

      if (savedReceipt) setReceiptPrompt(savedReceipt);
      if (sale.payment === "Cash" && appearance.openDrawerOnCash) {
        try {
          await sendDrawerPulse();
        } catch (error) {
          issues.push(`Cash drawer could not open: ${errorMessage(error)}`);
        }
      }

      setNotice(issues.length
        ? { kind: "error", text: `Sale recorded. ${issues.join(" ")}` }
        : { kind: "success", text: "Sale recorded. Review the receipt and choose Print or Skip." });
      return true;
    } catch (error) {
      setNotice({
        kind: "error",
        text: saleCommitted ? `Sale recorded, but receipt processing failed: ${errorMessage(error)}` : errorMessage(error),
      });
      return saleCommitted;
    } finally {
      setBusy(false);
    }
  }

  async function connectDrawer() {
    if (!("serial" in navigator)) throw new Error("Web Serial is unavailable. Use Chrome or Edge on a secure connection.");
    const serial = (navigator as Navigator & { serial?: WebSerialApi }).serial;
    if (!serial) throw new Error("Web Serial is unavailable. Use Chrome or Edge on a secure connection.");
    const port = await serial.requestPort();
    await port.open({ baudRate: 9600 });
    drawerPort.current = port;
    setDrawerConnected(true);
  }

  async function sendDrawerPulse() {
    const port = drawerPort.current;
    if (!port) throw new Error("Connect a compatible cash drawer or printer in Settings first.");
    const writer = port.writable?.getWriter();
    if (!writer) throw new Error("The connected device does not support serial output.");
    try {
      await writer.write(new Uint8Array([27, 112, 0, 25, 250]));
    } finally {
      writer.releaseLock();
    }
  }

  const views: Record<View, ReactNode> = {
    dash: <Dashboard profile={profile} products={products} sales={sales} expenses={expenses} settings={settings} onAddExpense={data =>
      runAction(async () => {
        if (!supabase || !profile) throw new Error("Sign in first.");
        const { error } = await supabase.from("expenses").insert({ ...data, created_by: profile.id });
        if (error) throw error;
        await reload();
      }, "Expense recorded.")} />,
    pos: <POS key={posProfileId} profileId={posProfileId} products={products} shift={currentShift} settings={settings} busy={busy}
      onError={message => setNotice({ kind: "error", text: message })} onCharge={chargeSale} />,
    shift: <Shift profile={profile} shifts={shifts} sales={sales} currentShift={currentShift} busy={busy}
      onOpen={openingCash => runAction(async () => {
        if (!supabase || !profile) throw new Error("Sign in first.");
        const { error } = await supabase.from("shifts").insert({ cashier_id: profile.id, opening_cash: openingCash });
        if (error) throw error;
        await reload();
      }, "Shift opened.").then(() => undefined)}
      onClose={(shift, countedCash) => runAction(async () => {
        if (!supabase) throw new Error("Sign in first.");
        const { error } = await supabase.from("shifts").update({ closed_at: new Date().toISOString(), counted_cash: countedCash }).eq("id", shift.id);
        if (error) throw error;
        await reload();
      }, "Shift closed.").then(() => undefined)} />,
    sales: <Sales sales={sales} profiles={profile ? [profile] : []} saleItems={saleItems} settings={settings} appearance={appearance} />,
    cli: <Clients sales={sales} customers={customers} saleItems={saleItems} />,
    inv: <Inventory products={products} lowStockThreshold={settings.low_stock_threshold} canManage={profile?.role === "admin"} busy={busy}
      onAdd={product => runAction(async () => {
        if (!supabase) throw new Error("Sign in first.");
        const { error } = await supabase.from("products").insert(product);
        if (error) throw error;
        await reload();
      }, "Product saved.")}
      onUpdate={(productId, product) => runAction(async () => {
        if (!supabase || !profile) throw new Error("Sign in first.");
        const existingProduct = products.find(item => item.id === productId);
        if (!existingProduct) throw new Error("The product could not be found.");
        const { stock, ...details } = product;
        const { error } = await supabase.from("products").update(details).eq("id", productId);
        if (error) throw error;
        const stockDelta = stock - existingProduct.stock;
        let updatedStock = existingProduct.stock;
        if (stockDelta !== 0) {
          const result = await supabase.rpc("adjust_product_stock", {
            p_product_id: productId,
            p_quantity_delta: stockDelta,
            p_note: "Updated from inventory",
            p_changed_by: profile.id,
          });
          if (result.error) throw result.error;
          if (typeof result.data !== "number") throw new Error("The stock adjustment did not return an updated quantity.");
          updatedStock = result.data;
        }
        setProducts(current => current.map(item => item.id === productId ? { ...item, ...details, stock: updatedStock } : item));
        await reload();
      }, "Product updated.")}
      onDelete={productId => runAction(async () => {
        if (!supabase) throw new Error("Sign in first.");
        const deletion = supabase.from("products").delete();
        const { error } = Array.isArray(productId)
          ? await deletion.in("id", productId)
          : await deletion.eq("id", productId);
        if (error) throw error;
        await reload();
      }, Array.isArray(productId) ? "Selected products deleted." : "Product deleted.")} />,
    rep: <Reports sales={sales} saleItems={saleItems} expenses={expenses} shifts={shifts} products={products} settings={settings} profile={profile} />,
    usr: <Users currentUser={profile} busy={busy} />,
    set: <SettingsPanel settings={settings} appearance={appearance} appearanceError={appearanceError}
      canManage={profile?.role === "admin"} busy={busy} drawerConnected={drawerConnected}
      onConnectDrawer={() => runAction(connectDrawer, "Cash drawer / printer connected.")}
      onTestDrawer={() => runAction(sendDrawerPulse, "Cash drawer test pulse sent.")}
      onSave={next => runAction(async () => {
        if (!supabase) throw new Error("Sign in first.");
        const { error } = await supabase.from("company_settings").upsert(next, { onConflict: "id" });
        if (error) throw error;
        await reload();
      }, "Settings saved.")} />,
    bak: <Backup supabase={supabase} role={profile?.role ?? "cashier"} />,
  };

  if (configurationError) return <div className="flex min-h-screen items-center justify-center bg-[#0a1120] p-4 text-[#f87171]">{configurationError}</div>;
  if (!profile) return <Login businessName={businessName} appearance={appearance} busy={busy} restoringSession={restoringSession} notice={notice} onSubmit={signIn} />;

  const activeView: View = profile.role === "cashier"
    ? (cashierViews.includes(view) ? view : "pos")
    : view;

  return <div className="min-h-screen bg-[#0a1120] font-[system-ui,Segoe_UI,Arial,sans-serif] text-sm leading-[1.4] text-[#e8edf8] [overscroll-behavior-y:contain]">
    <div className="flex min-h-screen max-[800px]:flex-col">
      <aside className="flex w-[196px] shrink-0 flex-col gap-1 bg-[linear-gradient(180deg,#0c2b2e,#07171a)] px-2 py-3 text-white max-[800px]:sticky max-[800px]:top-0 max-[800px]:z-[4] max-[800px]:w-auto max-[800px]:flex-row max-[800px]:gap-1.5 max-[800px]:overflow-x-auto max-[800px]:p-1.5">
        <div className="mb-2 border-b border-white/20 px-1 pb-[14px] pt-1.5 text-center text-xs font-bold max-[800px]:hidden">
          {appearance.receiptLogo && <Image src={appearance.receiptLogo} alt="" width={140} height={appearance.receiptLogoHeight}
            unoptimized className="mx-auto mb-2 object-contain" style={{ height: appearance.receiptLogoHeight, objectFit: appearance.receiptLogoFit }} />}
          {businessName}
        </div>
        {tabs.filter(tab => profile.role === "admin" || cashierViews.includes(tab.id)).map(tab =>
          <button key={tab.id} type="button" onClick={() => setView(tab.id)}
            className={`cursor-pointer whitespace-nowrap rounded-[10px] border-0 px-3 py-[10px] text-left text-sm font-semibold hover:bg-white/10 ${activeView === tab.id ? "bg-white text-[#0f766e] hover:bg-white" : "bg-transparent text-[#cfd9ee]"}`}>
            {tab.label}
          </button>)}
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-3 border-b border-[#23304d] bg-[#111b31] px-[14px] py-2 max-[800px]:sticky max-[800px]:top-0 max-[800px]:z-[5] max-[800px]:gap-2 max-[800px]:px-[10px] max-[800px]:py-1.5">
          <b className="text-base">{tabs.find(tab => tab.id === activeView)?.label}</b>
          <span className="flex-1" /><span>{profile.full_name}{currentShift ? " · Shift open" : " · No open shift"}</span>
          <FullScreen /><Button kind="ghost" onClick={() => void signOut()}>Log out</Button>
        </header>
        <main className="mx-auto max-w-[1400px] p-3">
          {notice && <div role="status" className={`mb-3 rounded-lg border p-3 ${notice.kind === "error" ? "border-[#f87171] text-[#f87171]" : "border-[#22c55e] text-[#22c55e]"}`}>
            {notice.text}<button className="float-right" onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button>
          </div>}
          {views[activeView]}
        </main>
      </div>
    </div>
    {receiptPrompt && <ThermalReceiptModal sale={receiptPrompt.sale} items={receiptPrompt.items}
      cashierName={receiptPrompt.cashierName} settings={settings} appearance={appearance}
      paperSize={settings.paper_size === "58" ? "58" : "80"} afterCharge onClose={() => setReceiptPrompt(null)} />}
  </div>;
}

function Login({ businessName, appearance, busy, restoringSession, notice, onSubmit }: {
  businessName: string; appearance: AppearanceSettings; busy: boolean; restoringSession: boolean; notice: Notice | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  return <div className="login-layout min-h-screen min-h-[100dvh] bg-[#0a1120] font-[system-ui,Segoe_UI,Arial,sans-serif] text-[#e8edf8]">
    <div className="flex flex-col items-center justify-center bg-[linear-gradient(160deg,#0c2b2e,#0f766e)] p-6 text-center text-white max-[800px]:hidden">
      {appearance.loginCover
        ? <div className="relative mb-2 max-w-full overflow-hidden"
          style={{ width: appearance.loginCoverWidth, height: appearance.loginCoverHeight, maxHeight: "85vh" }}>
          <Image src={appearance.loginCover} alt="Business login cover" fill unoptimized style={{
            objectFit: appearance.loginCoverFit,
            objectPosition: `${appearance.loginCoverX}% ${appearance.loginCoverY}%`,
            transform: `scale(${appearance.loginCoverZoom / 100})`,
            transformOrigin: `${appearance.loginCoverX}% ${appearance.loginCoverY}%`,
          }} />
        </div>
        : <svg viewBox="0 0 240 180" className="mb-2 w-[180px] max-w-full" role="img" aria-label="Point of sale terminal">
        <rect x="30" y="100" width="180" height="60" rx="8" fill="#fff" opacity=".95" />
        <rect x="50" y="40" width="100" height="70" rx="8" fill="#0b2a5b" stroke="#fff" strokeWidth="4" />
        <rect x="60" y="50" width="80" height="40" rx="4" fill="#60a5fa" />
        <path d="M68 80l16-14 14 10 22-20 12 8" stroke="#fff" strokeWidth="4" fill="none" />
        <rect x="150" y="70" width="50" height="40" rx="6" fill="#fff" />
        <rect x="156" y="76" width="38" height="12" rx="2" fill="#15803d" />
        <g fill="#0b2a5b">
          <circle cx="162" cy="98" r="3" /><circle cx="172" cy="98" r="3" />
          <circle cx="182" cy="98" r="3" /><circle cx="192" cy="98" r="3" />
        </g>
        <rect x="60" y="125" width="120" height="8" rx="4" fill="#0b2a5b" opacity=".2" />
      </svg>}
      {(!appearance.loginCover || appearance.showBusinessName) && <>
        <h1 className="mb-1 mt-2 text-[22px] font-bold">{businessName}</h1><div className="text-sm">Retail Point of Sale</div>
      </>}
    </div>
    <div className="flex min-w-0 items-center justify-center p-4 sm:p-6">
      <form onSubmit={onSubmit} className="w-full max-w-[320px] rounded-xl border border-[#23304d] bg-[#111b31] p-4 shadow-[0_16px_48px_rgba(0,0,0,0.2)]">
        <div className="mb-3 text-center">
          {appearance.receiptLogo && <Image src={appearance.receiptLogo} alt="Business logo" width={220} height={appearance.receiptLogoHeight}
            unoptimized className="mx-auto mb-2 max-h-20 max-w-full object-contain" style={{ height: appearance.receiptLogoHeight, objectFit: appearance.receiptLogoFit }} />}
          <h2 className="mb-1 text-[17px] font-bold">{businessName}</h2><small className="text-[#c5cee0]">Point of Sale — please log in</small>
        </div>
        <Field name="username" label="Username" value="" required autoComplete="username" placeholder="Enter your username" />
        <label className="mt-2 block"><span className={labelClass}>Password</span><span className="flex gap-1.5">
          <input name="password" type={showPassword ? "text" : "password"} className={`${inputClass} min-w-0 flex-1`} autoComplete="current-password" required />
          <button type="button" title="Show / hide password" aria-label="Show or hide password" className={ghostClass} onClick={() => setShowPassword(!showPassword)}>👁</button>
        </span></label>
        <p className="mb-3 mt-2"><Button type="submit" disabled={busy || restoringSession} className="w-full">
          {busy ? "Signing in…" : restoringSession ? "Checking saved session…" : "Log in"}
        </Button></p>
        {notice && <p role="alert" className="text-[#f87171]">{notice.text}</p>}
        <p className="mb-0 mt-3 text-center"><FullScreen /></p>
      </form>
    </div>
  </div>;
}

function Dashboard({ profile, products, sales, expenses, settings, onAddExpense }: {
  profile: Profile | null; products: Product[]; sales: Sale[]; expenses: Expense[]; settings: Settings;
  onAddExpense: (expense: { category: string; description: string; amount: number; incurred_at: string }) => Promise<boolean>;
}) {
  const [search, setSearch] = useState("");
  const [transactionType, setTransactionType] = useState<"all" | "sale" | "expense">("all");
  const [transactionFrom, setTransactionFrom] = useState("");
  const [transactionTo, setTransactionTo] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const todaySales = sales.filter(sale => sale.sold_at.slice(0, 10) === today);
  const todayExpenses = expenses.filter(expense => expense.incurred_at.slice(0, 10) === today);
  const gross = todaySales.reduce((sum, sale) => sum + Number(sale.total), 0);
  const expenseTotal = todayExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const lowStock = products.filter(product => !isServiceProduct(product) && product.stock <= settings.low_stock_threshold).length;
  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const total = sales.filter(sale => sale.sold_at.slice(0, 10) === key).reduce((sum, sale) => sum + Number(sale.total), 0);
    return { label: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }), total };
  });
  const chartMax = Math.max(1, ...lastSevenDays.map(day => day.total));
  const transactions = [
    ...sales.map(sale => ({
      id: sale.id, date: sale.sold_at, type: "sale" as const, reference: sale.receipt_number,
      detail: `${sale.payment_method}${sale.customer_snapshot?.full_name ? ` · ${sale.customer_snapshot.full_name}` : ""}`,
      amount: Number(sale.total),
    })),
    ...expenses.map(expense => ({
      id: expense.id, date: expense.incurred_at, type: "expense" as const, reference: expense.id,
      detail: `${expense.category}: ${expense.description}`, amount: -Number(expense.amount),
    })),
  ].filter(transaction => (transactionType === "all" || transaction.type === transactionType)
    && (!transactionFrom || transaction.date.slice(0, 10) >= transactionFrom)
    && (!transactionTo || transaction.date.slice(0, 10) <= transactionTo))
    .sort((first, second) => new Date(second.date).getTime() - new Date(first.date).getTime());
  const moneyIn = transactions.reduce((sum, transaction) => sum + Math.max(0, transaction.amount), 0);
  const moneyOut = -transactions.reduce((sum, transaction) => sum + Math.min(0, transaction.amount), 0);

  async function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const saved = await onAddExpense({
      category: String(data.get("category")),
      description: String(data.get("description")).trim(),
      amount: Number(data.get("amount")),
      incurred_at: new Date(`${data.get("date")}T12:00:00`).toISOString(),
    });
    if (saved) form.reset();
  }

  return <>
    <Stats items={[["Today’s sales", money(gross)], ["Today’s expenses", money(expenseTotal)], ["Today’s net", money(gross - expenseTotal)],
      ["Transactions", String(todaySales.length)], ["Items in stock", String(products.reduce((sum, product) => sum + Number(product.stock), 0))], ["Low stock", String(lowStock)]]} />
    <Panel>
      <h2 className="mb-2 text-[17px] font-bold">Last 7 days</h2>
      <div className="dashboard-bars" aria-label="Daily sales for the last seven days">
        {lastSevenDays.map(day => <div className="dashboard-bar-column" key={day.label} title={`${day.label}: ${money(day.total)}`}>
          <div className="dashboard-bar-track"><div className="dashboard-bar" style={{ height: `${Math.max(day.total ? 4 : 1, day.total / chartMax * 100)}%` }} /></div>
          <small>{day.label}</small>
        </div>)}
      </div>
    </Panel>
    <Panel><h2 className="mb-2 text-[17px] font-bold">Recent sales</h2>
      <Table headings={["Date & time", "Receipt", "Payment", "Total"]} empty="No sales yet">
        {sales.slice(0, 8).map(sale => <tr key={sale.id}><td>{dateTime(sale.sold_at)}</td><td>{sale.receipt_number}</td><td>{sale.payment_method}</td><td>{money(Number(sale.total))}</td></tr>)}
      </Table>
    </Panel>
    <Panel><h2 className="mb-2 text-[17px] font-bold">💸 Record expense</h2>
      <form onSubmit={event => void addExpense(event)} className="flex flex-wrap items-end gap-2">
        <label className="block min-w-[120px] flex-1"><span className={labelClass}>Category</span><select name="category" className={`${inputClass} w-full`}>
          {["Supplies", "Rent", "Utilities", "Salaries", "Transport", "Inventory Purchase", "Repairs", "Others"].map(item => <option key={item}>{item}</option>)}</select></label>
        <Field name="description" label="Description" value="" placeholder="e.g. Electric bill" required />
        <Field name="date" label="Date" type="date" value={today} required />
        <Field name="amount" label="Amount ₱" type="number" min={0.01} step={0.01} value="" required />
        <Button type="submit">Add expense</Button>
      </form>
      <p className="mb-0 mt-2">Today: <b>{money(expenseTotal)}</b> · This month: <b>{money(expenses.filter(expense => expense.incurred_at.slice(0, 7) === today.slice(0, 7)).reduce((sum, expense) => sum + Number(expense.amount), 0))}</b></p>
    </Panel>
    <Panel><h2 className="mb-2 text-[17px] font-bold">Expenses</h2>
      <input className={`${inputClass} mb-2`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search expenses…" />
      <Table headings={["Date", "Category", "Description", "Amount"]} empty="No expenses recorded">
        {expenses.filter(expense => `${expense.category} ${expense.description}`.toLowerCase().includes(search.toLowerCase())).slice(0, 12).map(expense =>
          <tr key={expense.id}><td>{dateTime(expense.incurred_at)}</td><td>{expense.category}</td><td>{expense.description}</td><td>{money(Number(expense.amount))}</td></tr>)}
      </Table>
    </Panel>
    <Panel><h2 className="mb-2 text-[17px] font-bold">🧾 Transaction history</h2>
      <div className="mb-2 flex flex-wrap items-end gap-2">
        <SelectField label="Type" value={transactionType} onChange={value => setTransactionType(value as typeof transactionType)} options={[
          { value: "all", label: "All transactions" }, { value: "sale", label: "Sales" }, { value: "expense", label: "Expenses" },
        ]} />
        <Field label="From" type="date" value={transactionFrom} onChange={setTransactionFrom} />
        <Field label="To" type="date" value={transactionTo} onChange={setTransactionTo} />
        <Button kind="ghost" onClick={() => { setTransactionType("all"); setTransactionFrom(""); setTransactionTo(""); }}>Reset</Button>
      </div>
      <Stats items={[["Money in", moneyIn ? money(moneyIn) : money(0)], ["Money out", money(moneyOut)], ["Net", money(moneyIn - moneyOut)], ["Records", String(transactions.length)]]} />
      <Table headings={["Date & time", "Type", "Reference", "Details", "Amount"]} empty="No transactions in this period">
        {transactions.slice(0, 100).map(transaction => <tr key={`${transaction.type}-${transaction.id}`}>
          <td>{dateTime(transaction.date)}</td><td>{transaction.type === "sale" ? "🟢 Sale" : "🔴 Expense"}</td>
          <td>{transaction.reference}</td><td>{transaction.detail}</td>
          <td className={transaction.amount < 0 ? "text-[#f87171]" : "text-[#22c55e]"}>{transaction.amount < 0 ? "-" : ""}{money(Math.abs(transaction.amount))}</td>
        </tr>)}
      </Table>
      {transactions.length > 100 && <p className="mb-0 mt-2 text-xs text-[#93a1bd]">Showing the latest 100 of {transactions.length} records.</p>}
    </Panel>
    <span className="sr-only">Signed in as {profile?.full_name}</span>
  </>;
}

function Stats({ items }: { items: [string, string][] }) {
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">{items.map(([name, value]) =>
    <div key={name} className="rounded-[10px] bg-[#111b31] p-[10px]">{name}<b className="block text-xl">{value}</b></div>)}</div>;
}

function POS({ profileId, products, shift, settings, busy, onError, onCharge }: {
  profileId: string;
  products: Product[]; shift: Shift | null; settings: Settings; busy: boolean; onError: (message: string) => void;
  onCharge: (sale: CheckoutSale) => Promise<boolean>;
}) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [payment, setPayment] = useState<Payment>("Cash");
  const [cash, setCash] = useState("");
  const [reference, setReference] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountInput, setDiscountInput] = useState("0");
  const [customer, setCustomer] = useState<CustomerDraft>({ full_name: "", address: "", contact: "", tin: "", business_style: "" });
  const storageKey = `pct-pos-draft-v1:${profileId}`;
  const storageFailed = useRef(false);
  const skipDraftSave = useRef(false);
  const productsRef = useRef(products);
  const onErrorRef = useRef(onError);
  useEffect(() => { productsRef.current = products; }, [products]);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  useEffect(() => {
    skipDraftSave.current = true;
    let saved: string | null;
    try {
      saved = window.localStorage.getItem(storageKey);
    } catch (error) {
      storageFailed.current = true;
      onErrorRef.current(`Sale draft could not be loaded from browser storage: ${errorMessage(error)}`);
      return;
    }

    if (!saved) return;
    const timer = window.setTimeout(() => {
      try {
        const parsed: unknown = JSON.parse(saved);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Saved sale draft has an invalid format.");
        }
        const draft = parsed as Record<string, unknown>;
        if (typeof draft.search === "string") setSearch(draft.search);
        if (draft.selectedCategory === null || typeof draft.selectedCategory === "string") {
          setSelectedCategory(draft.selectedCategory);
        }
        if (Array.isArray(draft.cart)) {
          const restoredCart: CartLine[] = [];
          for (const entry of draft.cart) {
            if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
            const line = entry as Record<string, unknown>;
            if (typeof line.productId !== "string" || typeof line.quantity !== "number"
              || !Number.isInteger(line.quantity) || line.quantity < 1) continue;
            const product = productsRef.current.find(item => item.id === line.productId);
            if (!product) continue;
            const quantity = isServiceProduct(product) ? line.quantity : Math.min(product.stock, line.quantity);
            if (quantity < 1) continue;
            restoredCart.push({
              product,
              quantity,
              name: typeof line.name === "string" ? line.name : product.name,
              price: typeof line.price === "number" && Number.isFinite(line.price) && line.price >= 0
                ? line.price : Number(product.price),
            });
          }
          setCart(restoredCart);
        }
        if (draft.payment === "Cash" || draft.payment === "GCash" || draft.payment === "Bank Transfer" || draft.payment === "Credit") {
          setPayment(draft.payment);
        }
        if (typeof draft.cash === "string") setCash(draft.cash);
        if (typeof draft.reference === "string") setReference(draft.reference);
        if (draft.discountType === "percent" || draft.discountType === "fixed") setDiscountType(draft.discountType);
        if (typeof draft.discountInput === "string") setDiscountInput(draft.discountInput);
        if (draft.customer && typeof draft.customer === "object" && !Array.isArray(draft.customer)) {
          const savedCustomer = draft.customer as Record<string, unknown>;
          setCustomer({
            full_name: typeof savedCustomer.full_name === "string" ? savedCustomer.full_name : "",
            address: typeof savedCustomer.address === "string" ? savedCustomer.address : "",
            contact: typeof savedCustomer.contact === "string" ? savedCustomer.contact : "",
            tin: typeof savedCustomer.tin === "string" ? savedCustomer.tin : "",
            business_style: typeof savedCustomer.business_style === "string" ? savedCustomer.business_style : "",
          });
        }
      } catch (error) {
        onErrorRef.current(`Saved sale draft could not be loaded: ${errorMessage(error)}`);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey]);

  useEffect(() => {
    if (skipDraftSave.current) {
      skipDraftSave.current = false;
      return;
    }
    if (storageFailed.current) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        search,
        selectedCategory,
        cart: cart.map(line => ({
          productId: line.product.id, quantity: line.quantity, name: line.name, price: line.price,
        })),
        payment,
        cash,
        reference,
        discountType,
        discountInput,
        customer,
      }));
    } catch (error) {
      storageFailed.current = true;
      onErrorRef.current(`Sale draft could not be saved to browser storage: ${errorMessage(error)}`);
    }
  }, [storageKey, search, selectedCategory, cart, payment, cash, reference, discountType, discountInput, customer]);

  const activeProducts = products.filter(product => product.is_active);
  const categories = [...new Set(activeProducts.map(product => product.category?.trim()).filter((category): category is string => Boolean(category)))];
  const items = activeProducts.filter(product =>
    (!selectedCategory || product.category?.trim() === selectedCategory)
    && `${product.name} ${product.barcode} ${product.category ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const subtotal = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discount = discountType === "percent" ? Math.min(subtotal, subtotal * Math.max(0, Number(discountInput) || 0) / 100) : Math.min(subtotal, Math.max(0, Number(discountInput) || 0));
  const total = Math.max(0, subtotal - discount);
  const taxableTotal = subtotal ? cart.filter(line => line.product.tax_type === "T")
    .reduce((sum, line) => sum + line.price * line.quantity, 0) * (total / subtotal) : 0;
  const vatIncluded = settings.vat_rate > 0 ? taxableTotal - taxableTotal / (1 + Number(settings.vat_rate) / 100) : 0;
  const change = Math.max(0, (Number(cash) || 0) - total);
  const editingService = cart.find(line => line.product.id === editingServiceId) ?? null;

  function addToCart(product: Product) {
    setCart(current => {
      const existing = current.find(line => line.product.id === product.id);
      if (existing) return current.map(line => line.product.id === product.id
        ? { ...line, quantity: isServiceProduct(product) ? line.quantity + 1 : Math.min(product.stock, line.quantity + 1) } : line);
      return [...current, { product, quantity: 1, name: product.name, price: Number(product.price) }];
    });
  }

  async function charge() {
    try {
      if (!shift) throw new Error("Open your shift before charging a sale.");
      if (!cart.length) throw new Error("Add at least one product to the sale.");
      if (payment === "Cash" && Number(cash) < total) throw new Error("Cash received is less than the sale total.");
      const amountPaid = payment === "Cash" || payment === "Credit" ? Number(cash) || 0 : total;
      const saved = await onCharge({
        customer,
        items: cart.map(line => ({
          product_id: line.product.id,
          quantity: line.quantity,
          ...(isServiceProduct(line.product) ? { name: line.name, price: line.price } : {}),
        })),
        discountType, discountInput: Number(discountInput) || 0, payment,
        reference: reference.trim(), amountPaid,
      });
      if (!saved) return;
      setCart([]);
      setCash("");
      setReference("");
      setCustomer({ full_name: "", address: "", contact: "", tin: "", business_style: "" });
      setDiscountInput("0");
    } catch (error) {
      onError(errorMessage(error));
    }
  }

  return <div className="pos-layout">
    <div><input className={`${inputClass} mb-[10px] w-full !p-3 !text-lg`} placeholder="Scan barcode or search item…" aria-label="Scan barcode or search item" value={search} onChange={event => setSearch(event.target.value)} />
      <div className="pos-category-tabs" role="group" aria-label="Filter products by category">
        <button type="button" className={!selectedCategory ? "active" : ""} aria-pressed={!selectedCategory} onClick={() => setSelectedCategory(null)}>All</button>
        {categories.map(category => <button key={category} type="button" className={selectedCategory === category ? "active" : ""}
          aria-pressed={selectedCategory === category} onClick={() => setSelectedCategory(category)}>{category}</button>)}
      </div>
      {items.length ? <div className="pos-product-grid">{items.map(product => {
        const hue = [...product.name].reduce((value, character) => (value * 31 + character.charCodeAt(0)) % 360, 0);
        return <button key={product.id} type="button" onClick={() => addToCart(product)} disabled={!isServiceProduct(product) && product.stock < 1}
          className="pos-product-card disabled:opacity-50">
          <span aria-hidden="true" className="pos-product-image" style={{
            background: `linear-gradient(135deg, hsl(${hue} 70% 92%), hsl(${hue} 60% 78%))`,
          }}>{product.image_path ? <Image src={product.image_path} alt="" width={100} height={64} unoptimized className="h-full w-full rounded-md object-cover" /> : "📦"}</span>
          <b>{product.name}</b><strong>{money(Number(product.price))}</strong><small>{isServiceProduct(product) ? "Service" : `Stock: ${product.stock}`}</small>
        </button>;
      })}</div> : <p>No active products found.</p>}
    </div>
    <Panel className="sticky top-2 self-start"><h2 className="mb-2 text-[17px] font-bold">Current sale</h2>
      {!shift && <p className="text-[#f87171]">Open your shift in the Shift tab first.</p>}
      {cart.length ? <div className="mb-3 space-y-2">{cart.map(line => <div key={line.product.id} className="flex items-center gap-2 border-b border-[#23304d] pb-2">
        <div className="min-w-0 flex-1"><b className="block truncate">{line.name}</b>
          <small>{money(line.price)} each{line.price !== Number(line.product.price) && ` (list ${money(Number(line.product.price))})`}</small></div>
        {isServiceProduct(line.product) && <Button kind="ghost" ariaLabel={`Edit ${line.name} for this sale`}
          onClick={() => setEditingServiceId(line.product.id)}>✎</Button>}
        <Button kind="ghost" ariaLabel={`Decrease quantity of ${line.name}`} disabled={line.quantity <= 1}
          className="!px-2 !py-1" onClick={() => setCart(current => current.map(item => item.product.id === line.product.id
            ? { ...item, quantity: Math.max(1, item.quantity - 1) } : item))}>−</Button>
        <span className="min-w-6 text-center" aria-label={`Quantity for ${line.name}`}>{line.quantity}</span>
        <Button kind="ghost" ariaLabel={`Increase quantity of ${line.name}`}
          disabled={!isServiceProduct(line.product) && line.quantity >= line.product.stock}
          className="!px-2 !py-1" onClick={() => setCart(current => current.map(item => item.product.id === line.product.id
            ? { ...item, quantity: isServiceProduct(line.product) ? item.quantity + 1 : Math.min(line.product.stock, item.quantity + 1) } : item))}>+</Button>
        <Button kind="ghost" ariaLabel={`Remove ${line.name}`} className="!px-2 !py-1"
          onClick={() => setCart(current => current.filter(item => item.product.id !== line.product.id))}>×</Button>
      </div>)}</div> : <p className="text-[#93a1bd]">Cart is empty</p>}
      <details className="my-2 rounded-lg border border-dashed border-[#23304d] bg-[#0a1120] px-2 py-1.5">
        <summary className="cursor-pointer font-semibold">👤 Customer details (optional)</summary>
        {([["full_name", "Name / Company"], ["address", "Address"], ["contact", "Contact No."], ["tin", "TIN"], ["business_style", "Business Style"]] as const).map(([key, title]) =>
          <input key={key} className={`${inputClass} mt-1 w-full`} placeholder={title} aria-label={title} value={customer[key]} onChange={event => setCustomer({ ...customer, [key]: event.target.value })} />)}
      </details>
      <span className={labelClass}>Discount</span><div className="flex gap-2">
        <select className={inputClass} value={discountType} onChange={event => setDiscountType(event.target.value as "percent" | "fixed")}>
          <option value="percent">Percent %</option><option value="fixed">Manual ₱</option></select>
        <input type="number" min="0" max={discountType === "percent" ? 100 : undefined} value={discountInput} onChange={event => setDiscountInput(event.target.value)} className={inputClass} aria-label="Discount amount" />
      </div>
      <div className="my-3 space-y-1"><div className="flex justify-between"><span>Subtotal</span><b>{money(subtotal)}</b></div>
        <div className="flex justify-between"><span>Discount</span><b>-{money(discount)}</b></div>
        <div className="flex justify-between"><span>VAT included (VATable items)</span><b>{money(vatIncluded)}</b></div>
      </div>
      <div className="text-right text-[26px] font-extrabold text-[#2dd4bf]">{money(total)}</div>
      <span className={labelClass}>Payment method</span><div className="pos-payment-grid">
        {(["Cash", "GCash", "Bank Transfer", "Credit"] as Payment[]).map(method => <button key={method} type="button" onClick={() => setPayment(method)}
          className={`${payment === method ? "bg-[#2dd4bf] text-[#04211f]" : "bg-[#0a1120] text-[#e8edf8]"} rounded-lg border border-[#23304d] px-2 py-2 font-semibold`}>{method}</button>)}
      </div>
      {payment === "Cash" || payment === "Credit"
        ? <label className="block"><span className={labelClass}>{payment === "Cash" ? "Cash received" : "Amount paid (optional)"}</span><input type="number" min="0" step="0.01" value={cash} onChange={event => setCash(event.target.value)} className={`${inputClass} w-full`} /></label>
        : <Field label="Reference no." value={reference} onChange={setReference} />}
      {payment === "Cash" && <><div className="pos-cash-amounts">{[0, 100, 200, 500, 1000].map(amount =>
        <Button key={amount} kind="ghost" onClick={() => setCash(amount ? String((Number(cash) || 0) + amount) : String(total))}>{amount ? `+${amount}` : "Exact"}</Button>)}</div><p>Change: <b>{money(change)}</b></p></>}
      <div className="mt-2 flex gap-2"><Button kind="ghost" className="flex-1" onClick={() => setCart([])}>Clear</Button><Button className="flex-1 !bg-[#22c55e]" disabled={busy || !shift || !cart.length} onClick={() => void charge()}>{busy ? "Saving…" : "CHARGE"}</Button></div>
    </Panel>
    {editingService && <ServiceSaleEditDialog line={editingService}
      onClose={() => setEditingServiceId(null)}
      onApply={(name, price) => {
        setCart(current => current.map(line => line.product.id === editingService.product.id ? { ...line, name, price } : line));
        setEditingServiceId(null);
      }} />}
  </div>;
}

function ServiceSaleEditDialog({ line, onClose, onApply }: {
  line: CartLine; onClose: () => void; onApply: (name: string, price: number) => void;
}) {
  const [name, setName] = useState(line.name);
  const [price, setPrice] = useState(String(line.price));
  const [error, setError] = useState("");

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const description = name.trim();
    const numericPrice = Number(price);
    if (!description || price.trim() === "" || !Number.isFinite(numericPrice) || numericPrice < 0) {
      setError("Enter a description and a valid non-negative price.");
      return;
    }
    onApply(description, Math.round(numericPrice * 100) / 100);
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="presentation"
    onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="w-full max-w-sm rounded-xl border border-[#23304d] bg-[#111b31] p-4 shadow-2xl"
      role="dialog" aria-modal="true" aria-labelledby="edit-service-title">
      <form onSubmit={apply}>
        <h2 id="edit-service-title" className="mb-3 text-lg font-bold">Edit service for this sale</h2>
        <label className="mb-2 block"><span className={labelClass}>Description</span>
          <textarea className={`${inputClass} w-full`} rows={3} value={name} onChange={event => setName(event.target.value)} required />
        </label>
        <label className="block"><span className={labelClass}>Price ₱ (each)</span>
          <input className={`${inputClass} w-full`} type="number" min="0" step="0.01" value={price}
            onChange={event => setPrice(event.target.value)} required />
        </label>
        <p className="my-3 text-xs text-[#93a1bd]">Only this sale changes. Inventory price remains {money(Number(line.product.price))}.</p>
        {error && <p role="alert" className="mb-2 text-sm text-[#f87171]">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">Apply</Button>
        </div>
      </form>
    </div>
  </div>;
}

function Shift({ profile, shifts, sales, currentShift, busy, onOpen, onClose }: {
  profile: Profile | null; shifts: Shift[]; sales: Sale[]; currentShift: Shift | null; busy: boolean;
  onOpen: (openingCash: number) => Promise<void>; onClose: (shift: Shift, countedCash: number) => Promise<void>;
}) {
  const [openingCash, setOpeningCash] = useState("0");
  const [countedCash, setCountedCash] = useState("");
  const shiftSales = currentShift ? sales.filter(sale => sale.shift_id === currentShift.id) : [];
  const expectedCash = Number(currentShift?.opening_cash ?? 0) + shiftSales.filter(sale => sale.payment_method === "Cash").reduce((sum, sale) => sum + Number(sale.total), 0);
  return <>
    <Panel><h2 className="mb-2 text-[17px] font-bold">Shift</h2>
      {currentShift ? <>
        <p>Opened {dateTime(currentShift.opened_at)} · Opening cash {money(Number(currentShift.opening_cash))}</p>
        <p>Expected cash: <b>{money(expectedCash)}</b> · Sales: <b>{money(shiftSales.reduce((sum, sale) => sum + Number(sale.total), 0))}</b></p>
        <div className="flex gap-2"><input aria-label="Counted cash" type="number" min="0" step="0.01" value={countedCash} onChange={event => setCountedCash(event.target.value)} className={inputClass} placeholder="Counted cash" />
          <Button kind="danger" disabled={busy || countedCash === ""} onClick={() => void onClose(currentShift, Number(countedCash))}>Close shift</Button></div>
      </> : <form onSubmit={event => { event.preventDefault(); void onOpen(Number(openingCash)); }} className="flex flex-wrap items-end gap-2">
        <Field label="Opening cash" type="number" min={0} step={0.01} value={openingCash} onChange={setOpeningCash} />
        <Button kind="primary" type="submit" disabled={busy}>Start shift</Button>
      </form>}
    </Panel>
    <Panel><h3 className="mb-2 text-sm font-bold">Recent shifts</h3>
      <Table headings={["Cashier", "Start", "End", "Sales", "Expected", "Counted", "Variance"]} empty="No shifts recorded">
        {shifts.map(shift => {
          const shiftSalesTotal = sales.filter(sale => sale.shift_id === shift.id).reduce((sum, sale) => sum + Number(sale.total), 0);
          const expected = Number(shift.opening_cash) + sales.filter(sale => sale.shift_id === shift.id && sale.payment_method === "Cash").reduce((sum, sale) => sum + Number(sale.total), 0);
          return <tr key={shift.id}><td>{shift.cashier_id === profile?.id ? profile.full_name : "Other cashier"}</td><td>{dateTime(shift.opened_at)}</td>
            <td>{shift.closed_at ? dateTime(shift.closed_at) : "Open"}</td><td>{money(shiftSalesTotal)}</td><td>{money(expected)}</td>
            <td>{shift.counted_cash === null ? "—" : money(Number(shift.counted_cash))}</td>
            <td>{shift.counted_cash === null ? "—" : money(Number(shift.counted_cash) - expected)}</td></tr>;
        })}
      </Table>
    </Panel>
  </>;
}

function ThermalReceiptModal({ sale, items, cashierName, settings, appearance, paperSize, afterCharge = false, onClose }: {
  sale: Sale; items: SaleItem[]; cashierName: string; settings: Settings; appearance: AppearanceSettings;
  paperSize: "58" | "80"; afterCharge?: boolean; onClose: () => void;
}) {
  const { printing, print } = usePrintRequest();
  const narrow = paperSize === "58";
  const groups = { T: 0, X: 0, Z: 0 };
  for (const item of items) groups[item.tax_type] += Number(item.line_total);
  const subtotal = Number(sale.subtotal);
  const discountFactor = subtotal ? Number(sale.total) / subtotal : 1;
  const vatRate = Number(settings.vat_rate);
  const vatableGross = groups.T * discountFactor;
  const vatableSales = Math.round((vatRate > 0 ? vatableGross / (1 + vatRate / 100) : vatableGross) * 100) / 100;
  const exemptSales = Math.round(groups.X * discountFactor * 100) / 100;
  const zeroRatedSales = Math.round(groups.Z * discountFactor * 100) / 100;
  const totalSales = Math.round((vatableSales + exemptSales + zeroRatedSales) * 100) / 100;
  const customer = sale.customer_snapshot ?? {};
  const customerFields = [
    { label: "Customer", value: customer.full_name },
    { label: "Address", value: customer.address },
    { label: "Contact", value: customer.contact },
    { label: "TIN", value: customer.tin },
    { label: "Business Style", value: customer.business_style },
  ].filter(({ value }) => Boolean(value.trim()));
  const pageSize = narrow ? "58mm" : "80mm";
  const receiptWidth = narrow ? "48mm" : "72mm";
  const pageRules = `@media print { @page { size: ${pageSize} auto; margin: 2mm; } .receipt-paper { width: ${receiptWidth} !important; } .receipt-print.receipt-thermal { width: 100% !important; max-width: 100% !important; padding: 0 !important; } }`;

  return <div className="receipt-backdrop" role="presentation" onClick={event => {
    if (!printing && event.target === event.currentTarget) onClose();
  }}>
    <div className={`receipt-print receipt-thermal ${narrow ? "receipt-thermal-58" : ""}`}
      role="dialog" aria-modal="true" aria-labelledby={afterCharge ? "receipt-prompt-title" : undefined}
      aria-label={afterCharge ? undefined : "Receipt preview"}>
      <style>{pageRules}</style>
      {afterCharge && <h2 id="receipt-prompt-title" className="print-hide mb-3 text-center text-base font-bold">
        Sale recorded. Print this receipt?
      </h2>}
      <div className={`receipt-paper ${narrow ? "receipt-paper-58" : ""}`}>
        {appearance.receiptLogo && <Image src={appearance.receiptLogo} alt="Business logo" width={300}
          height={appearance.receiptLogoHeight} unoptimized className="receipt-paper-logo"
          style={{ height: appearance.receiptLogoHeight, objectFit: appearance.receiptLogoFit }} />}
        <b className="block text-center">{settings.business_name}</b>
        {settings.address && <div className="text-center">{settings.address}</div>}
        {settings.contact && <div className="text-center">{settings.contact}</div>}
        {settings.vat_tin && <div className="text-center">VAT REG TIN: {settings.vat_tin}</div>}
        {settings.min_number && <div className="text-center">MIN: {settings.min_number}</div>}
        {settings.serial_number && <div className="text-center">SN: {settings.serial_number}</div>}
        {settings.show_tin && settings.tin && <div className="text-center">TIN/BIR Reg. No.: {settings.tin}</div>}
        <hr />
        <div>SALES INVOICE No.: {sale.receipt_number}<br />{dateTime(sale.sold_at)}<br />Cashier: {cashierName}</div>
        {customerFields.length > 0 && <><hr />{customerFields.map(({ label, value }) =>
          <div key={label}>{label}: {value}</div>)}</>}
        <hr />
        <div className="receipt-paper-item-heading"><span>ITEM</span><span>PRICE</span></div>
        {items.map((item, index) => <div className="receipt-paper-item" key={`${item.sale_id}-${item.product_id ?? index}`}>
          <div>{item.product_name}</div>
          {item.serial_number && <small>SN: {item.serial_number}</small>}
          <div className="receipt-paper-row">
            <span>{item.quantity} × {money(Number(item.unit_price))}</span>
            <span>{money(Number(item.line_total))} {item.tax_type}</span>
          </div>
        </div>)}
        <hr />
        <div className="receipt-paper-row"><b>Total Qty</b><b>{items.reduce((sum, item) => sum + Number(item.quantity), 0)}</b></div>
        <div className="receipt-paper-row"><span>Subtotal</span><span>{money(subtotal)}</span></div>
        {Number(sale.discount_amount) > 0 && <div className="receipt-paper-row">
          <span>Discount</span><span>-{money(Number(sale.discount_amount))}</span>
        </div>}
        <hr />
        <div className="receipt-paper-row"><span>VATable (T)</span><span>{money(vatableSales)}</span></div>
        <div className="receipt-paper-row"><span>VAT Exempt (X)</span><span>{money(exemptSales)}</span></div>
        <div className="receipt-paper-row"><span>ZERO (Z)</span><span>{money(zeroRatedSales)}</span></div>
        <div className="receipt-paper-row"><b>TOTAL SALES</b><b>{money(totalSales)}</b></div>
        <div className="receipt-paper-row"><b>AMOUNT DUE</b><b>{money(Number(sale.total))}</b></div>
        <hr />
        <div className="receipt-paper-row">
          <span>{sale.payment_method}{sale.payment_reference ? ` (${sale.payment_reference})` : ""}</span>
          <span>{money(Number(sale.amount_paid))}</span>
        </div>
        {sale.payment_method === "Cash" && <div className="receipt-paper-row">
          <span>Change</span><span>{money(Number(sale.change_amount))}</span>
        </div>}
        <hr />
        {["Name", "PWD/Senior ID", "TIN", "Address", "Business Style", "Signature"].map(label =>
          <div className="receipt-paper-signature" key={label}><span>{label}:</span><i /></div>)}
        {settings.receipt_footer && <div className="mt-3 text-center">{settings.receipt_footer}</div>}
        {appearance.receiptFooterText && <div className="text-center">{appearance.receiptFooterText}</div>}
      </div>
      <div className="receipt-actions">
        <Button kind="ghost" onClick={onClose} disabled={printing}>{afterCharge ? "Skip" : "Close"}</Button>
        <Button onClick={print} disabled={printing}>{printing ? "Printing…" : "🖨️ Print receipt"}</Button>
      </div>
    </div>
  </div>;
}

function Sales({ sales, profiles, saleItems, settings, appearance }: {
  sales: Sale[]; profiles: Profile[]; saleItems: SaleItem[]; settings: Settings; appearance: AppearanceSettings;
}) {
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [method, setMethod] = useState("");
  const [printSelection, setPrintSelection] = useState<{ sale: Sale; format: "receipt" | "letter" } | null>(null);
  const { printing, print: printSelectedSale } = usePrintRequest();
  const filtered = sales.filter(sale => `${sale.receipt_number} ${sale.payment_method} ${sale.customer_snapshot?.full_name ?? ""}`
    .toLowerCase().includes(search.toLowerCase()))
    .filter(sale => (!from || sale.sold_at.slice(0, 10) >= from) && (!to || sale.sold_at.slice(0, 10) <= to))
    .filter(sale => !method || sale.payment_method === method);
  const receiptItems = printSelection ? saleItems.filter(item => item.sale_id === printSelection.sale.id) : [];
  return <>
    <Panel><h2 className="mb-2 text-[17px] font-bold">Sales history (latest {sales.length})</h2>
      <div className="mb-2 flex flex-wrap items-end gap-2">
        <Field label="Search" value={search} onChange={setSearch} placeholder="Receipt, client, or payment…" />
        <Field label="From" type="date" value={from} onChange={setFrom} />
        <Field label="To" type="date" value={to} onChange={setTo} />
        <SelectField label="Payment method" value={method} onChange={setMethod} options={[
          { value: "", label: "All methods" }, ...(["Cash", "GCash", "Bank Transfer", "Credit"] as Payment[]).map(value => ({ value, label: value })),
        ]} />
        <Button kind="ghost" onClick={() => { setSearch(""); setFrom(""); setTo(""); setMethod(""); }}>Reset</Button>
      </div>
      <p className="mb-2 text-xs text-[#93a1bd]">Showing {filtered.length} of {sales.length} sales.</p>
      <Table headings={["Receipt", "Date", "Cashier", "Method", "Items", "Total", ""]} empty="No sales found">
        {filtered.map(sale => <tr key={sale.id}><td>{sale.receipt_number}</td><td>{dateTime(sale.sold_at)}</td>
          <td>{profiles.find(item => item.id === sale.cashier_id)?.full_name ?? "Staff"}</td><td>{sale.payment_method}</td>
          <td>{saleItems.filter(item => item.sale_id === sale.id).map(item => `${item.product_name} ×${item.quantity}`).join(", ") || "—"}</td>
          <td>{money(Number(sale.total))}</td><td className="whitespace-nowrap">
            <Button kind="ghost" className="!px-2 !py-1" onClick={() => setPrintSelection({ sale, format: "receipt" })}>Receipt</Button>{" "}
            <Button kind="ghost" className="!px-2 !py-1" onClick={() => setPrintSelection({ sale, format: "letter" })}>Letter</Button>
          </td></tr>)}
      </Table>
    </Panel>
    {printSelection?.format === "receipt" && <ThermalReceiptModal sale={printSelection.sale} items={receiptItems}
      cashierName={profiles.find(item => item.id === printSelection.sale.cashier_id)?.full_name ?? "Staff"}
      settings={settings} appearance={appearance} paperSize={settings.paper_size === "58" ? "58" : "80"}
      onClose={() => setPrintSelection(null)} />}
    {printSelection?.format === "letter" && <div className="receipt-backdrop" role="presentation" onClick={event => {
      if (!printing && event.target === event.currentTarget) setPrintSelection(null);
    }}>
      <div className="receipt-print receipt-letter" role="dialog" aria-modal="true" aria-label="Letter receipt preview">
        <style>{"@media print { @page { size: letter portrait; margin: 12.7mm; } }"}</style>
        {appearance.letterLogo
          ? <div className="relative mx-auto mb-2 overflow-hidden"
            style={{ width: appearance.letterLogoWidth, height: appearance.letterLogoHeight }}>
            <Image src={appearance.letterLogo} alt="Business logo" fill unoptimized style={{
              objectFit: appearance.letterLogoFit,
              objectPosition: `${appearance.letterLogoX}% ${appearance.letterLogoY}%`,
              transform: `scale(${appearance.letterLogoZoom / 100})`,
              transformOrigin: `${appearance.letterLogoX}% ${appearance.letterLogoY}%`,
            }} />
          </div>
          : appearance.receiptLogo && <Image src={appearance.receiptLogo} alt="Business logo" width={300}
            height={appearance.receiptLogoHeight} unoptimized className="mx-auto mb-2 max-w-full object-contain"
            style={{ height: appearance.receiptLogoHeight, objectFit: appearance.receiptLogoFit }} />}
        <h2 className="text-center text-base font-bold">{settings.business_name}</h2>
        {settings.address && <p className="text-center">{settings.address}</p>}
        {settings.contact && <p className="text-center">{settings.contact}</p>}
        <hr className="my-2 border-dashed border-black" />
        <p>Receipt: {printSelection.sale.receipt_number}<br />{dateTime(printSelection.sale.sold_at)}
          <br />Cashier: {profiles.find(item => item.id === printSelection.sale.cashier_id)?.full_name ?? "Staff"}</p>
        <table className="w-full border-collapse text-left text-xs">
          <thead><tr><th className="border-b border-black py-1">Item</th><th className="border-b border-black py-1 text-right">Qty</th>
            <th className="border-b border-black py-1 text-right">Price</th><th className="border-b border-black py-1 text-right">Amount</th></tr></thead>
          <tbody>{receiptItems.map((item, index) => <tr key={`${item.sale_id}-${index}`}>
            <td className="border-b border-black py-1">{item.product_name}{item.serial_number && <><br />SN: {item.serial_number}</>}</td>
            <td className="border-b border-black py-1 text-right">{item.quantity}</td>
            <td className="border-b border-black py-1 text-right">{money(Number(item.unit_price))}</td>
            <td className="border-b border-black py-1 text-right">{money(Number(item.line_total))}</td>
          </tr>)}</tbody>
        </table>
        <div className="receipt-totals">
          <p>Subtotal <b>{money(Number(printSelection.sale.subtotal))}</b></p>
          <p>Discount <b>-{money(Number(printSelection.sale.discount_amount))}</b></p>
          <p className="text-base">AMOUNT DUE <b>{money(Number(printSelection.sale.total))}</b></p>
          <p>{printSelection.sale.payment_method}{printSelection.sale.payment_reference ? ` (${printSelection.sale.payment_reference})` : ""}
            <b>{money(Number(printSelection.sale.amount_paid))}</b></p>
          {printSelection.sale.payment_method === "Cash" && <p>Change <b>{money(Number(printSelection.sale.change_amount))}</b></p>}
        </div>
        {settings.receipt_footer && <p className="mt-4 whitespace-pre-line text-center">{settings.receipt_footer}</p>}
        {appearance.receiptFooterText && <p className="whitespace-pre-line text-center">{appearance.receiptFooterText}</p>}
        {settings.letter_footer && <p className="mt-2 whitespace-pre-line text-center">{settings.letter_footer}</p>}
        <div className="receipt-actions">
          <Button kind="ghost" onClick={() => setPrintSelection(null)} disabled={printing}>Close</Button>
          <Button onClick={printSelectedSale} disabled={printing}>
            {printing ? "Printing…" : "🖨️ Print letter"}
          </Button>
        </div>
      </div>
    </div>}
  </>;
}

function Clients({ sales, customers, saleItems }: { sales: Sale[]; customers: Customer[]; saleItems: SaleItem[] }) {
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<"all" | "week" | "month" | "year">("all");
  const [namedOnly, setNamedOnly] = useState(false);
  const now = new Date();
  const periodStart = period === "week" ? localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)))
    : period === "month" ? localDateKey(new Date(now.getFullYear(), now.getMonth(), 1))
      : period === "year" ? localDateKey(new Date(now.getFullYear(), 0, 1)) : "";
  const periodEnd = period === "week" ? localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + (6 - ((now.getDay() + 6) % 7))))
    : period === "month" ? localDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 0))
      : period === "year" ? localDateKey(new Date(now.getFullYear(), 11, 31)) : "";
  const clients = sales.map(sale => {
    const customer = customers.find(item => item.id === sale.customer_id);
    const snapshot = sale.customer_snapshot ?? {};
    return { sale, name: customer?.full_name ?? snapshot.full_name ?? "", address: customer?.address ?? snapshot.address ?? "",
      contact: customer?.contact ?? snapshot.contact ?? "", items: saleItems.filter(item => item.sale_id === sale.id).map(item => item.product_name).join(", ") };
  }).filter(item => (!periodStart || item.sale.sold_at.slice(0, 10) >= periodStart)
    && (!periodEnd || item.sale.sold_at.slice(0, 10) <= periodEnd))
    .filter(item => !namedOnly || Boolean(item.name.trim()))
    .filter(item => `${item.name} ${item.address} ${item.contact} ${item.sale.receipt_number} ${item.items}`.toLowerCase().includes(search.toLowerCase()));
  function exportCsv() {
    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = [
      ["Date", "Receipt", "Client", "Address", "Contact", "Items", "Payment", "Total"],
      ...clients.map(({ sale, name, address, contact, items }) => [
        dateTime(sale.sold_at), sale.receipt_number, name || "Walk-in", address, contact, items,
        sale.payment_method, String(Number(sale.total)),
      ]),
    ];
    const blob = new Blob(["\uFEFF", rows.map(row => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `client-information-${localDateKey(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return <Panel className="report-print"><h2 className="mb-2 text-[17px] font-bold">👤 Client Information</h2>
    <p className="mt-0">Client details are saved with each sale as a receipt snapshot.</p>
    <div className="print-hide mb-2 flex flex-wrap items-center gap-2">
      {(["all", "week", "month", "year"] as const).map(option => <Button key={option} kind={period === option ? "primary" : "ghost"}
        onClick={() => setPeriod(option)} className="!px-3 !py-1.5">{option === "all" ? "All" : option[0].toUpperCase() + option.slice(1)}</Button>)}
      <label className="flex items-center gap-2 text-xs text-[#93a1bd]"><input type="checkbox" checked={namedOnly} onChange={event => setNamedOnly(event.target.checked)} /> Named clients only</label>
      <span className="flex-1" />
      <Button kind="ghost" onClick={exportCsv}>⬇ Export CSV</Button>
      <Button kind="ghost" onClick={() => window.print()}>🖨️ Print</Button>
    </div>
    <input className={`print-hide ${inputClass} mb-2 w-full`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, invoice, address, contact, or item…" />
    <div className="mb-2">Records: <b>{clients.length}</b> · Sales total: <b>{money(clients.reduce((sum, item) => sum + Number(item.sale.total), 0))}</b></div>
    <Table headings={["Date", "Invoice", "Client", "Address", "Contact", "Items", "Payment", "Total"]} empty="No client sales found">
      {clients.map(({ sale, name, address, contact, items }) => <tr key={sale.id}><td>{dateTime(sale.sold_at)}</td><td>{sale.receipt_number}</td>
        <td>{name || "Walk-in"}</td><td>{address}</td><td>{contact}</td><td>{items || "—"}</td><td>{sale.payment_method}</td><td>{money(Number(sale.total))}</td></tr>)}
    </Table>
  </Panel>;
}

function isValidEan13(value: string) {
  if (!/^\d{13}$/.test(value)) return false;
  const checksum = [...value.slice(0, 12)].reduce((sum, digit, index) =>
    sum + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return (10 - checksum % 10) % 10 === Number(value[12]);
}

function BarcodeSymbol({ value, height = 40 }: { value: string; height?: number }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const supported = isValidEan13(value) || /^[\x20-\x7E]+$/.test(value);
  useEffect(() => {
    if (!svgRef.current || !supported) return;
    JsBarcode(svgRef.current, value, {
      format: isValidEan13(value) ? "EAN13" : "CODE128",
      height, fontSize: 12, margin: 4, displayValue: true,
    });
  }, [height, supported, value]);
  return supported ? <svg ref={svgRef} aria-label={`Barcode ${value}`} />
    : <small role="alert" className="block text-[#b42318]">Barcode must use standard printable characters.</small>;
}

function BarcodeLabelDialog({ item, onClose }: {
  item: { name: string; price: number; barcode: string }; onClose: () => void;
}) {
  const [count, setCount] = useState(12);
  return <div className="barcode-modal-backdrop" role="presentation" onMouseDown={event => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <div className="barcode-print" role="dialog" aria-modal="true" aria-labelledby="barcode-dialog-title">
      <style>{`@media print { @page { size: letter portrait; margin: 12.7mm; } }`}</style>
      <div className="barcode-label-controls print-hide">
        <div><h2 id="barcode-dialog-title" className="mb-1 text-[17px] font-bold">Print barcode labels</h2>
          <label className="text-xs text-[#93a1bd]">Labels (max 24 per Letter page)
            <input className={`${inputClass} ml-2 w-24`} type="number" min={1} max={24} value={count}
              onChange={event => setCount(Math.min(24, Math.max(1, Number(event.target.value) || 1)))} />
          </label>
        </div>
        <div className="flex gap-2"><Button kind="ghost" onClick={onClose}>Close</Button>
          <Button onClick={() => window.print()}>🖨️ Print labels</Button></div>
      </div>
      <div className="barcode-label-grid">
        {Array.from({ length: count }, (_, index) => <div className="barcode-label" key={index}>
          <b>{item.name}</b><br />{money(item.price)}<BarcodeSymbol value={item.barcode} />
        </div>)}
      </div>
    </div>
  </div>;
}

function Inventory({ products, lowStockThreshold, canManage, busy, onAdd, onUpdate, onDelete }: {
  products: Product[]; lowStockThreshold: number; canManage: boolean; busy: boolean;
  onAdd: (product: Omit<Product, "id" | "is_active">) => Promise<boolean>;
  onUpdate: (id: string, product: Omit<Product, "id" | "is_active">) => Promise<boolean>;
  onDelete: (id: string | string[]) => Promise<boolean>;
}) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [taxType, setTaxType] = useState<Product["tax_type"]>("T");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [barcodeLabels, setBarcodeLabels] = useState<{ name: string; price: number; barcode: string } | null>(null);
  const [formError, setFormError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const existingCategories = products.map(product => product.category?.trim()).filter((category): category is string =>
    category !== undefined && category !== "" && !inventoryCategories.includes(category));
  const categories = [...new Set([...existingCategories, ...inventoryCategories])];
  const filtered = products.filter(product => (!selectedCategory || product.category === selectedCategory)
    && `${product.name} ${product.barcode} ${product.category ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const category = String(data.get("category") ?? "").trim() || null;
    const stock = Number(data.get("stock"));
    if (!Number.isInteger(stock) || stock < 0) {
      setFormError("Stock must be a non-negative whole number.");
      return;
    }
    const values = {
      name: String(data.get("name")).trim(), barcode: String(data.get("barcode")).trim(),
      category, serial_number: String(data.get("serial_number") ?? "").trim() || null,
      item_type: editingProduct && category === editingProduct.category
        ? editingProduct.item_type
        : category && /^services?$/i.test(category) ? "service" as const : "product" as const,
      price: Number(data.get("price")), cost: Number(data.get("cost")), stock,
      tax_type: taxType, image_path: imagePath?.trim() || null,
    };
    const saved = editingProduct
      ? await onUpdate(editingProduct.id, values)
      : await onAdd(values);
    if (saved) {
      form.reset();
      setEditingProduct(null);
      setTaxType("T");
      setImagePath(null);
      setFormError("");
    }
  }
  function generateBarcode() {
    let barcode = "";
    do {
      const body = `20${String(Date.now()).slice(-6)}${String(Math.floor(Math.random() * 9000) + 1000)}`;
      const checksum = [...body].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
      barcode = `${body}${(10 - checksum % 10) % 10}`;
    } while (products.some(product => product.barcode === barcode && product.id !== editingProduct?.id));
    const barcodeInput = document.querySelector<HTMLInputElement>("[name='barcode']");
    if (barcodeInput) {
      barcodeInput.value = barcode;
      barcodeInput.focus();
    }
  }
  function toggleSelected(productId: string) {
    setSelectedIds(current => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }
  function removeSelected(productId: string) {
    setSelectedIds(current => {
      const next = new Set(current);
      next.delete(productId);
      return next;
    });
  }
  function selectVisible(checked: boolean) {
    setSelectedIds(current => {
      const next = new Set(current);
      filtered.forEach(product => checked ? next.add(product.id) : next.delete(product.id));
      return next;
    });
  }
  async function deleteSelected() {
    if (!selectedIds.size) return;
    const ids = [...selectedIds];
    if (!window.confirm(`Delete ${ids.length} selected item(s)? This cannot be undone.`)) return;
    if (await onDelete(ids)) setSelectedIds(new Set());
  }
  function showBarcodeLabels(item: { name: string; price: number; barcode: string }) {
    if (!item.barcode.trim()) {
      setFormError("Generate or enter a barcode first.");
      return;
    }
    setFormError("");
    setBarcodeLabels(item);
  }
  function printFormBarcode() {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const barcode = String(data.get("barcode") ?? "").trim();
    if (!barcode) {
      setFormError("Generate or scan a barcode before printing labels.");
      return;
    }
    showBarcodeLabels({
      name: String(data.get("name") ?? "").trim() || "Item",
      price: Number(data.get("price")) || 0,
      barcode,
    });
  }
  function prepareImage(file: File | undefined) {
    if (!file) return;
    setFormError("");
    const reader = new FileReader();
    reader.onerror = () => setFormError("Unable to read the selected image.");
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setFormError("Unable to read the selected image.");
        return;
      }
      const preview = new window.Image();
      preview.onerror = () => setFormError("The selected file is not a valid image.");
      preview.onload = () => {
        const scale = Math.min(1, 240 / Math.max(preview.width, preview.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(preview.width * scale));
        canvas.height = Math.max(1, Math.round(preview.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          setFormError("Unable to prepare the selected image.");
          return;
        }
        context.drawImage(preview, 0, 0, canvas.width, canvas.height);
        setImagePath(canvas.toDataURL("image/jpeg", 0.8));
      };
      preview.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
  const allVisibleSelected = filtered.length > 0 && filtered.every(product => selectedIds.has(product.id));
  return <>
    {canManage && <Panel><h2 className="mb-2 text-[17px] font-bold">{editingProduct ? "Edit item" : "Add item"}</h2>
      <form key={editingProduct?.id ?? "new"} ref={formRef} onSubmit={event => void submitProduct(event)}>
        <div className="flex flex-wrap items-end gap-2">
          <Field name="name" label="Name" value={editingProduct?.name ?? ""} required />
          <Field name="price" label="Price ₱" type="number" min={0} step={0.01} value={editingProduct?.price ?? ""} required />
          <Field name="cost" label="Cost ₱" type="number" min={0} step={0.01} value={editingProduct?.cost ?? "0"} />
          <Field name="stock" label="Stock" type="number" min={0} step={1} value={editingProduct?.stock ?? 0} />
          <label className="block min-w-[120px] flex-1"><span className={labelClass}>Category</span>
            <select className={`${inputClass} w-full`} name="category" defaultValue={editingProduct?.category ?? ""}>
              <option value="">— Select category —</option>
              {categories.map(category => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <Field name="serial_number" label="Serial No. (optional)" value={editingProduct?.serial_number ?? ""} />
          <SelectField label="Tax type" value={taxType} onChange={value => setTaxType(value as Product["tax_type"])} options={[{ value: "T", label: "VATable (T)" }, { value: "X", label: "VAT Exempt (X)" }, { value: "Z", label: "Zero-rated (Z)" }]} />
          <Field name="barcode" label="Barcode (scan, type, or generate)" value={editingProduct?.barcode ?? ""} required placeholder="Scan or type barcode" />
          <label className="block min-w-[180px] flex-1"><span className={labelClass}>Photo (optional)</span>
            <input type="file" accept="image/*" className={`${inputClass} w-full`} onChange={event => prepareImage(event.target.files?.[0])} />
          </label>
        </div>
        {imagePath && <div className="mt-2 flex items-center gap-2"><Image src={imagePath} alt="Product preview" width={72} height={72}
          unoptimized className="h-[72px] w-[72px] rounded-lg border border-[#23304d] object-cover" />
          <Button kind="ghost" onClick={() => setImagePath(null)}>Remove photo</Button>
        </div>}
        {formError && <p role="alert" className="text-[#f87171]">{formError}</p>}
        <p className="my-3 flex flex-wrap gap-2"><Button kind="ghost" onClick={generateBarcode}>Generate barcode</Button>
          <Button kind="ghost" onClick={printFormBarcode}>🖨️ Print barcode</Button>
          <Button type="submit" disabled={busy}>{editingProduct ? "Save changes" : "Save item"}</Button>
          {editingProduct && <Button kind="ghost" onClick={() => {
            setEditingProduct(null);
            setTaxType("T");
            setImagePath(null);
            setFormError("");
          }}>Cancel edit</Button>}
        </p>
      </form>
    </Panel>}
    <Panel><h2 className="mb-2 text-[17px] font-bold">Inventory ({products.length})</h2>
      {products.some(product => !isServiceProduct(product) && product.stock <= lowStockThreshold) &&
        <p className="mb-2 rounded-lg border border-[#f87171]/40 bg-[#f87171]/10 p-2 font-bold text-[#f87171]">
          ⚠️ Stock alert ({lowStockThreshold} or below): {products.filter(product =>
            !isServiceProduct(product) && product.stock <= lowStockThreshold).map(product =>
              `${product.name} (${product.stock})`).join(", ")}
        </p>}
      <div className="mb-2 flex flex-wrap gap-2"><input className={`${inputClass} min-w-[180px] flex-1`} value={search}
        onChange={event => setSearch(event.target.value)} placeholder="Search inventory…" />
        <SelectField label="Category" value={selectedCategory} onChange={setSelectedCategory}
          options={[{ value: "", label: "All categories" }, ...categories.map(category => ({ value: category, label: category }))]} />
      </div>
      {canManage && <div className="inventory-selection-bar">
        <b>{selectedIds.size} selected</b>
        <Button kind="ghost" className="!px-2 !py-1" onClick={() => selectVisible(true)}>Select all{search || selectedCategory ? " (shown)" : ""}</Button>
        <Button kind="ghost" className="!px-2 !py-1" onClick={() => setSelectedIds(new Set())}>Clear selection</Button>
        <Button kind="danger" className="!px-2 !py-1" disabled={busy || selectedIds.size === 0} onClick={() => void deleteSelected()}>
          🗑 Delete selected ({selectedIds.size})
        </Button>
        <small>Tip: click a row to select it.</small>
      </div>}
      <Table headings={[
        ...(canManage ? [<input key="select-visible" type="checkbox" className="inventory-checkbox" checked={allVisibleSelected}
          aria-label="Select all shown inventory items" onChange={event => selectVisible(event.target.checked)} />] : []),
        "Item", "Barcode", "Cost", "Price", "Stock", ...(canManage ? ["Actions"] : []),
      ]} empty="No inventory items">
        {filtered.map(product => <tr key={product.id} className={canManage ? `inventory-row ${selectedIds.has(product.id) ? "inventory-row-selected" : ""}` : ""}
          aria-selected={canManage ? selectedIds.has(product.id) : undefined}
          tabIndex={canManage ? 0 : undefined}
          onClick={canManage ? () => toggleSelected(product.id) : undefined}
          onKeyDown={canManage ? event => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              toggleSelected(product.id);
            }
          } : undefined}>
          {canManage && <td onClick={event => event.stopPropagation()}><input type="checkbox" className="inventory-checkbox"
            checked={selectedIds.has(product.id)} onChange={() => toggleSelected(product.id)}
            aria-label={`Select ${product.name}`} /></td>}
          <td><span className="flex items-center gap-2">
            <span className="inventory-thumb">{product.image_path
              ? <Image src={product.image_path} alt="" width={44} height={44} unoptimized className="h-11 w-11 rounded-md object-cover"
                onError={event => { event.currentTarget.hidden = true; }} />
              : "📦"}</span>
            <span>{product.name}<small className="block text-[#93a1bd]">
              {product.category ?? "Uncategorized"} · {product.tax_type}{product.serial_number ? ` · SN ${product.serial_number}` : ""}
            </small></span></span></td>
          <td>{product.barcode}</td><td>{money(Number(product.cost))}</td><td>{money(Number(product.price))}</td>
          <td className={!isServiceProduct(product) && product.stock <= lowStockThreshold ? "font-bold text-[#f87171]" : ""}>{product.stock}</td>
          {canManage && <>
            <td className="whitespace-nowrap" onClick={event => event.stopPropagation()}>
              <Button kind="ghost" className="!px-2 !py-1" disabled={busy} onClick={() => showBarcodeLabels({
                name: product.name, price: Number(product.price), barcode: product.barcode,
              })}>Barcode</Button>{" "}
              <Button kind="ghost" className="!px-2 !py-1" disabled={busy} onClick={() => {
                setEditingProduct(product);
                setImagePath(product.image_path);
                setTaxType(product.tax_type);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}>Edit</Button>{" "}
              <Button kind="danger" className="!px-2 !py-1" disabled={busy} onClick={() => {
                if (window.confirm(`Delete ${product.name}?`)) void onDelete(product.id).then(deleted => {
                  if (deleted) removeSelected(product.id);
                });
              }}>Delete</Button>
            </td>
          </>}
        </tr>)}
      </Table>
    </Panel>
    {barcodeLabels && <BarcodeLabelDialog item={barcodeLabels} onClose={() => setBarcodeLabels(null)} />}
  </>;
}

function Reports({ sales, saleItems, expenses, shifts, products, settings, profile }: {
  sales: Sale[]; saleItems: SaleItem[]; expenses: Expense[]; shifts: Shift[]; products: Product[]; settings: Settings; profile: Profile | null;
}) {
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "yearly">("daily");
  const [cashierId, setCashierId] = useState("");
  const [cashierAccounts, setCashierAccounts] = useState<Profile[]>([]);
  const [cashierLoading, setCashierLoading] = useState(true);
  const [cashierLoadError, setCashierLoadError] = useState("");
  const actorId = profile?.id ?? "";

  useEffect(() => {
    let active = true;
    const loadCashiers = async () => {
      try {
        if (!actorId) throw new Error("Sign in first.");
        const response = await fetch(`/api/users?actor_id=${encodeURIComponent(actorId)}`);
        const result = await response.json() as { users?: Profile[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Unable to load cashier accounts.");
        if (!Array.isArray(result.users)) throw new Error("The cashier account list was not returned.");
        if (active) setCashierAccounts(result.users);
      } catch (error) {
        if (active) setCashierLoadError(errorMessage(error));
      } finally {
        if (active) setCashierLoading(false);
      }
    };
    void loadCashiers();
    return () => { active = false; };
  }, [actorId]);

  function setReportPeriod(next: "daily" | "weekly" | "monthly" | "yearly") {
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (next === "weekly") {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
      end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    } else if (next === "monthly") {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    } else if (next === "yearly") {
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear(), 11, 31);
    }
    const formatDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    setPeriod(next);
    setFrom(formatDate(start));
    setTo(formatDate(end));
  }
  const rangeSales = sales.filter(sale => sale.sold_at.slice(0, 10) >= from && sale.sold_at.slice(0, 10) <= to
    && (!cashierId || sale.cashier_id === cashierId));
  const total = rangeSales.reduce((sum, sale) => sum + Number(sale.total), 0);
  const discount = rangeSales.reduce((sum, sale) => sum + Number(sale.discount_amount), 0);
  const cost = rangeSales.reduce((sum, sale) => sum + saleItems.filter(item => item.sale_id === sale.id)
  .reduce((itemSum, item) => itemSum + Number(item.unit_cost) * item.quantity, 0), 0);
  const cash = rangeSales.filter(sale => sale.payment_method === "Cash").reduce((sum, sale) => sum + Number(sale.total), 0);
  const expensesTotal = expenses.filter(expense => expense.incurred_at.slice(0, 10) >= from && expense.incurred_at.slice(0, 10) <= to
    && (!cashierId || expense.created_by === cashierId))
    .reduce((sum, expense) => sum + Number(expense.amount), 0);
  const lowStock = products.filter(product => !isServiceProduct(product) && product.stock <= settings.low_stock_threshold);
  const periodSaleIds = new Set(rangeSales.map(sale => sale.id));
  const byDay = new Map<string, { transactions: number; total: number }>();
  const byHour = new Map<string, { transactions: number; gross: number; discount: number; cost: number }>();
  const byPayment = new Map<Payment, number>();
  const byItem = new Map<string, { quantity: number; amount: number }>();
  rangeSales.forEach(sale => {
    const date = sale.sold_at.slice(0, 10);
    const day = byDay.get(date) ?? { transactions: 0, total: 0 };
    day.transactions += 1;
    day.total += Number(sale.total);
    byDay.set(date, day);
    byPayment.set(sale.payment_method, (byPayment.get(sale.payment_method) ?? 0) + Number(sale.total));
    const hourKey = `${String(new Date(sale.sold_at).getHours()).padStart(2, "0")}:00`;
    const hour = byHour.get(hourKey) ?? { transactions: 0, gross: 0, discount: 0, cost: 0 };
    hour.transactions += 1;
    hour.gross += Number(sale.total) + Number(sale.discount_amount);
    hour.discount += Number(sale.discount_amount);
    hour.cost += saleItems.filter(item => item.sale_id === sale.id)
      .reduce((itemSum, item) => itemSum + Number(item.unit_cost) * item.quantity, 0);
    byHour.set(hourKey, hour);
  });
  saleItems.filter(item => periodSaleIds.has(item.sale_id)).forEach(item => {
    const summary = byItem.get(item.product_name) ?? { quantity: 0, amount: 0 };
    summary.quantity += Number(item.quantity);
    summary.amount += Number(item.line_total);
    byItem.set(item.product_name, summary);
  });
  const periodTitle = `${period[0].toUpperCase()}${period.slice(1)}`;
  const dateLabel = from === to ? from : `${from} to ${to}`;
  const today = localDateKey(new Date());
  const validDailyRange = Boolean(from && to
    && Number.isFinite(new Date(`${from}T00:00:00`).getTime())
    && Number.isFinite(new Date(`${to}T00:00:00`).getTime()));

  function shiftDailyRange(days: -1 | 1) {
    if (!validDailyRange) return;
    const nextFrom = new Date(`${from}T00:00:00`);
    const nextTo = new Date(`${to}T00:00:00`);
    nextFrom.setDate(nextFrom.getDate() + days);
    nextTo.setDate(nextTo.getDate() + days);
    const formattedTo = localDateKey(nextTo);
    if (days > 0 && formattedTo > today) return;
    setFrom(localDateKey(nextFrom));
    setTo(formattedTo);
  }

  return <Panel className="report-print mx-auto !mb-0 w-full max-w-[1104px] !p-3">
    <div className="print-hide mb-3 grid items-end gap-2 md:grid-cols-3">
      <Field label="From" type="date" value={from} onChange={value => { setPeriod("daily"); setFrom(value); }} />
      <Field label="To" type="date" value={to} onChange={value => { setPeriod("daily"); setTo(value); }} />
      <div className="min-w-[120px] flex-1">
        <SelectField label="Cashier" value={cashierId} onChange={setCashierId} options={[
          { value: "", label: "All cashiers" },
          ...cashierAccounts.map(account => ({ value: account.id, label: `${account.full_name} (${account.username})` })),
        ]} />
        {cashierLoading && <p className="mb-0 mt-1 text-xs text-[#93a1bd]">Loading cashier accounts…</p>}
        {cashierLoadError && <p role="alert" className="mb-0 mt-1 text-xs text-[#f87171]">Unable to load cashier accounts: {cashierLoadError}</p>}
      </div>
    </div>
    <div className="print-hide mb-3 flex flex-wrap items-center gap-1">
      {(["daily", "weekly", "monthly", "yearly"] as const).map(option => <Button key={option} kind={period === option ? "primary" : "ghost"}
        onClick={() => setReportPeriod(option)} className="!px-3">{option[0].toUpperCase() + option.slice(1)}</Button>)}
      {period === "daily" && <>
        <Button kind="ghost" onClick={() => shiftDailyRange(-1)} disabled={!validDailyRange} aria-label="Show previous day">
          ← Previous day
        </Button>
        <Button kind="ghost" onClick={() => shiftDailyRange(1)} disabled={!validDailyRange || to >= today} aria-label="Show next day">
          Next day →
        </Button>
      </>}
      <Button kind="ghost" onClick={() => window.print()}>🖨️ Print report</Button>
    </div>
    <div className="mb-3 text-center">
      <h2 className="mb-1 text-[17px] font-bold">{settings.business_name} – {periodTitle} Sales Summary Report</h2>
      <p className="m-0 text-xs text-[#c5d0e7]">{dateLabel}</p>
    </div>
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
      {[
        ["Transactions", String(rangeSales.length)], ["Gross sales", money(total + discount)], ["Discounts", money(discount)],
        ["Net sales", money(total)], ["Cost of goods", money(cost)], ["Gross profit", money(total - cost)],
        ["Cash sales", money(cash)], ["Expenses", money(expensesTotal)],
      ].map(([name, value]) => <div key={name} className="min-w-0 rounded-[10px] bg-[#0a1120] p-2 text-xs">
        {name}<b className="block text-base">{value}</b>
      </div>)}
    </div>
    <h3 className="mb-1 mt-2 font-bold">Summary by hour</h3>
    <Table headings={["Hour", "Trans.", "Gross", "Discounts", "Net sales", "Cost", "Profit"]} empty="No sales in this period">
      {rangeSales.length === 0 && <tr><td colSpan={7}>No sales in this period</td></tr>}
      {[...byHour.entries()].sort(([first], [second]) => first.localeCompare(second)).map(([hour, summary]) =>
        <tr key={hour}><td>{hour}</td><td>{summary.transactions}</td><td>{money(summary.gross)}</td><td>{money(summary.discount)}</td>
          <td>{money(summary.gross - summary.discount)}</td><td>{money(summary.cost)}</td><td>{money(summary.gross - summary.discount - summary.cost)}</td></tr>)}
      <tr className="font-bold"><td>TOTAL</td><td>{rangeSales.length}</td><td>{money(total + discount)}</td><td>{money(discount)}</td>
        <td>{money(total)}</td><td>{money(cost)}</td><td>{money(total - cost)}</td></tr>
    </Table>
    <div className="mt-2 flex flex-col gap-3">
      <section><h3 className="mb-1 font-bold">By payment method</h3>
        <Table headings={["Method", "Amount"]} empty="No sales in this period">
          {[...byPayment.entries()].map(([paymentMethod, amount]) =>
            <tr key={paymentMethod}><td>{paymentMethod}</td><td>{money(amount)}</td></tr>)}
        </Table>
      </section>
      <section className="w-full min-w-0"><h3 className="mb-1 font-bold">Sales by day</h3>
        <Table headings={["Date", "Transactions", "Net sales"]}
          empty={period === "daily"
            ? `No sales recorded on ${from}. Use Previous day to check earlier sales.`
            : `No sales recorded from ${from} to ${to}.`}
          scrollable={false} className="table-fixed">
          {[...byDay.entries()].sort(([first], [second]) => first.localeCompare(second)).map(([date, summary]) =>
            <tr key={date}><td>{date}</td><td>{summary.transactions}</td><td>{money(summary.total)}</td></tr>)}
        </Table>
      </section>
    </div>
    <h3 className="mb-1 mt-3 font-bold">Items sold</h3>
    <Table headings={["Item", "Qty", "Amount"]} empty="No items sold">
      {[...byItem.entries()].sort(([, first], [, second]) => second.amount - first.amount).map(([name, summary]) =>
        <tr key={name}><td>{name}</td><td>{summary.quantity}</td><td>{money(summary.amount)}</td></tr>)}
    </Table>
    <h3 className="mb-1 mt-3 font-bold">Sales</h3><Table headings={["Date", "Receipt", "Method", "Total"]} empty="No sales in this period">
      {rangeSales.map(sale => <tr key={sale.id}><td>{dateTime(sale.sold_at)}</td><td>{sale.receipt_number}</td><td>{sale.payment_method}</td><td>{money(Number(sale.total))}</td></tr>)}
    </Table>
    <h3 className="mb-1 mt-3 font-bold">Low stock ({settings.low_stock_threshold} or less)</h3>
    <Table headings={["Item", "Barcode", "Stock"]} empty="No low-stock items">{lowStock.map(product =>
      <tr key={product.id}><td>{product.name}</td><td>{product.barcode}</td><td>{product.stock}</td></tr>)}</Table>
    <div className="mt-8 grid grid-cols-2 gap-5">
      <div className="border-t border-[#23304d] pt-1.5">Prepared by<br /><span className="text-xs text-[#93a1bd]">{profile?.full_name ?? ""}</span></div>
      <div className="border-t border-[#23304d] pt-1.5">Checked / Approved by</div>
    </div>
    <p className="mb-0 mt-3 text-xs text-[#93a1bd]">Report period: {dateLabel}</p>
    <p className="mb-0 mt-1 text-xs text-[#93a1bd]">Report totals use the latest 1,000 sales loaded from Supabase.</p>
    <span className="sr-only">{shifts.length} shifts loaded</span>
  </Panel>;
}

function Users({ currentUser, busy }: { currentUser: Profile | null; busy: boolean }) {
  const [users, setUsers] = useState<Profile[]>([]);
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState("");
  const actorId = currentUser?.id ?? "";

  const loadUsers = useCallback(async () => {
    if (!actorId) throw new Error("Sign in first.");
    const response = await fetch(`/api/users?actor_id=${encodeURIComponent(actorId)}`);
    const result = await response.json() as { users?: Profile[]; error?: string };
    if (!response.ok) throw new Error(result.error ?? "Unable to load users.");
    setUsers(result.users ?? []);
  }, [actorId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void loadUsers().catch(error => setLoadError(errorMessage(error))); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actorId) throw new Error("Sign in first.");
    const form = event.currentTarget;
    const data = new FormData(form);
    const response = await fetch("/api/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      actor_id: actorId, username: data.get("username"), full_name: data.get("full_name"),
      role: data.get("role"), password: data.get("password"),
    }) });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Unable to create user.");
    form.reset();
    await loadUsers();
    setFeedback("User created.");
  }
  async function saveUser(user: Profile) {
    if (!actorId) throw new Error("Sign in first.");
    const password = passwords[user.id];
    const response = await fetch("/api/users", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actor_id: actorId, id: user.id, full_name: user.full_name, role: user.role, password: password || undefined,
      }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Unable to update user.");
    setPasswords(current => ({ ...current, [user.id]: "" }));
    await loadUsers();
    setFeedback("User updated.");
  }
  return <><Panel><h2 className="mb-2 text-[17px] font-bold">Add cashier / user</h2>
    <p className="text-xs text-[#93a1bd]">This sample project stores account passwords in the profiles table.</p>
    <form onSubmit={event => { void submit(event).catch(error => setLoadError(errorMessage(error))); }} className="flex flex-wrap items-end gap-2">
      <input name="full_name" aria-label="Full name" placeholder="Full name" className={inputClass} required />
      <input name="username" aria-label="Username" placeholder="Username" className={inputClass} autoComplete="off" required />
      <label className="flex min-w-[220px] flex-1 items-end gap-1"><span className="sr-only">Password</span>
        <input name="password" aria-label="Password" placeholder="Password (8+ characters)" type={showNewPassword ? "text" : "password"} className={`${inputClass} min-w-0 flex-1`} minLength={8} autoComplete="new-password" required />
        <Button kind="ghost" className="!px-2" onClick={() => setShowNewPassword(value => !value)}
          aria-label={showNewPassword ? "Hide password" : "Show password"}>👁</Button>
      </label>
      <select name="role" className={inputClass} defaultValue="cashier"><option value="cashier">cashier</option><option value="admin">admin</option></select>
      <Button type="submit" disabled={busy}>Add user</Button>
    </form>
    {loadError && <p role="alert" className="text-[#f87171]">{loadError}</p>}
    {feedback && <p className="text-[#22c55e]">{feedback}</p>}
  </Panel><Panel><h2 className="mb-2 text-[17px] font-bold">Users</h2>
    <Table headings={["Full name", "Username", "Role", "New password", ""]} empty="No profiles found">
      {users.map(user => <tr key={user.id}><td><input className={inputClass} aria-label={`Full name for ${user.username}`} value={user.full_name}
        onChange={event => setUsers(current => current.map(item => item.id === user.id ? { ...item, full_name: event.target.value } : item))} /></td><td>{user.username}</td><td>
        <select className={inputClass} value={user.role} disabled={busy || user.id === currentUser?.id} onChange={event => {
          setUsers(current => current.map(item => item.id === user.id ? { ...item, role: event.target.value as Role } : item));
        }}><option value="cashier">cashier</option><option value="admin">admin</option></select>
      </td><td><div className="flex gap-1"><input className={`${inputClass} min-w-0`} type={visiblePasswords[user.id] ? "text" : "password"} autoComplete="new-password" minLength={8}
        aria-label={`New password for ${user.username}`} placeholder="Leave blank to keep current"
        value={passwords[user.id] ?? ""} onChange={event => setPasswords(current => ({ ...current, [user.id]: event.target.value }))} />
        <Button kind="ghost" className="!px-2" onClick={() => setVisiblePasswords(current => ({ ...current, [user.id]: !current[user.id] }))}
          aria-label={visiblePasswords[user.id] ? "Hide new password" : "Show new password"}>👁</Button></div></td>
        <td><Button disabled={busy || (passwords[user.id] !== undefined && passwords[user.id] !== "" && passwords[user.id].length < 8)}
          onClick={() => void saveUser(user).catch(error => setLoadError(errorMessage(error)))}>Save changes</Button></td></tr>)}
    </Table>
  </Panel></>;
}

function RangeSetting({ label, value, min, max, suffix = "", onChange }: {
  label: string; value: number; min: number; max: number; suffix?: string; onChange: (value: number) => void;
}) {
  return <label className="block min-w-[180px] flex-1">
    <span className={labelClass}>{label}: {value}{suffix}</span>
    <input className="w-full accent-[#2dd4bf]" type="range" min={min} max={max} value={value}
      onChange={event => onChange(Number(event.target.value))} />
  </label>;
}

function SettingsPanel({ settings, appearance, appearanceError, canManage, busy, drawerConnected, onSave, onConnectDrawer, onTestDrawer }: {
  settings: Settings; appearance: AppearanceSettings; appearanceError: string; canManage: boolean; busy: boolean; drawerConnected: boolean;
  onSave: (settings: Settings) => Promise<boolean>; onConnectDrawer: () => Promise<boolean>; onTestDrawer: () => Promise<boolean>;
}) {
  const [values, setValues] = useState(settings);
  const [appearanceValues, setAppearanceValues] = useState(appearance);
  const [formError, setFormError] = useState("");
  const [imageError, setImageError] = useState("");
  const [previewLetter, setPreviewLetter] = useState(false);

  function update(key: keyof Settings, value: string | number | boolean) {
    setValues(current => ({ ...current, [key]: value }));
  }
  function updateAppearance(key: keyof AppearanceSettings, value: string | number | boolean) {
    setAppearanceValues(current => ({ ...current, [key]: value }));
  }
  async function uploadImage(file: File | undefined, key: "receiptLogo" | "letterLogo" | "loginCover") {
    if (!file) return;
    try {
      const cover = key === "loginCover";
      const data = await resizeSettingImage(file, cover ? 1920 : key === "letterLogo" ? 600 : 400,
        cover ? 1_500_000 : key === "letterLogo" ? 1_000_000 : 700_000, cover ? "image/jpeg" : "image/png");
      setAppearanceValues(current => ({ ...current, [key]: data }));
      setImageError("");
    } catch (error) {
      setImageError(errorMessage(error));
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    let previous: string | null;
    try {
      previous = window.localStorage.getItem(appearanceStorageKey);
      saveAppearanceSnapshot(appearanceValues);
    } catch (error) {
      setFormError(`Appearance settings could not be saved: ${errorMessage(error)}`);
      return;
    }

    const saved = await onSave(values);
    if (!saved) {
      try {
        if (previous === null) window.localStorage.removeItem(appearanceStorageKey);
        else window.localStorage.setItem(appearanceStorageKey, previous);
        window.dispatchEvent(new Event(appearanceChangeEvent));
      } catch (error) {
        setFormError(`Settings were not saved, and local appearance settings could not be restored: ${errorMessage(error)}`);
      }
    }
  }

  const fitOptions = [
    { value: "contain", label: "Show whole image" },
    { value: "cover", label: "Fill area and crop edges" },
    { value: "fill", label: "Stretch to fill" },
  ];
  const letterLogoStyle = {
    objectFit: appearanceValues.letterLogoFit,
    objectPosition: `${appearanceValues.letterLogoX}% ${appearanceValues.letterLogoY}%`,
    transform: `scale(${appearanceValues.letterLogoZoom / 100})`,
    transformOrigin: `${appearanceValues.letterLogoX}% ${appearanceValues.letterLogoY}%`,
  } as const;
  const coverStyle = {
    objectFit: appearanceValues.loginCoverFit,
    objectPosition: `${appearanceValues.loginCoverX}% ${appearanceValues.loginCoverY}%`,
    transform: `scale(${appearanceValues.loginCoverZoom / 100})`,
    transformOrigin: `${appearanceValues.loginCoverX}% ${appearanceValues.loginCoverY}%`,
  } as const;

  return <>
    <Panel className="mx-auto w-full max-w-[1104px]">
      <h2 className="mb-1 text-[17px] font-bold">Company &amp; receipt settings</h2>
      <p className="mb-3 text-xs text-[#93a1bd]">Update your business details, receipts, print layout, and connected cash drawer.</p>
      {!canManage && <p role="alert" className="mb-3 text-[#f87171]">Only administrators can change these settings.</p>}
      {appearanceError && <p role="alert" className="mb-3 rounded-lg border border-[#f87171]/40 bg-[#f87171]/10 p-2 text-[#f87171]">{appearanceError}</p>}
      {formError && <p role="alert" className="mb-3 rounded-lg border border-[#f87171]/40 bg-[#f87171]/10 p-2 text-[#f87171]">{formError}</p>}
      {imageError && <p role="alert" className="mb-3 rounded-lg border border-[#f87171]/40 bg-[#f87171]/10 p-2 text-[#f87171]">{imageError}</p>}
      <form onSubmit={event => void submit(event)} className="space-y-3">
        <fieldset disabled={!canManage || busy} className="space-y-3 border-0 p-0 disabled:opacity-70">
          <section className="rounded-lg border border-[#23304d] bg-[#0a1120]/50 p-3">
            <h3 className="mb-1 mt-0 font-bold">Business information</h3>
            <p className="mb-2 text-xs text-[#93a1bd]">These details appear on receipts and printed reports.</p>
            <div className="flex flex-wrap gap-2">
              <Field label="Business name" value={values.business_name} onChange={value => update("business_name", value)} required />
              <Field label="Business address" value={values.address ?? ""} onChange={value => update("address", value)} />
              <Field label="Contact number" value={values.contact ?? ""} onChange={value => update("contact", value)} />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Field label="VAT registration TIN" value={values.vat_tin ?? ""} onChange={value => update("vat_tin", value)} />
              <Field label="Machine identification number (MIN)" value={values.min_number ?? ""} onChange={value => update("min_number", value)} />
              <Field label="Machine serial number" value={values.serial_number ?? ""} onChange={value => update("serial_number", value)} />
              <Field label="TIN / BIR registration number" value={values.tin ?? ""} onChange={value => update("tin", value)} />
            </div>
          </section>

          <section className="rounded-lg border border-[#23304d] bg-[#0a1120]/50 p-3">
            <h3 className="mb-1 mt-0 font-bold">Tax, stock alerts &amp; receipt paper</h3>
            <p className="mb-2 text-xs text-[#93a1bd]">Tax and stock values are used by the existing checkout and inventory workflows.</p>
            <div className="flex flex-wrap gap-2">
              <Field label="VAT rate (%)" type="number" min={0} max={100} step={0.01} value={values.vat_rate}
                onChange={value => update("vat_rate", Number(value))} />
              <Field label="Low-stock alert at or below" type="number" min={0} value={values.low_stock_threshold}
                onChange={value => update("low_stock_threshold", Number(value))} />
              <SelectField label="Receipt paper size" value={values.paper_size} onChange={value => update("paper_size", value)} options={[
                { value: "80", label: "80 mm thermal (72 mm print width)" }, { value: "58", label: "58 mm thermal" }, { value: "L", label: "Letter (8.5 × 11 in)" },
              ]} />
            </div>
            <label className="mt-3 flex items-start gap-2 text-sm text-[#e8edf8]">
              <input type="checkbox" className="mt-0.5 accent-[#2dd4bf]" checked={values.show_tin}
                onChange={event => update("show_tin", event.target.checked)} />
              <span><b>Print TIN on receipts</b><small className="mt-0.5 block text-xs text-[#93a1bd]">Include the TIN / BIR registration number when one is entered above.</small></span>
            </label>
            <label className="mt-2 block"><span className={labelClass}>Receipt footer</span>
              <textarea className={`${inputClass} w-full`} rows={2} value={values.receipt_footer ?? ""}
                onChange={event => update("receipt_footer", event.target.value)} placeholder="Thank you for shopping with us!" />
            </label>
            <label className="mt-2 block"><span className={labelClass}>Additional receipt text</span>
              <textarea className={`${inputClass} w-full`} rows={3} value={appearanceValues.receiptFooterText}
                onChange={event => updateAppearance("receiptFooterText", event.target.value)}
                placeholder="One line per row, printed below the receipt footer" />
            </label>
          </section>

          <section className="rounded-lg border border-[#23304d] bg-[#0a1120]/50 p-3">
            <h3 className="mb-1 mt-0 font-bold">Receipt logo</h3>
            <p className="mb-2 text-xs text-[#93a1bd]">Upload a small image to identify the business on login and printed receipts.</p>
            <label className="block max-w-[420px]"><span className={labelClass}>Choose logo image</span>
              <input className={`${inputClass} w-full`} type="file" accept="image/*" aria-label="Upload receipt logo"
                onChange={event => { void uploadImage(event.target.files?.[0], "receiptLogo"); event.target.value = ""; }} />
            </label>
            {appearanceValues.receiptLogo && <div className="mt-2 flex flex-wrap items-center gap-3">
              <div className="flex h-[100px] w-[300px] items-center justify-center overflow-hidden rounded-lg border border-[#23304d] bg-white p-2">
                <Image src={appearanceValues.receiptLogo} alt="Receipt logo preview" width={300} height={100} unoptimized
                  className="max-h-full max-w-full" style={{ height: appearanceValues.receiptLogoHeight, width: "100%", objectFit: appearanceValues.receiptLogoFit }} />
              </div>
              <Button kind="ghost" onClick={() => updateAppearance("receiptLogo", "")}>Remove logo</Button>
            </div>}
            <div className="mt-2 flex flex-wrap gap-2">
              <SelectField label="Logo fit" value={appearanceValues.receiptLogoFit} onChange={value => updateAppearance("receiptLogoFit", value)} options={fitOptions} />
              <RangeSetting label="Logo height on receipt" value={appearanceValues.receiptLogoHeight} min={30} max={140} suffix=" px"
                onChange={value => updateAppearance("receiptLogoHeight", value)} />
            </div>
          </section>

          <section className="rounded-lg border border-[#23304d] bg-[#0a1120]/50 p-3">
            <h3 className="mb-1 mt-0 font-bold">Letter-size printing</h3>
            <p className="mb-2 text-xs text-[#93a1bd]">Customize the logo and footer used when printing a sale as an 8.5 × 11 inch letter.</p>
            <label className="block max-w-[420px]"><span className={labelClass}>Choose letter-print logo</span>
              <input className={`${inputClass} w-full`} type="file" accept="image/*" aria-label="Upload letter print logo"
                onChange={event => { void uploadImage(event.target.files?.[0], "letterLogo"); event.target.value = ""; }} />
            </label>
            {appearanceValues.letterLogo && <div className="mt-2 flex flex-wrap items-center gap-3">
              <div className="relative overflow-hidden rounded-lg border border-[#23304d] bg-white"
                style={{ width: appearanceValues.letterLogoWidth, height: appearanceValues.letterLogoHeight }}>
                <Image src={appearanceValues.letterLogo} alt="Letter logo preview" fill unoptimized style={letterLogoStyle} />
              </div>
              <Button kind="ghost" onClick={() => updateAppearance("letterLogo", "")}>Remove letter logo</Button>
            </div>}
            <div className="mt-2 flex flex-wrap gap-2">
              <RangeSetting label="Logo width" value={appearanceValues.letterLogoWidth} min={40} max={500} suffix=" px"
                onChange={value => updateAppearance("letterLogoWidth", value)} />
              <RangeSetting label="Logo height" value={appearanceValues.letterLogoHeight} min={20} max={250} suffix=" px"
                onChange={value => updateAppearance("letterLogoHeight", value)} />
              <SelectField label="Logo fit" value={appearanceValues.letterLogoFit} onChange={value => updateAppearance("letterLogoFit", value)} options={fitOptions} />
              <RangeSetting label="Zoom" value={appearanceValues.letterLogoZoom} min={100} max={400} suffix="%"
                onChange={value => updateAppearance("letterLogoZoom", value)} />
              <RangeSetting label="Crop left / right" value={appearanceValues.letterLogoX} min={0} max={100} suffix="%"
                onChange={value => updateAppearance("letterLogoX", value)} />
              <RangeSetting label="Crop up / down" value={appearanceValues.letterLogoY} min={0} max={100} suffix="%"
                onChange={value => updateAppearance("letterLogoY", value)} />
            </div>
            <label className="mt-2 block"><span className={labelClass}>Letter-print footer</span>
              <textarea className={`${inputClass} w-full`} rows={3} value={values.letter_footer ?? ""}
                onChange={event => update("letter_footer", event.target.value)}
                placeholder={"Thank you for your purchase!\\nThis serves as your official receipt."} />
            </label>
            <Button kind="ghost" className="mt-2" onClick={() => setPreviewLetter(true)}>Preview sample letter print</Button>
          </section>

          <section className="rounded-lg border border-[#23304d] bg-[#0a1120]/50 p-3">
            <h3 className="mb-1 mt-0 font-bold">Cash drawer &amp; printer</h3>
            <p className="mb-2 text-xs text-[#93a1bd]">Barcode scanners type directly into the POS. A serial cash drawer requires Chrome or Edge and a connected compatible printer/drawer.</p>
            <label className="flex items-start gap-2 text-sm text-[#e8edf8]">
              <input type="checkbox" className="mt-0.5 accent-[#2dd4bf]" checked={appearanceValues.openDrawerOnCash}
                onChange={event => updateAppearance("openDrawerOnCash", event.target.checked)} />
              <span><b>Open cash drawer after cash sales</b><small className="mt-0.5 block text-xs text-[#93a1bd]">Requires a connected serial drawer, or enable “open drawer on print” in the printer driver.</small></span>
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button kind="ghost" disabled={busy} onClick={() => void onConnectDrawer()}>
                {drawerConnected ? "Reconnect drawer / printer" : "Connect drawer / printer"}
              </Button>
              <Button kind="ghost" disabled={busy || !drawerConnected} onClick={() => void onTestDrawer()}>Test open drawer</Button>
              <span role="status" className="text-xs text-[#93a1bd]">{drawerConnected ? "Device connected for this session." : "No serial device connected."}</span>
            </div>
          </section>

          <section className="rounded-lg border border-[#23304d] bg-[#0a1120]/50 p-3">
            <h3 className="mb-1 mt-0 font-bold">Login cover image</h3>
            <p className="mb-2 text-xs text-[#93a1bd]">Add a cover image to the welcome screen. Use the controls to size and position it.</p>
            <label className="block max-w-[420px]"><span className={labelClass}>Choose login cover image</span>
              <input className={`${inputClass} w-full`} type="file" accept="image/*" aria-label="Upload login cover image"
                onChange={event => { void uploadImage(event.target.files?.[0], "loginCover"); event.target.value = ""; }} />
            </label>
            {appearanceValues.loginCover && <div className="mt-2 flex flex-wrap items-center gap-3">
              <div className="relative max-h-[360px] max-w-full overflow-hidden rounded-lg border border-[#23304d] bg-[#111b31]"
                style={{ width: Math.min(appearanceValues.loginCoverWidth, 720), height: Math.min(appearanceValues.loginCoverHeight, 360) }}>
                <Image src={appearanceValues.loginCover} alt="Login cover preview" fill unoptimized style={coverStyle} />
              </div>
              <Button kind="ghost" onClick={() => updateAppearance("loginCover", "")}>Remove cover image</Button>
            </div>}
            <div className="mt-2 flex flex-wrap gap-2">
              <RangeSetting label="Cover width" value={appearanceValues.loginCoverWidth} min={100} max={1920} suffix=" px"
                onChange={value => updateAppearance("loginCoverWidth", value)} />
              <RangeSetting label="Cover height" value={appearanceValues.loginCoverHeight} min={100} max={1080} suffix=" px"
                onChange={value => updateAppearance("loginCoverHeight", value)} />
              <SelectField label="Cover fit" value={appearanceValues.loginCoverFit} onChange={value => updateAppearance("loginCoverFit", value)} options={fitOptions} />
              <RangeSetting label="Zoom" value={appearanceValues.loginCoverZoom} min={100} max={400} suffix="%"
                onChange={value => updateAppearance("loginCoverZoom", value)} />
              <RangeSetting label="Crop left / right" value={appearanceValues.loginCoverX} min={0} max={100} suffix="%"
                onChange={value => updateAppearance("loginCoverX", value)} />
              <RangeSetting label="Crop up / down" value={appearanceValues.loginCoverY} min={0} max={100} suffix="%"
                onChange={value => updateAppearance("loginCoverY", value)} />
            </div>
            <label className="mt-2 flex items-start gap-2 text-sm text-[#e8edf8]">
              <input type="checkbox" className="mt-0.5 accent-[#2dd4bf]" checked={appearanceValues.showBusinessName}
                onChange={event => updateAppearance("showBusinessName", event.target.checked)} />
              <span><b>Show business name under the cover</b><small className="mt-0.5 block text-xs text-[#93a1bd]">Turn this off when the cover image already includes your business name.</small></span>
            </label>
            <div className="mt-2 flex gap-2">
              <Button kind="ghost" onClick={() => setAppearanceValues(current => ({ ...current, loginCoverWidth: 1920, loginCoverHeight: 1080 }))}>Use Full HD size (1920 × 1080)</Button>
              <Button kind="ghost" onClick={() => setAppearanceValues(current => ({ ...current, loginCoverZoom: 100, loginCoverX: 50, loginCoverY: 50 }))}>Reset crop</Button>
            </div>
          </section>
        </fieldset>
        {canManage && <Button type="submit" disabled={busy}>Save all settings</Button>}
      </form>
    </Panel>
    {previewLetter && <div className="receipt-backdrop" role="presentation" onClick={event => {
      if (event.target === event.currentTarget) setPreviewLetter(false);
    }}>
      <div className="receipt-print receipt-letter">
        <style>{"@media print { @page { size: letter portrait; margin: 12.7mm; } }"}</style>
        {appearanceValues.letterLogo
          ? <div className="relative mx-auto mb-2 overflow-hidden" style={{ width: appearanceValues.letterLogoWidth, height: appearanceValues.letterLogoHeight }}>
            <Image src={appearanceValues.letterLogo} alt="Letter logo" fill unoptimized style={letterLogoStyle} />
          </div>
          : appearanceValues.receiptLogo && <Image src={appearanceValues.receiptLogo} alt="Business logo" width={300}
            height={appearanceValues.receiptLogoHeight} unoptimized className="mx-auto mb-2 object-contain"
            style={{ height: appearanceValues.receiptLogoHeight, objectFit: appearanceValues.receiptLogoFit }} />}
        <h2 className="text-center text-base font-bold">{values.business_name}</h2>
        {values.address && <p className="text-center">{values.address}</p>}
        {values.contact && <p className="text-center">{values.contact}</p>}
        <hr className="my-2 border-dashed border-black" />
        <p>Receipt: SAMPLE-0001<br />{new Date().toLocaleString()}<br />Cashier: Sample cashier</p>
        <table className="w-full border-collapse text-left text-xs">
          <thead><tr><th className="border-b border-black py-1">Item</th><th className="border-b border-black py-1 text-right">Qty</th>
            <th className="border-b border-black py-1 text-right">Price</th><th className="border-b border-black py-1 text-right">Amount</th></tr></thead>
          <tbody><tr><td className="border-b border-black py-1">Sample item</td><td className="border-b border-black py-1 text-right">2</td>
            <td className="border-b border-black py-1 text-right">{money(150)}</td><td className="border-b border-black py-1 text-right">{money(300)}</td></tr></tbody>
        </table>
        <div className="receipt-totals"><p>Subtotal <b>{money(300)}</b></p><p className="text-base">AMOUNT DUE <b>{money(300)}</b></p><p>Cash <b>{money(300)}</b></p></div>
        {values.letter_footer && <p className="mt-4 whitespace-pre-line text-center">{values.letter_footer}</p>}
        <div className="receipt-actions">
          <Button kind="ghost" onClick={() => setPreviewLetter(false)}>Close preview</Button>
          <Button onClick={() => window.print()}>🖨️ Print sample letter</Button>
        </div>
      </div>
    </div>}
  </>;
}

function Backup({ supabase, role }: { supabase: ReturnType<typeof getSupabaseBrowserClient> | null; role: Role }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function downloadBackup() {
    if (!supabase) return;
    setBusy(true);
    setError("");
    try {
      const tables = ["profiles", "products", "customers", "shifts", "sales", "sale_items", "expenses", "inventory_movements", "company_settings"] as const;
      const entries = await Promise.all(tables.map(async table => {
        const rows: unknown[] = [];
        for (let offset = 0; offset < 5000; offset += 1000) {
          const query = table === "profiles"
            ? supabase.from(table).select("id, username, full_name, role, created_at")
            : supabase.from(table).select("*");
          const { data, error: queryError } = await query.range(offset, offset + 999);
          if (queryError) throw queryError;
          rows.push(...(data ?? []));
          if (!data || data.length < 1000) break;
        }
        return [table, rows] as const;
      }));
      const blob = new Blob([JSON.stringify({ version: 1, exported_at: new Date().toISOString(), data: Object.fromEntries(entries) }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `pos-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (exception) {
      setError(errorMessage(exception));
    } finally {
      setBusy(false);
    }
  }
  return <Panel><h2 className="mb-2 text-[17px] font-bold">Backup &amp; export</h2>
    <p>Download up to 5,000 rows per table that your current account is permitted to read.</p>
    <p className="text-xs text-[#93a1bd]">Passwords and Supabase Auth credentials are never included. This export cannot be restored as a full authentication backup.</p>
    {error && <p role="alert" className="text-[#f87171]">{error}</p>}
    <Button onClick={() => void downloadBackup()} disabled={busy}>{busy ? "Preparing…" : "⬇ Download data backup"}</Button>
    <p className="mt-3 text-xs text-[#93a1bd]">{role === "admin" ? "Administrator export includes all rows allowed by the security policies." : "Cashier exports contain only rows allowed for your account."}</p>
  </Panel>;
}
