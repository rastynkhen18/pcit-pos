"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { normalizeUsername } from "@/lib/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type View = "dash" | "pos" | "shift" | "sales" | "cli" | "inv" | "rep" | "usr" | "set" | "bak";
type Payment = "Cash" | "GCash" | "Bank Transfer" | "Credit";
type Role = "admin" | "cashier";
type Profile = { id: string; username: string; full_name: string; role: Role };
type Product = {
  id: string; name: string; barcode: string; category: string | null; serial_number: string | null;
  item_type: "product" | "service"; price: number; cost: number; stock: number; tax_type: "T" | "X" | "Z";
  is_active: boolean;
};
type Shift = { id: string; cashier_id: string; opened_at: string; opening_cash: number; closed_at: string | null; counted_cash: number | null };
type Sale = {
  id: string; receipt_number: string; cashier_id: string; shift_id: string | null; customer_id: string | null; customer_snapshot: Record<string, string>;
  sold_at: string; subtotal: number; discount_amount: number; total: number; payment_method: Payment;
  payment_reference: string | null; amount_paid: number; change_amount: number;
};
type Customer = { id: string; full_name: string | null; address: string | null; contact: string | null; tin: string | null; business_style: string | null };
type SaleItem = { sale_id: string; product_name: string; quantity: number; unit_cost: number };
type Expense = { id: string; category: string; description: string; amount: number; incurred_at: string; created_by: string | null };
type Settings = {
  id: number; business_name: string; address: string | null; contact: string | null; tin: string | null; vat_tin: string | null;
  min_number: string | null; serial_number: string | null; show_tin: boolean; vat_rate: number; low_stock_threshold: number;
  receipt_footer: string | null; letter_footer: string | null; paper_size: "58" | "80" | "L";
};
type CartLine = { product: Product; quantity: number };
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
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Something went wrong.";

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

function Button({ children, onClick, kind = "primary", disabled = false, type = "button", className = "" }: {
  children: ReactNode; onClick?: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; type?: "button" | "submit";
  className?: string;
}) {
  return <button type={type} onClick={onClick} disabled={disabled}
    className={`${kind === "ghost" ? ghostClass : buttonClass} ${kind === "danger" ? "!bg-[#b42318]" : ""} ${className}`}>{children}</button>;
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`${panelClass} ${className}`}>{children}</section>;
}

function Table({ headings, children, empty }: { headings: string[]; children?: ReactNode; empty?: string }) {
  const hasRows = children != null && (!Array.isArray(children) || children.length > 0);
  return <div className="overflow-x-auto"><table className={tableClass}><thead><tr>{headings.map((heading, index) =>
    <th key={`${heading}-${index}`}>{heading}</th>)}</tr></thead>
    <tbody>{hasRows ? children : <tr><td colSpan={headings.length}>{empty ?? "No records found."}</td></tr>}</tbody>
  </table></div>;
}

function FullScreen() {
  return <Button kind="ghost" onClick={() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  }}>⛶ Full screen</Button>;
}

const defaultSettings = (businessName: string): Settings => ({
  id: 1, business_name: businessName, address: null, contact: null, tin: null, vat_tin: null, min_number: null,
  serial_number: null, show_tin: false, vat_rate: 12, low_stock_threshold: 3, receipt_footer: "Thank you for shopping with us!",
  letter_footer: null, paper_size: "80",
});

export default function POSApp() {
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
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (client: NonNullable<typeof supabase>, profileId: string) => {
    const [profileResult, productsResult, shiftsResult, salesResult, customersResult, itemsResult, expensesResult, settingsResult] = await Promise.all([
      client.from("profiles").select("id, username, full_name, role").eq("id", profileId).single(),
      client.from("products").select("*").order("name"),
      client.from("shifts").select("*").order("opened_at", { ascending: false }).limit(500),
      client.from("sales").select("*").order("sold_at", { ascending: false }).limit(1000),
      client.from("customers").select("*").order("created_at", { ascending: false }).limit(1000),
      client.from("sale_items").select("sale_id, product_name, quantity, unit_cost").limit(5000),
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
        setLoading(false);
        return;
      }

      void refresh(supabase, profileId).catch(error => {
        if (active) {
          window.sessionStorage.removeItem("pos_profile_id");
          setNotice({ kind: "error", text: errorMessage(error) });
        }
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [refresh, supabase]);

  const currentShift = shifts.find(shift => shift.cashier_id === profile?.id && !shift.closed_at) ?? null;
  const businessName = settings.business_name || "PROACTIVE COMPUTER TRADING";

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget);
    try {
      setBusy(true);
      setLoading(true);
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
      setLoading(false);
      setBusy(false);
    }
  }

  async function signOut() {
    window.sessionStorage.removeItem("pos_profile_id");
    setProfile(null);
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

  const views: Record<View, ReactNode> = {
    dash: <Dashboard profile={profile} products={products} sales={sales} expenses={expenses} settings={settings} onAddExpense={data =>
      runAction(async () => {
        if (!supabase || !profile) throw new Error("Sign in first.");
        const { error } = await supabase.from("expenses").insert({ ...data, created_by: profile.id });
        if (error) throw error;
        await reload();
      }, "Expense recorded.")} />,
    pos: <POS products={products} shift={currentShift} settings={settings} busy={busy} onCharge={sale =>
      runAction(async () => {
        if (!supabase || !profile || !currentShift) throw new Error("Open a shift before charging a sale.");
        const { error } = await supabase.rpc("process_pos_sale", {
          p_cashier_id: profile.id,
          p_receipt_number: `PCT-${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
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
        await reload();
      }, "Sale recorded.")} />,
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
    sales: <Sales sales={sales} profiles={profile ? [profile] : []} saleItems={saleItems} />,
    cli: <Clients sales={sales} customers={customers} saleItems={saleItems} />,
    inv: <Inventory products={products} lowStockThreshold={settings.low_stock_threshold} canManage={profile?.role === "admin"} busy={busy}
      onAdd={product => runAction(async () => {
        if (!supabase) throw new Error("Sign in first.");
        const { error } = await supabase.from("products").insert(product);
        if (error) throw error;
        await reload();
      }, "Product saved.")}
      onAdjust={(productId, delta, note) => runAction(async () => {
        if (!supabase || !profile) throw new Error("Sign in first.");
        const { error } = await supabase.rpc("adjust_product_stock", {
          p_product_id: productId, p_quantity_delta: delta, p_note: note, p_changed_by: profile.id,
        });
        if (error) throw error;
        await reload();
      }, "Stock updated.")}
      onDelete={productId => runAction(async () => {
        if (!supabase) throw new Error("Sign in first.");
        const { error } = await supabase.from("products").delete().eq("id", productId);
        if (error) throw error;
        await reload();
      }, "Product deleted.")} />,
    rep: <Reports sales={sales} saleItems={saleItems} expenses={expenses} shifts={shifts} products={products} settings={settings} />,
    usr: <Users currentUser={profile} busy={busy} />,
    set: <SettingsPanel settings={settings} canManage={profile?.role === "admin"} busy={busy} onSave={next =>
      runAction(async () => {
        if (!supabase) throw new Error("Sign in first.");
        const { error } = await supabase.from("company_settings").upsert(next, { onConflict: "id" });
        if (error) throw error;
        await reload();
      }, "Settings saved.").then(() => undefined)} />,
    bak: <Backup supabase={supabase} role={profile?.role ?? "cashier"} />,
  };

  if (configurationError) return <div className="flex min-h-screen items-center justify-center bg-[#0a1120] p-4 text-[#f87171]">{configurationError}</div>;
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-[#0a1120] text-[#e8edf8]">Connecting to Supabase…</div>;
  if (!profile) return <Login businessName={businessName} busy={busy} notice={notice} onSubmit={signIn} />;

  const activeView: View = profile.role === "cashier"
    ? (cashierViews.includes(view) ? view : "pos")
    : view;

  return <div className="min-h-screen bg-[#0a1120] font-[system-ui,Segoe_UI,Arial,sans-serif] text-sm leading-[1.4] text-[#e8edf8] [overscroll-behavior-y:contain]">
    <div className="flex min-h-screen max-[800px]:flex-col">
      <aside className="flex w-[196px] shrink-0 flex-col gap-1 bg-[linear-gradient(180deg,#0c2b2e,#07171a)] px-2 py-3 text-white max-[800px]:sticky max-[800px]:top-0 max-[800px]:z-[4] max-[800px]:w-auto max-[800px]:flex-row max-[800px]:gap-1.5 max-[800px]:overflow-x-auto max-[800px]:p-1.5">
        <div className="mb-2 border-b border-white/20 px-1 pb-[14px] pt-1.5 text-center text-xs font-bold max-[800px]:hidden">{businessName}</div>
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
  </div>;
}

function Login({ businessName, busy, notice, onSubmit }: {
  businessName: string; busy: boolean; notice: Notice | null; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  return <div className="login-layout min-h-screen min-h-[100dvh] bg-[#0a1120] font-[system-ui,Segoe_UI,Arial,sans-serif] text-[#e8edf8]">
    <div className="flex flex-col items-center justify-center bg-[linear-gradient(160deg,#0c2b2e,#0f766e)] p-6 text-center text-white max-[800px]:hidden">
      <svg viewBox="0 0 240 180" className="mb-2 w-[180px] max-w-full" role="img" aria-label="Point of sale terminal">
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
      </svg>
      <h1 className="mb-1 mt-2 text-[22px] font-bold">{businessName}</h1><div className="text-sm">Retail Point of Sale</div>
    </div>
    <div className="flex min-w-0 items-center justify-center p-4 sm:p-6">
      <form onSubmit={onSubmit} className="w-full max-w-[320px] rounded-xl border border-[#23304d] bg-[#111b31] p-4 shadow-[0_16px_48px_rgba(0,0,0,0.2)]">
        <div className="mb-3 text-center"><h2 className="mb-1 text-[17px] font-bold">{businessName}</h2><small className="text-[#c5cee0]">Point of Sale — please log in</small></div>
        <Field name="username" label="Username" value="" required autoComplete="username" placeholder="Enter your username" />
        <label className="mt-2 block"><span className={labelClass}>Password</span><span className="flex gap-1.5">
          <input name="password" type={showPassword ? "text" : "password"} className={`${inputClass} min-w-0 flex-1`} autoComplete="current-password" required />
          <button type="button" title="Show / hide password" aria-label="Show or hide password" className={ghostClass} onClick={() => setShowPassword(!showPassword)}>👁</button>
        </span></label>
        <p className="mb-3 mt-2"><Button type="submit" disabled={busy} className="w-full">{busy ? "Signing in…" : "Log in"}</Button></p>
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
  const today = new Date().toISOString().slice(0, 10);
  const todaySales = sales.filter(sale => sale.sold_at.slice(0, 10) === today);
  const todayExpenses = expenses.filter(expense => expense.incurred_at.slice(0, 10) === today);
  const gross = todaySales.reduce((sum, sale) => sum + Number(sale.total), 0);
  const expenseTotal = todayExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const lowStock = products.filter(product => product.item_type === "product" && product.stock <= settings.low_stock_threshold).length;
  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const total = sales.filter(sale => sale.sold_at.slice(0, 10) === key).reduce((sum, sale) => sum + Number(sale.total), 0);
    return { label: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }), total };
  });
  const chartMax = Math.max(1, ...lastSevenDays.map(day => day.total));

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
    <span className="sr-only">Signed in as {profile?.full_name}</span>
  </>;
}

function Stats({ items }: { items: [string, string][] }) {
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">{items.map(([name, value]) =>
    <div key={name} className="rounded-[10px] bg-[#111b31] p-[10px]">{name}<b className="block text-xl">{value}</b></div>)}</div>;
}

function POS({ products, shift, settings, busy, onCharge }: {
  products: Product[]; shift: Shift | null; settings: Settings; busy: boolean;
  onCharge: (sale: { customer: Record<string, string>; items: { product_id: string; quantity: number }[]; discountType: string | null;
    discountInput: number; payment: Payment; reference: string; amountPaid: number }) => Promise<boolean>;
}) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [payment, setPayment] = useState<Payment>("Cash");
  const [cash, setCash] = useState("");
  const [reference, setReference] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountInput, setDiscountInput] = useState("0");
  const [customer, setCustomer] = useState({ full_name: "", address: "", contact: "", tin: "", business_style: "" });
  const activeProducts = products.filter(product => product.is_active);
  const categories = [...new Set(activeProducts.map(product => product.category?.trim()).filter((category): category is string => Boolean(category)))];
  const items = activeProducts.filter(product =>
    (!selectedCategory || product.category?.trim() === selectedCategory)
    && `${product.name} ${product.barcode} ${product.category ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const subtotal = cart.reduce((sum, line) => sum + Number(line.product.price) * line.quantity, 0);
  const discount = discountType === "percent" ? Math.min(subtotal, subtotal * Math.max(0, Number(discountInput) || 0) / 100) : Math.min(subtotal, Math.max(0, Number(discountInput) || 0));
  const total = Math.max(0, subtotal - discount);
  const taxableTotal = subtotal ? cart.filter(line => line.product.tax_type === "T")
    .reduce((sum, line) => sum + Number(line.product.price) * line.quantity, 0) * (total / subtotal) : 0;
  const vatIncluded = settings.vat_rate > 0 ? taxableTotal - taxableTotal / (1 + Number(settings.vat_rate) / 100) : 0;
  const change = Math.max(0, (Number(cash) || 0) - total);

  function addToCart(product: Product) {
    setCart(current => {
      const existing = current.find(line => line.product.id === product.id);
      if (existing) return current.map(line => line.product.id === product.id
        ? { ...line, quantity: Math.min(product.item_type === "product" ? product.stock : Number.MAX_SAFE_INTEGER, line.quantity + 1) } : line);
      return [...current, { product, quantity: 1 }];
    });
  }

  async function charge() {
    if (!shift) throw new Error("Open your shift before charging a sale.");
    if (!cart.length) throw new Error("Add at least one product to the sale.");
    if (payment === "Cash" && Number(cash) < total) throw new Error("Cash received is less than the sale total.");
    const amountPaid = payment === "Cash" || payment === "Credit" ? Number(cash) || 0 : total;
    const saved = await onCharge({
      customer,
      items: cart.map(line => ({ product_id: line.product.id, quantity: line.quantity })),
      discountType, discountInput: Number(discountInput) || 0, payment,
      reference: reference.trim(), amountPaid,
    });
    if (!saved) return;
    setCart([]);
    setCash("");
    setReference("");
    setCustomer({ full_name: "", address: "", contact: "", tin: "", business_style: "" });
    setDiscountInput("0");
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
        return <button key={product.id} type="button" onClick={() => addToCart(product)} disabled={product.item_type === "product" && product.stock < 1}
          className="pos-product-card disabled:opacity-50">
          <span aria-hidden="true" className="pos-product-image" style={{
            background: `linear-gradient(135deg, hsl(${hue} 70% 92%), hsl(${hue} 60% 78%))`,
          }}>📦</span>
          <b>{product.name}</b><strong>{money(Number(product.price))}</strong><small>Stock: {product.stock}</small>
        </button>;
      })}</div> : <p>No active products found.</p>}
    </div>
    <Panel className="sticky top-2 self-start"><h2 className="mb-2 text-[17px] font-bold">Current sale</h2>
      {!shift && <p className="text-[#f87171]">Open your shift in the Shift tab first.</p>}
      {cart.length ? <div className="mb-3 space-y-2">{cart.map(line => <div key={line.product.id} className="flex items-center gap-2 border-b border-[#23304d] pb-2">
        <div className="min-w-0 flex-1"><b className="block truncate">{line.product.name}</b><small>{money(Number(line.product.price))} each</small></div>
        <input type="number" min="1" max={line.product.item_type === "product" ? line.product.stock : undefined} value={line.quantity} aria-label={`Quantity for ${line.product.name}`}
          className={`${inputClass} w-[70px]`} onChange={event => {
            const quantity = Math.max(1, Number(event.target.value) || 1);
            setCart(current => current.map(item => item.product.id === line.product.id
              ? { ...item, quantity: line.product.item_type === "product" ? Math.min(quantity, line.product.stock) : quantity } : item));
          }} />
        <Button kind="ghost" onClick={() => setCart(current => current.filter(item => item.product.id !== line.product.id))}>×</Button>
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

function Sales({ sales, profiles, saleItems }: { sales: Sale[]; profiles: Profile[]; saleItems: SaleItem[] }) {
  const [search, setSearch] = useState("");
  const filtered = sales.filter(sale => `${sale.receipt_number} ${sale.payment_method} ${sale.customer_snapshot?.full_name ?? ""}`
    .toLowerCase().includes(search.toLowerCase()));
  return <Panel><h2 className="mb-2 text-[17px] font-bold">Sales history (latest {sales.length})</h2>
    <input className={`${inputClass} mb-2 w-full`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search receipt, client, or payment…" />
    <Table headings={["Receipt", "Date", "Cashier", "Method", "Items", "Total"]} empty="No sales yet">
      {filtered.map(sale => <tr key={sale.id}><td>{sale.receipt_number}</td><td>{dateTime(sale.sold_at)}</td>
        <td>{profiles.find(item => item.id === sale.cashier_id)?.full_name ?? "Staff"}</td><td>{sale.payment_method}</td>
        <td>{saleItems.filter(item => item.sale_id === sale.id).map(item => `${item.product_name} ×${item.quantity}`).join(", ") || "—"}</td>
        <td>{money(Number(sale.total))}</td></tr>)}
    </Table>
  </Panel>;
}

function Clients({ sales, customers, saleItems }: { sales: Sale[]; customers: Customer[]; saleItems: SaleItem[] }) {
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<"all" | "week" | "month" | "year">("all");
  const [namedOnly, setNamedOnly] = useState(false);
  const now = new Date();
  const periodStart = period === "week"
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).toISOString().slice(0, 10)
    : period === "month"
      ? new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
      : period === "year"
        ? new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10)
        : "";
  const clients = sales.map(sale => {
    const customer = customers.find(item => item.id === sale.customer_id);
    const snapshot = sale.customer_snapshot ?? {};
    return { sale, name: customer?.full_name ?? snapshot.full_name ?? "", address: customer?.address ?? snapshot.address ?? "",
      contact: customer?.contact ?? snapshot.contact ?? "", items: saleItems.filter(item => item.sale_id === sale.id).map(item => item.product_name).join(", ") };
  }).filter(item => (!periodStart || item.sale.sold_at.slice(0, 10) >= periodStart))
    .filter(item => !namedOnly || Boolean(item.name.trim()))
    .filter(item => `${item.name} ${item.address} ${item.contact} ${item.sale.receipt_number} ${item.items}`.toLowerCase().includes(search.toLowerCase()));
  return <Panel><h2 className="mb-2 text-[17px] font-bold">👤 Client Information</h2>
    <p className="mt-0">Client details are saved with each sale as a receipt snapshot.</p>
    <div className="mb-2 flex flex-wrap items-center gap-2">
      {(["all", "week", "month", "year"] as const).map(option => <Button key={option} kind={period === option ? "primary" : "ghost"}
        onClick={() => setPeriod(option)} className="!px-3 !py-1.5">{option === "all" ? "All" : option[0].toUpperCase() + option.slice(1)}</Button>)}
      <label className="flex items-center gap-2 text-xs text-[#93a1bd]"><input type="checkbox" checked={namedOnly} onChange={event => setNamedOnly(event.target.checked)} /> Named clients only</label>
      <span className="flex-1" />
      <Button kind="ghost" onClick={() => window.print()}>🖨️ Print</Button>
    </div>
    <input className={`${inputClass} mb-2 w-full`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, invoice, address, contact, or item…" />
    <div className="mb-2">Records: <b>{clients.length}</b> · Sales total: <b>{money(clients.reduce((sum, item) => sum + Number(item.sale.total), 0))}</b></div>
    <Table headings={["Date", "Invoice", "Client", "Address", "Contact", "Items", "Payment", "Total"]} empty="No client sales found">
      {clients.map(({ sale, name, address, contact, items }) => <tr key={sale.id}><td>{dateTime(sale.sold_at)}</td><td>{sale.receipt_number}</td>
        <td>{name || "Walk-in"}</td><td>{address}</td><td>{contact}</td><td>{items || "—"}</td><td>{sale.payment_method}</td><td>{money(Number(sale.total))}</td></tr>)}
    </Table>
  </Panel>;
}

function Inventory({ products, lowStockThreshold, canManage, busy, onAdd, onAdjust, onDelete }: {
  products: Product[]; lowStockThreshold: number; canManage: boolean; busy: boolean;
  onAdd: (product: Omit<Product, "id" | "is_active">) => Promise<boolean>;
  onAdjust: (id: string, delta: number, note: string) => Promise<boolean>; onDelete: (id: string) => Promise<boolean>;
}) {
  const [search, setSearch] = useState("");
  const [itemType, setItemType] = useState<"product" | "service">("product");
  const [taxType, setTaxType] = useState("T");
  const existingCategories = products.map(product => product.category?.trim()).filter((category): category is string =>
    category !== undefined && category !== "" && !inventoryCategories.includes(category));
  const categories = [...new Set([...existingCategories, ...inventoryCategories])];
  const filtered = products.filter(product => `${product.name} ${product.barcode} ${product.category ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const saved = await onAdd({
      name: String(data.get("name")).trim(), barcode: String(data.get("barcode")).trim(),
      category: String(data.get("category") ?? "").trim() || null, serial_number: String(data.get("serial_number") ?? "").trim() || null,
      item_type: itemType, price: Number(data.get("price")), cost: Number(data.get("cost")), stock: Number(data.get("stock")),
      tax_type: taxType as Product["tax_type"],
    });
    if (saved) form.reset();
  }
  return <>
    {canManage && <Panel><h2 className="mb-2 text-[17px] font-bold">Add item</h2>
      <form onSubmit={event => void submitProduct(event)}>
        <div className="flex flex-wrap items-end gap-2">
          <Field name="name" label="Name" value="" required />
          <Field name="price" label="Price ₱" type="number" min={0} step={0.01} value="" required />
          <Field name="cost" label="Cost ₱" type="number" min={0} step={0.01} value="0" />
          <Field name="stock" label="Stock" type="number" min={0} value="0" />
          <label className="block min-w-[120px] flex-1"><span className={labelClass}>Category</span>
            <select className={`${inputClass} w-full`} name="category" defaultValue="">
              <option value="">— Select category —</option>
              {categories.map(category => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <Field name="serial_number" label="Serial No. (optional)" value="" />
          <SelectField label="Tax type" value={taxType} onChange={setTaxType} options={[{ value: "T", label: "VATable (T)" }, { value: "X", label: "VAT Exempt (X)" }, { value: "Z", label: "Zero-rated (Z)" }]} />
          <Field name="barcode" label="Barcode" value="" required placeholder="Scan or type barcode" />
          <SelectField label="Item type" value={itemType} onChange={value => setItemType(value as "product" | "service")} options={[{ value: "product", label: "Product" }, { value: "service", label: "Service" }]} />
        </div>
        <p className="my-3"><Button type="submit" disabled={busy}>Save item</Button></p>
      </form>
    </Panel>}
    <Panel><h2 className="mb-2 text-[17px] font-bold">Inventory ({products.length})</h2>
      {products.some(product => product.item_type === "product" && product.stock <= lowStockThreshold) &&
        <p className="mb-2 rounded-lg border border-[#f87171]/40 bg-[#f87171]/10 p-2 font-bold text-[#f87171]">
          ⚠️ Stock alert ({lowStockThreshold} or below): {products.filter(product =>
            product.item_type === "product" && product.stock <= lowStockThreshold).map(product =>
              `${product.name} (${product.stock})`).join(", ")}
        </p>}
      <input className={`${inputClass} mb-2 w-full`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search inventory…" />
      <Table headings={["Item", "Barcode", "Type", "Cost", "Price", "Stock", "Tax", ...(canManage ? ["Adjust", ""] : [])]} empty="No inventory items">
        {filtered.map(product => <tr key={product.id}><td>{product.name}</td><td>{product.barcode}</td><td>{product.item_type}</td>
          <td>{money(Number(product.cost))}</td><td>{money(Number(product.price))}</td><td>{product.stock}</td><td>{product.tax_type}</td>
          {canManage && <><td><form className="flex gap-1" onSubmit={event => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            void onAdjust(product.id, Number(data.get("delta")), String(data.get("note") ?? "")).then(saved => {
              if (saved) form.reset();
            });
          }}><input name="delta" type="number" required className={`${inputClass} w-[70px]`} aria-label={`Stock change for ${product.name}`} placeholder="+/-" />
            <input name="note" className={`${inputClass} w-[100px]`} aria-label={`Stock note for ${product.name}`} placeholder="Note" /><Button type="submit" disabled={busy}>Apply</Button></form></td>
            <td><Button kind="danger" disabled={busy} onClick={() => {
              if (window.confirm(`Delete ${product.name}?`)) void onDelete(product.id);
            }}>Delete</Button></td></>}
        </tr>)}
      </Table>
    </Panel>
  </>;
}

function Reports({ sales, saleItems, expenses, shifts, products, settings }: {
  sales: Sale[]; saleItems: SaleItem[]; expenses: Expense[]; shifts: Shift[]; products: Product[]; settings: Settings;
}) {
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "yearly">("daily");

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
  const rangeSales = sales.filter(sale => sale.sold_at.slice(0, 10) >= from && sale.sold_at.slice(0, 10) <= to);
  const total = rangeSales.reduce((sum, sale) => sum + Number(sale.total), 0);
  const discount = rangeSales.reduce((sum, sale) => sum + Number(sale.discount_amount), 0);
  const cost = rangeSales.reduce((sum, sale) => sum + saleItems.filter(item => item.sale_id === sale.id)
  .reduce((itemSum, item) => itemSum + Number(item.unit_cost) * item.quantity, 0), 0);
  const cash = rangeSales.filter(sale => sale.payment_method === "Cash").reduce((sum, sale) => sum + Number(sale.total), 0);
  const expensesTotal = expenses.filter(expense => expense.incurred_at.slice(0, 10) >= from && expense.incurred_at.slice(0, 10) <= to)
    .reduce((sum, expense) => sum + Number(expense.amount), 0);
  const lowStock = products.filter(product => product.item_type === "product" && product.stock <= settings.low_stock_threshold);
  return <Panel><h2 className="mb-2 text-[17px] font-bold">{settings.business_name} — Sales Summary</h2>
    <div className="mb-3 flex flex-wrap items-end gap-2"><Field label="From" type="date" value={from} onChange={value => { setPeriod("daily"); setFrom(value); }} />
      <Field label="To" type="date" value={to} onChange={value => { setPeriod("daily"); setTo(value); }} />
      {(["daily", "weekly", "monthly", "yearly"] as const).map(option => <Button key={option} kind={period === option ? "primary" : "ghost"}
        onClick={() => setReportPeriod(option)} className="!px-3">{option[0].toUpperCase() + option.slice(1)}</Button>)}
      <Button kind="ghost" onClick={() => window.print()}>🖨️ Print report</Button></div>
    <Stats items={[["Transactions", String(rangeSales.length)], ["Gross sales", money(total + discount)], ["Discounts", money(discount)],
      ["Net sales", money(total)], ["Cost of goods", money(cost)], ["Gross profit", money(total - cost)], ["Cash sales", money(cash)], ["Expenses", money(expensesTotal)]]} />
    <h3 className="mb-2 mt-4 font-bold">Sales</h3><Table headings={["Date", "Receipt", "Method", "Total"]} empty="No sales in this period">
      {rangeSales.map(sale => <tr key={sale.id}><td>{dateTime(sale.sold_at)}</td><td>{sale.receipt_number}</td><td>{sale.payment_method}</td><td>{money(Number(sale.total))}</td></tr>)}
    </Table>
    <h3 className="mb-2 mt-4 font-bold">Low stock ({settings.low_stock_threshold} or less)</h3>
    <Table headings={["Item", "Barcode", "Stock"]} empty="No low-stock items">{lowStock.map(product =>
      <tr key={product.id}><td>{product.name}</td><td>{product.barcode}</td><td>{product.stock}</td></tr>)}</Table>
    <p className="text-xs text-[#93a1bd]">Report totals use the latest 1,000 sales loaded from Supabase.</p>
    <span className="sr-only">{shifts.length} shifts loaded</span>
  </Panel>;
}

function Users({ currentUser, busy }: { currentUser: Profile | null; busy: boolean }) {
  const [users, setUsers] = useState<Profile[]>([]);
  const [passwords, setPasswords] = useState<Record<string, string>>({});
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
      body: JSON.stringify({ actor_id: actorId, id: user.id, role: user.role, password: password || undefined }),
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
      <input name="password" aria-label="Password" placeholder="Password (8+ characters)" type="password" className={inputClass} minLength={8} autoComplete="new-password" required />
      <select name="role" className={inputClass} defaultValue="cashier"><option value="cashier">cashier</option><option value="admin">admin</option></select>
      <Button type="submit" disabled={busy}>Add user</Button>
    </form>
    {loadError && <p role="alert" className="text-[#f87171]">{loadError}</p>}
    {feedback && <p className="text-[#22c55e]">{feedback}</p>}
  </Panel><Panel><h2 className="mb-2 text-[17px] font-bold">Users</h2>
    <Table headings={["Full name", "Username", "Role", "New password", ""]} empty="No profiles found">
      {users.map(user => <tr key={user.id}><td>{user.full_name}</td><td>{user.username}</td><td>
        <select className={inputClass} value={user.role} disabled={busy || user.id === currentUser?.id} onChange={event => {
          setUsers(current => current.map(item => item.id === user.id ? { ...item, role: event.target.value as Role } : item));
        }}><option value="cashier">cashier</option><option value="admin">admin</option></select>
      </td><td><input className={inputClass} type="password" autoComplete="new-password" minLength={8}
        aria-label={`New password for ${user.username}`} placeholder="Leave blank to keep current"
        value={passwords[user.id] ?? ""} onChange={event => setPasswords(current => ({ ...current, [user.id]: event.target.value }))} /></td>
        <td><Button disabled={busy || (passwords[user.id] !== undefined && passwords[user.id] !== "" && passwords[user.id].length < 8)}
          onClick={() => void saveUser(user).catch(error => setLoadError(errorMessage(error)))}>Save changes</Button></td></tr>)}
    </Table>
  </Panel></>;
}

function SettingsPanel({ settings, canManage, busy, onSave }: {
  settings: Settings; canManage: boolean; busy: boolean; onSave: (settings: Settings) => Promise<void>;
}) {
  const [values, setValues] = useState(settings);
  function update(key: keyof Settings, value: string | number | boolean) {
    setValues(current => ({ ...current, [key]: value }));
  }
  return <Panel><h2 className="mb-2 text-[17px] font-bold">Company &amp; receipt settings</h2>
    {!canManage && <p>Only administrators can change these settings.</p>}
    <form onSubmit={event => { event.preventDefault(); void onSave(values); }} className="space-y-2">
      <div className="flex flex-wrap gap-2"><Field label="Business name" value={values.business_name} onChange={value => update("business_name", value)} required />
        <Field label="Address" value={values.address ?? ""} onChange={value => update("address", value)} />
        <Field label="Contact" value={values.contact ?? ""} onChange={value => update("contact", value)} /></div>
      <div className="flex flex-wrap gap-2"><Field label="VAT REG TIN" value={values.vat_tin ?? ""} onChange={value => update("vat_tin", value)} />
        <Field label="MIN" value={values.min_number ?? ""} onChange={value => update("min_number", value)} />
        <Field label="Serial No." value={values.serial_number ?? ""} onChange={value => update("serial_number", value)} />
        <Field label="TIN / BIR Reg. No." value={values.tin ?? ""} onChange={value => update("tin", value)} /></div>
      <div className="flex flex-wrap gap-2"><Field label="VAT %" type="number" min={0} max={100} step={0.01} value={values.vat_rate} onChange={value => update("vat_rate", Number(value))} />
        <Field label="Low stock threshold" type="number" min={0} value={values.low_stock_threshold} onChange={value => update("low_stock_threshold", Number(value))} />
        <SelectField label="Receipt paper size" value={values.paper_size} onChange={value => update("paper_size", value)} options={[
          { value: "80", label: "80mm" }, { value: "58", label: "58mm" }, { value: "L", label: "Letter" },
        ]} /></div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={values.show_tin} onChange={event => update("show_tin", event.target.checked)} /> Print TIN on receipts</label>
      <label className="block"><span className={labelClass}>Receipt footer</span><textarea className={`${inputClass} w-full`} rows={3} value={values.receipt_footer ?? ""} onChange={event => update("receipt_footer", event.target.value)} /></label>
      <label className="block"><span className={labelClass}>Letter print footer</span><textarea className={`${inputClass} w-full`} rows={3} value={values.letter_footer ?? ""} onChange={event => update("letter_footer", event.target.value)} /></label>
      {canManage && <Button type="submit" disabled={busy}>Save settings</Button>}
    </form>
  </Panel>;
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
