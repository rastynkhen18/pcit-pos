import { defStore } from "@/lib/utils";
import type { Company, Cust, Expense, Gmail, Item, Line, Ret, Role, Sale, Shift, Store, User } from "@/lib/types";
import { getSupabaseBrowserClient } from "./browser";

interface Row {
  id: string;
  sale_id?: string;
  return_id?: string;
  sale_item_id?: string | null;
  product_id?: string | null;
  cashier_id?: string;
  cashier_name?: string;
  shift_id?: string | null;
  customer_id?: string | null;
  username?: string;
  full_name?: string | null;
  password?: string;
  role?: Role;
  badge_code_hash?: string | null;
  name?: string;
  barcode?: string;
  category?: string | null;
  item_type?: string;
  price?: number | string;
  cost?: number | string;
  stock?: number;
  tax_type?: "T" | "X" | "Z";
  warranty?: string | null;
  serial_number?: string | null;
  image_path?: string | null;
  is_active?: boolean;
  opened_at?: string;
  opening_cash?: number | string;
  closed_at?: string | null;
  counted_cash?: number | string | null;
  line_number?: number;
  position?: number;
  product_name?: string;
  unit_price?: number | string;
  unit_cost?: number | string;
  quantity?: number;
  subtotal?: number | string;
  discount_type?: string | null;
  discount_input?: number | string | null;
  discount_amount?: number | string;
  total?: number | string;
  payment_method?: string;
  payment_reference?: string | null;
  amount_paid?: number | string;
  change_amount?: number | string;
  customer_snapshot?: Record<string, string | null>;
  sold_at?: string;
  receipt_number?: string;
  voided_at?: string;
  voided_by?: string;
  approved_by?: string;
  reason?: string;
  returned_by?: string;
  description?: string;
  returned_at?: string;
  return_number?: string;
  restock?: boolean;
  amount?: number | string;
  line_total?: number | string;
  incurred_at?: string;
  reference_number?: string;
  edited_at?: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at?: string;
  full_name_customer?: string;
  address?: string | null;
  contact?: string | null;
  tin?: string | null;
  business_style?: string | null;
  business_name?: string;
  vat_tin?: string | null;
  min_number?: string | null;
  serial_number_company?: string | null;
  show_tin?: boolean;
  vat_rate?: number | string;
  low_stock_threshold?: number;
  receipt_footer?: string | null;
  letter_footer?: string | null;
  paper_size?: string;
  logo_path?: string | null;
  cover_image_path?: string | null;
  settings?: Record<string, unknown>;
}

const check = <T>(result: { data: T | null; error: { message: string } | null }): T => {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error("Supabase returned no data");
  return result.data;
};
async function selectAll(table: string, orderBy: string, tieBreak = "id"): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const result = await getSupabaseBrowserClient().from(table).select("*")
      .order(orderBy).order(tieBreak).range(from, from + 999);
    const page = check(result) as Row[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}
const stamp = (value: number | undefined) => value ? new Date(value).toISOString() : null;
const time = (value: string | null | undefined) => value ? new Date(value).getTime() : undefined;
const amount = (value: unknown) => Number(value || 0);
const copyStore = (store: Store) => JSON.parse(JSON.stringify(store)) as Store;
const changed = (current: unknown, previous: unknown) => JSON.stringify(current) !== JSON.stringify(previous);
let persistedSnapshot: Store | null = null;
function inheritDatabaseIds(current: Store, previous: Store | null) {
  if (!previous) return;
  current.users.forEach((user) => {
    user.dbId ||= previous.users.find((saved) => saved.dbId === user.dbId || saved.u === user.u)?.dbId;
  });
  current.items.forEach((item) => {
    item.dbId ||= previous.items.find((saved) => saved.dbId === item.dbId || saved.code === item.code)?.dbId;
  });
  current.shifts.forEach((shift) => {
    shift.dbId ||= previous.shifts.find((saved) => saved.dbId === shift.dbId
      || (saved.start === shift.start && saved.cashier === shift.cashier))?.dbId;
  });
  current.sales.forEach((sale) => {
    const saved = previous.sales.find((candidate) => candidate.dbId === sale.dbId || candidate.id === sale.id);
    if (!saved) return;
    sale.dbId ||= saved.dbId;
    sale.custDbId ||= saved.custDbId;
    sale.lines.forEach((line, index) => { line.dbId ||= saved.lines[index]?.dbId; });
    sale.rets?.forEach((ret) => {
      ret.dbId ||= saved.rets?.find((savedRet) => savedRet.id === ret.id)?.dbId;
      ret.lines.forEach((line, lineIndex) => {
        line.dbId ||= saved.rets?.find((savedRet) => savedRet.id === ret.id)?.lines[lineIndex]?.dbId;
      });
    });
  });
  current.exp.forEach((expense) => {
    expense.dbId ||= previous.exp.find((saved) => saved.dbId === expense.dbId || saved.id === expense.id)?.dbId;
  });
}
function mergeDatabaseIds(current: Store, saved: Store) {
  current.users.forEach((user) => {
    user.dbId = saved.users.find((candidate) => candidate.u === user.u || candidate.dbId === user.dbId)?.dbId;
  });
  current.items.forEach((item) => {
    item.dbId = saved.items.find((candidate) => candidate.id === item.id)?.dbId;
  });
  current.shifts.forEach((shift) => {
    shift.dbId = saved.shifts.find((candidate) => candidate.id === shift.id)?.dbId;
  });
  current.sales.forEach((sale) => {
    const savedSale = saved.sales.find((candidate) => candidate.id === sale.id);
    if (!savedSale) return;
    sale.dbId = savedSale.dbId;
    sale.custDbId = savedSale.custDbId;
    sale.lines.forEach((line, index) => { line.dbId = savedSale.lines[index]?.dbId; });
    sale.rets?.forEach((ret, index) => {
      ret.dbId = savedSale.rets?.[index]?.dbId;
      ret.lines.forEach((line, lineIndex) => { line.dbId = savedSale.rets?.[index]?.lines[lineIndex]?.dbId; });
    });
  });
  current.exp.forEach((expense) => {
    expense.dbId = saved.exp.find((candidate) => candidate.id === expense.id)?.dbId;
    expense.createdByDbId = saved.exp.find((candidate) => candidate.id === expense.id)?.createdByDbId;
  });
}
const custToRow = (cust: Partial<Cust>) => ({
  full_name: cust.n || null, address: cust.a || null, contact: cust.c || null,
  tin: cust.t || null, business_style: cust.b || null,
});
const rowToCust = (row: Record<string, string | null> | null | undefined): Partial<Cust> | undefined => row ? ({
  n: row.full_name || "", a: row.address || "", c: row.contact || "", t: row.tin || "", b: row.business_style || "",
}) : undefined;
const discount = (sale: Sale) => {
  const percent = /^([\d.]+)%$/.exec(sale.dtxt);
  return percent
    ? { discount_type: "percent", discount_input: Number(percent[1]) }
    : sale.disc > 0
      ? { discount_type: "fixed", discount_input: sale.disc }
      : { discount_type: null, discount_input: null };
};
const toCompanyRow = (company: Company) => ({
  id: 1, business_name: company.name || "PROTECH PC", address: company.addr || null, contact: company.contact || null,
  tin: company.tin || null, vat_tin: company.vtin || null, min_number: company.min || null,
  serial_number: company.sn || null, show_tin: !!company.showTin, vat_rate: company.vat == null || company.vat === "" ? 12 : company.vat,
  low_stock_threshold: company.sa == null || company.sa === "" ? 3 : company.sa,
  receipt_footer: company.foot || null, letter_footer: company.lfoot || null,
  paper_size: company.paper || "80", logo_path: company.logo || null,
  cover_image_path: company.cover || null, updated_at: new Date().toISOString(),
});
const fromCompanyRow = (row: Row): Partial<Company> => ({
  name: row.business_name, addr: row.address || "", contact: row.contact || "", tin: row.tin || "",
  vtin: row.vat_tin || "", min: row.min_number || "", sn: row.serial_number || "",
  showTin: row.show_tin, vat: amount(row.vat_rate), sa: amount(row.low_stock_threshold),
  foot: row.receipt_footer || "", lfoot: row.letter_footer, paper: row.paper_size || "80",
  logo: row.logo_path || "", cover: row.cover_image_path || "",
});

export async function loadStoreFromSupabase(): Promise<Store> {
  const db = getSupabaseBrowserClient();
  const [
    profiles, productRows, shiftRows, sales, saleItems, expenses, voids, returns, returnItems,
    companyResult, appSettingsResult,
  ] = await Promise.all([
    selectAll("profiles", "created_at"),
    selectAll("products", "created_at"),
    selectAll("shifts", "opened_at"),
    selectAll("sales", "sold_at"),
    selectAll("sale_items", "line_number"),
    selectAll("expenses", "incurred_at"),
    selectAll("pos_voids", "voided_at", "sale_id"),
    selectAll("pos_returns", "returned_at"),
    selectAll("pos_return_items", "id"),
    db.from("company_settings").select("*").eq("id", 1).maybeSingle(),
    db.from("pos_app_settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  if (companyResult.error) throw new Error(companyResult.error.message);
  if (appSettingsResult.error) throw new Error(appSettingsResult.error.message);

  const profileById = new Map<string, Row>(profiles.map((row: Row) => [row.id, row]));
  const userById = new Map<string, User>(profiles.map((row: Row) => [row.id, {
    dbId: row.id, u: row.username!, p: row.password!, n: row.full_name || "", r: row.role!, bc: row.badge_code_hash || undefined,
  }]));
  const productById = new Map<string, Item>();
  const numericIdByProductId = (id: string, index: number) => Number.parseInt(id.replace(/-/g, "").slice(0, 13), 16) || index + 1;
  const items = productRows.filter((row: Row) => row.is_active).map((row: Row, index: number) => {
    const item: Item = {
      dbId: row.id, id: numericIdByProductId(row.id, index), name: row.name!, code: row.barcode!, price: amount(row.price), cost: amount(row.cost),
      stock: row.stock!, cat: row.category || "", tx: row.tax_type || "T", sn: row.serial_number || "",
      w: row.warranty || "No Warranty", img: row.image_path || undefined,
    };
    productById.set(row.id, item);
    return item;
  });
  for (const row of productRows as Row[]) {
    if (!productById.has(row.id)) {
      productById.set(row.id, {
        dbId: row.id, id: numericIdByProductId(row.id, -1), name: row.name!, code: row.barcode!, price: amount(row.price), cost: amount(row.cost),
        stock: row.stock!, cat: row.category || "", tx: row.tax_type || "T", sn: row.serial_number || "",
        w: row.warranty || "No Warranty", img: row.image_path || undefined,
      });
    }
  }
  const shiftByDbId = new Map<string, Shift>();
  const shifts = shiftRows.map((row: Row, index: number) => {
    const cashier = userById.get(row.cashier_id!);
    const shift: Shift = {
      id: index + 1, dbId: row.id, cashier: cashier?.u || "", cn: row.cashier_name || cashier?.n || "",
      start: time(row.opened_at) || 0, oc: amount(row.opening_cash),
      end: time(row.closed_at), cc: row.counted_cash == null ? undefined : amount(row.counted_cash),
    };
    shiftByDbId.set(row.id, shift);
    return shift;
  });
  const itemsBySale = new Map<string, Row[]>();
  for (const row of saleItems as Row[]) {
    const lines = itemsBySale.get(row.sale_id!) || [];
    lines.push(row);
    itemsBySale.set(row.sale_id!, lines);
  }
  const voidBySale = new Map<string, Row>((voids as Row[]).map((row) => [row.sale_id!, row]));
  const returnsBySale = new Map<string, Ret[]>();
  const saleItemPosition = new Map<string, number>();
  const salesByDbId = new Map<string, Sale>();
  const mappedSales: Sale[] = (sales as Row[]).map((row) => {
    const lines: Line[] = (itemsBySale.get(row.id) || []).map((line, index) => {
      saleItemPosition.set(line.id, index);
      const item = line.product_id ? productById.get(line.product_id) : undefined;
      return {
        dbId: line.id, id: item?.id ?? -index - 1, name: line.product_name!, price: amount(line.unit_price),
        cost: amount(line.unit_cost), qty: line.quantity!, tx: line.tax_type || "T", sn: line.serial_number || "",
        w: line.warranty || "",
      };
    });
    const cashier = userById.get(row.cashier_id!);
    const shift = row.shift_id ? shiftByDbId.get(row.shift_id) : undefined;
    const rawDiscount = row.discount_type === "percent" ? `${amount(row.discount_input)}%` : row.discount_type ? "manual" : "";
    const sale: Sale = {
      id: row.receipt_number!, dbId: row.id, custDbId: row.customer_id || undefined,
      t: time(row.sold_at) || 0, cashier: cashier?.u || "", cn: row.cashier_name || cashier?.n || "",
      shift: shift?.id || 0, lines, sub: amount(row.subtotal), disc: amount(row.discount_amount),
      dtxt: rawDiscount, total: amount(row.total), pay: row.payment_method!,
      ref: row.payment_reference || "", paid: amount(row.amount_paid), change: amount(row.change_amount),
      cust: rowToCust(row.customer_snapshot),
    };
    const voidRow = voidBySale.get(row.id);
    if (voidRow) sale.void = {
      t: time(voidRow.voided_at) || 0, by: voidRow.voided_by || "", ap: voidRow.approved_by || "",
      reason: voidRow.reason!, shift: voidRow.shift_id ? shiftByDbId.get(voidRow.shift_id)?.id ?? null : null,
    };
    salesByDbId.set(row.id, sale);
    return sale;
  });
  for (const row of returnItems as Row[]) {
    if (row.sale_item_id) row.position = saleItemPosition.get(row.sale_item_id) ?? -1;
  }
  for (const row of returns as Row[]) {
    const sale = salesByDbId.get(row.sale_id!);
    if (!sale) continue;
    const shift = row.shift_id ? shiftByDbId.get(row.shift_id) : undefined;
    const lines = (returnItems as Row[]).filter((line) => line.return_id === row.id).map((line) => ({
      dbId: line.id,
      i: line.position ?? -1,
      name: line.product_name!, qty: line.quantity!, price: amount(line.unit_price),
    })).filter((line) => line.i >= 0);
    const ret: Ret = {
      dbId: row.id, id: row.return_number!, t: time(row.returned_at) || 0, by: row.returned_by || "",
      ap: row.approved_by || "", reason: row.reason!, restock: row.restock!, pay: row.payment_method!,
      shift: shift?.id ?? null, lines, amt: amount(row.amount),
    };
    const list = returnsBySale.get(row.sale_id!) || [];
    list.push(ret);
    returnsBySale.set(row.sale_id!, list);
  }
  mappedSales.forEach((sale) => {
    if (sale.dbId) sale.rets = returnsBySale.get(sale.dbId);
  });

  const base = defStore();
  const savedSettings = (appSettingsResult.data as Row | null)?.settings || {};
  const companyRow = companyResult.data as Row | null;
  const savedCompany = savedSettings.company && typeof savedSettings.company === "object"
    ? savedSettings.company as Partial<Company> : {};
  const company = { ...base.co, ...savedCompany, ...(companyRow ? fromCompanyRow(companyRow) : {}) } as Company;
  const expenseRows = (expenses as Row[]).map((row) => ({
    dbId: row.id, id: row.reference_number!, t: time(row.incurred_at) || 0, cat: row.category!, desc: row.description!,
    amt: amount(row.amount), by: row.created_by_name || (row.created_by ? profileById.get(row.created_by)?.full_name || "" : ""),
    createdByDbId: row.created_by || undefined,
    edited: time(row.edited_at),
  } satisfies Expense));
  const nextStore: Store = {
    ...base, co: company, users: [...userById.values()], items, sales: mappedSales, shifts, exp: expenseRows,
    eid: expenses.length + 1, seq: mappedSales.length + 1, iid: items.length + 1,
    sid: mappedSales.reduce((next, sale) => {
      const match = /^S([0-9]+)$/.exec(sale.id);
      return match ? Math.max(next, Number(match[1]) + 1) : next;
    }, 1),
    bk: Array.isArray(savedSettings.backups) ? savedSettings.backups as Store["bk"] : [],
    names: Object.fromEntries(items.map((item) => [item.code, item.name])),
    rid: returns.length, gm: savedSettings.gmail as Gmail | undefined,
    cats: Array.isArray(savedSettings.categories) ? savedSettings.categories as string[] : [],
    deletedCats: Array.isArray(savedSettings.deletedCategories) ? savedSettings.deletedCategories as string[] : [],
    sup: Array.isArray(savedSettings.suppliers) ? savedSettings.suppliers as Store["sup"] : [],
    dlv: Array.isArray(savedSettings.deliveries) ? savedSettings.deliveries as Store["dlv"] : [],
    emp: Array.isArray(savedSettings.employees) ? savedSettings.employees as Store["emp"] : [],
    att: Array.isArray(savedSettings.attendance) ? savedSettings.attendance as Store["att"] : [],
    ded: savedSettings.deductions && typeof savedSettings.deductions === "object" ? savedSettings.deductions as Store["ded"] : {},
    eidn: Number(savedSettings.employeeId || 1), aid: Number(savedSettings.attendanceId || 1),
  };
  persistedSnapshot = copyStore(nextStore);
  return nextStore;
}

async function persistStoreSnapshot(store: Store, previous: Store | null): Promise<void> {
  const db = getSupabaseBrowserClient();
  const changedUsers = store.users.filter((user) => changed(
    user, previous?.users.find((saved) => saved.dbId === user.dbId || saved.u === user.u),
  ));
  const changedItems = store.items.filter((item) => changed(
    item, previous?.items.find((saved) => saved.dbId === item.dbId || saved.code === item.code),
  ));
  const changedShifts = store.shifts.filter((shift) => changed(
    shift, previous?.shifts.find((saved) => saved.dbId === shift.dbId
      || (saved.start === shift.start && saved.cashier === shift.cashier)),
  ));
  const changedSales = store.sales.filter((sale) => changed(
    sale, previous?.sales.find((saved) => saved.dbId === sale.dbId || saved.id === sale.id),
  ));
  const changedExpenses = store.exp.filter((expense) => changed(
    expense, previous?.exp.find((saved) => saved.dbId === expense.dbId || saved.id === expense.id),
  ));
  const companyChanged = changed(store.co, previous?.co);
  const appSettingsChanged = companyChanged || changed(store.gm, previous?.gm)
    || changed(store.bk, previous?.bk) || changed(store.names, previous?.names)
    || changed(store.cats, previous?.cats) || changed(store.deletedCats, previous?.deletedCats)
    || changed(store.sup, previous?.sup) || changed(store.dlv, previous?.dlv)
    || changed(store.emp, previous?.emp) || changed(store.att, previous?.att)
    || changed(store.ded, previous?.ded);

  for (const user of changedUsers) {
    const result = await db.from("profiles").upsert({
      ...(user.dbId ? { id: user.dbId } : {}), username: user.u, full_name: user.n, password: user.p,
      role: user.r, badge_code_hash: user.bc || null,
    }, { onConflict: user.dbId ? "id" : "username" }).select("id").single();
    user.dbId = (check(result) as Row).id;
  }
  const adminId = store.users.find((user) => user.r === "admin")?.dbId;
  if (!adminId && changedItems.some((item) => item.dbId)) throw new Error("An administrator profile is required for stock adjustments.");

  for (const item of changedItems) {
    if (!item.dbId) continue;
    const old = check(await db.from("products").select("stock").eq("id", item.dbId).single()) as Row;
    if (old.stock !== item.stock) {
      const delta = item.stock - old.stock!;
      const adjustment = await db.rpc("adjust_product_stock", {
        p_product_id: item.dbId, p_quantity_delta: delta, p_note: "Inventory count updated", p_changed_by: adminId,
      });
      if (adjustment.error) throw new Error(adjustment.error.message);
    }
  }
  for (const item of changedItems) {
    const result = await db.from("products").upsert({
      ...(item.dbId ? { id: item.dbId } : {}), name: item.name, barcode: item.code,
      category: item.cat || null, serial_number: item.sn || null,
      item_type: /^services?$/i.test(item.cat.trim()) ? "service" : "product",
      price: item.price, cost: item.cost, ...(item.dbId ? {} : { stock: item.stock }),
      tax_type: item.tx, warranty: item.w || null, image_path: item.img || null, is_active: true,
      updated_at: new Date().toISOString(),
    }, { onConflict: item.dbId ? "id" : "barcode" }).select("id").single();
    item.dbId = (check(result) as Row).id;
  }
  const activeIds = new Set(store.items.map((item) => item.dbId).filter(Boolean));
  const removedProducts = (previous?.items || []).filter((item) => item.dbId && !activeIds.has(item.dbId))
    .map((item) => item.dbId!);
  if (removedProducts.length) {
    const result = await db.from("products").update({ is_active: false, updated_at: new Date().toISOString() }).in("id", removedProducts);
    if (result.error) throw new Error(result.error.message);
  }

  const shiftRows = changedShifts.map((shift) => {
    const cashier = store.users.find((user) => user.u === shift.cashier);
    if (!cashier?.dbId) throw new Error(`Missing Supabase profile for shift cashier "${shift.cashier}".`);
    return {
      ...(shift.dbId ? { id: shift.dbId } : {}), cashier_id: cashier.dbId, cashier_name: shift.cn,
      opened_at: stamp(shift.start),
      opening_cash: shift.oc, closed_at: stamp(shift.end), counted_cash: shift.cc ?? null,
    };
  });
  if (shiftRows.length) {
    const result = await db.from("shifts").upsert(shiftRows, { onConflict: "id" }).select("id,opened_at,cashier_id");
    const saved = check(result) as Row[];
    saved.forEach((row) => {
      const shift = store.shifts.find((candidate) => candidate.start === time(row.opened_at)
        && store.users.find((user) => user.u === candidate.cashier)?.dbId === row.cashier_id);
      if (shift) shift.dbId = row.id;
    });
  }
  const shiftDbId = (id: number) => store.shifts.find((shift) => shift.id === id)?.dbId || null;

  for (const sale of changedSales) {
    const cashier = store.users.find((user) => user.u === sale.cashier);
    if (!cashier?.dbId) throw new Error(`Missing Supabase profile for sale cashier "${sale.cashier}".`);
    if (sale.cust && Object.values(sale.cust).some(Boolean)) {
      const customerRow = {
        ...(sale.custDbId ? { id: sale.custDbId } : {}), ...custToRow(sale.cust),
      };
      const savedCustomer = check(await db.from("customers").upsert(customerRow, { onConflict: "id" }).select("id").single()) as Row;
      sale.custDbId = savedCustomer.id;
    }
    const savedSale = check(await db.from("sales").upsert({
      ...(sale.dbId ? { id: sale.dbId } : {}), receipt_number: sale.id, cashier_id: cashier.dbId,
      cashier_name: sale.cn,
      shift_id: shiftDbId(sale.shift),
      customer_id: sale.cust && Object.values(sale.cust).some(Boolean) ? sale.custDbId || null : null,
      customer_snapshot: {
        full_name: sale.cust?.n || "", address: sale.cust?.a || "", contact: sale.cust?.c || "",
        tin: sale.cust?.t || "", business_style: sale.cust?.b || "",
      },
      sold_at: stamp(sale.t), subtotal: sale.sub, ...discount(sale), discount_amount: sale.disc,
      total: sale.total, payment_method: sale.pay, payment_reference: sale.ref || null,
      amount_paid: sale.paid, change_amount: sale.change,
    }, { onConflict: "receipt_number" }).select("id").single()) as Row;
    sale.dbId = savedSale.id;

    const existingLines = check(await db.from("sale_items").select("id,line_number").eq("sale_id", sale.dbId).order("line_number")) as Row[];
    existingLines.forEach((row) => {
      if (sale.lines[row.line_number!] && !sale.lines[row.line_number!].dbId) {
        sale.lines[row.line_number!].dbId = row.id;
      }
    });
    const lineRows = sale.lines.map((line, index) => {
      const item = store.items.find((candidate) => candidate.id === line.id);
      return {
        ...(line.dbId ? { id: line.dbId } : {}), sale_id: sale.dbId, product_id: item?.dbId || null,
        product_name: line.name, barcode: item?.code || null, serial_number: line.sn || null,
        quantity: line.qty, unit_price: line.price, unit_cost: line.cost, tax_type: line.tx,
        warranty: line.w || null, line_number: index, line_total: Math.round(line.price * line.qty * 100) / 100,
      };
    });
    if (lineRows.length) {
      const result = await db.from("sale_items").upsert(lineRows, { onConflict: "id" }).select("id,line_number");
      const savedLines = check(result) as Row[];
      savedLines.forEach((row) => {
        if (sale.lines[row.line_number!]) sale.lines[row.line_number!].dbId = row.id;
      });
    }
    const retainedLineIds = new Set(sale.lines.map((line) => line.dbId).filter(Boolean));
    const deletedLines = existingLines.filter((row) => !retainedLineIds.has(row.id)).map((row) => row.id);
    if (deletedLines.length) {
      const result = await db.from("sale_items").delete().in("id", deletedLines);
      if (result.error) throw new Error(result.error.message);
    }
    if (sale.void) {
      const result = await db.from("pos_voids").upsert({
        sale_id: sale.dbId, voided_at: stamp(sale.void.t), voided_by: sale.void.by,
        approved_by: sale.void.ap, reason: sale.void.reason, shift_id: shiftDbId(sale.void.shift || 0),
      }, { onConflict: "sale_id" });
      if (result.error) throw new Error(result.error.message);
    }
    for (const ret of sale.rets || []) {
      const savedReturn = check(await db.from("pos_returns").upsert({
        ...(ret.dbId ? { id: ret.dbId } : {}), sale_id: sale.dbId, return_number: ret.id,
        returned_at: stamp(ret.t), returned_by: ret.by, approved_by: ret.ap, reason: ret.reason,
        restock: ret.restock, payment_method: ret.pay, shift_id: shiftDbId(ret.shift || 0), amount: ret.amt,
      }, { onConflict: "return_number" }).select("id").single()) as Row;
      ret.dbId = savedReturn.id;
      const existingReturnLines = check(await db.from("pos_return_items").select("id").eq("return_id", ret.dbId)) as Row[];
      const returnLineRows = ret.lines.map((line) => {
        const saleLine = sale.lines[line.i];
        if (!saleLine?.dbId) throw new Error(`Missing persisted sale item for return "${ret.id}".`);
        return {
          ...(line.dbId ? { id: line.dbId } : {}), return_id: ret.dbId, sale_item_id: saleLine.dbId,
          product_id: store.items.find((item) => item.id === saleLine.id)?.dbId || null,
          product_name: line.name, quantity: line.qty, unit_price: line.price,
          line_total: Math.round(line.qty * line.price * 100) / 100,
        };
      });
      if (returnLineRows.length) {
        const result = await db.from("pos_return_items").upsert(returnLineRows, { onConflict: "id" }).select("id");
        const savedLines = check(result) as Row[];
        savedLines.forEach((row, index) => {
          if (ret.lines[index]) ret.lines[index].dbId = row.id;
        });
      }
      const retainedReturnLineIds = new Set(ret.lines.map((line) => line.dbId).filter(Boolean));
      const deletedReturnLines = existingReturnLines.filter((row) => !retainedReturnLineIds.has(row.id)).map((row) => row.id);
      if (deletedReturnLines.length) {
        const result = await db.from("pos_return_items").delete().in("id", deletedReturnLines);
        if (result.error) throw new Error(result.error.message);
      }
    }
  }

  const expenseRows = changedExpenses.map((expense) => ({
    ...(expense.dbId ? { id: expense.dbId } : {}), reference_number: expense.id, category: expense.cat, description: expense.desc,
    amount: expense.amt, incurred_at: stamp(expense.t),
    created_by: expense.createdByDbId || store.users.find((user) => user.n === expense.by)?.dbId || null,
    created_by_name: expense.by,
    edited_at: stamp(expense.edited),
  }));
  if (expenseRows.length) {
    const result = await db.from("expenses").upsert(expenseRows, { onConflict: "id" }).select("id,reference_number,created_by");
    const saved = check(result) as Row[];
    saved.forEach((row) => {
      const expense = store.exp.find((candidate) => candidate.id === row.reference_number);
      if (expense) { expense.dbId = row.id; expense.createdByDbId = row.created_by || undefined; }
    });
  }
  if (companyChanged) {
    const settingsResult = await db.from("company_settings").upsert(toCompanyRow(store.co), { onConflict: "id" });
    if (settingsResult.error) throw new Error(settingsResult.error.message);
  }
  if (appSettingsChanged) {
    const appSettingsResult = await db.from("pos_app_settings").upsert({
      id: 1, settings: {
        company: store.co, gmail: store.gm || null, backups: store.bk, names: store.names,
        categories: store.cats || [], deletedCategories: store.deletedCats || [],
        suppliers: store.sup || [], deliveries: store.dlv || [], employees: store.emp || [],
        attendance: store.att || [], deductions: store.ded || {}, employeeId: store.eidn || 1,
        attendanceId: store.aid || 1,
      },
    }, { onConflict: "id" });
    if (appSettingsResult.error) throw new Error(appSettingsResult.error.message);
  }

  const retainedExpenseIds = new Set(store.exp.map((expense) => expense.dbId).filter(Boolean));
  const deletedExpenses = (previous?.exp || []).filter((expense) => expense.dbId && !retainedExpenseIds.has(expense.dbId))
    .map((expense) => expense.dbId!);
  if (deletedExpenses.length) {
    const result = await db.from("expenses").delete().in("id", deletedExpenses);
    if (result.error) throw new Error(result.error.message);
  }

  const retainedSales = new Set(store.sales.map((sale) => sale.dbId).filter(Boolean));
  const deletedSales = (previous?.sales || []).filter((sale) => sale.dbId && !retainedSales.has(sale.dbId))
    .map((sale) => sale.dbId!);
  if (deletedSales.length) {
    const result = await db.from("sales").delete().in("id", deletedSales);
    if (result.error) throw new Error(result.error.message);
  }
  const retainedShifts = new Set(store.shifts.map((shift) => shift.dbId).filter(Boolean));
  const deletedShifts = (previous?.shifts || []).filter((shift) => shift.dbId && !retainedShifts.has(shift.dbId))
    .map((shift) => shift.dbId!);
  if (deletedShifts.length) {
    const result = await db.from("shifts").delete().in("id", deletedShifts);
    if (result.error) throw new Error(result.error.message);
  }
  const retainedReturnIds = new Set(store.sales.flatMap((sale) => (sale.rets || []).map((ret) => ret.dbId).filter(Boolean)));
  const deletedReturns = (previous?.sales || []).flatMap((sale) => sale.rets || [])
    .filter((ret) => ret.dbId && !retainedReturnIds.has(ret.dbId)).map((ret) => ret.dbId!);
  if (deletedReturns.length) {
    const result = await db.from("pos_returns").delete().in("id", deletedReturns);
    if (result.error) throw new Error(result.error.message);
  }
  const retainedVoids = new Set(store.sales.filter((sale) => sale.void).map((sale) => sale.dbId).filter(Boolean));
  const deletedVoids = (previous?.sales || []).filter((sale) => sale.void && sale.dbId && !retainedVoids.has(sale.dbId))
    .map((sale) => sale.dbId!);
  if (deletedVoids.length) {
    const result = await db.from("pos_voids").delete().in("sale_id", deletedVoids);
    if (result.error) throw new Error(result.error.message);
  }

  const retainedProfileIds = new Set(store.users.map((user) => user.dbId).filter(Boolean));
  const deletedProfiles = (previous?.users || []).filter((user) => user.dbId && !retainedProfileIds.has(user.dbId))
    .map((user) => user.dbId!);
  if (deletedProfiles.length) {
    const result = await db.from("profiles").delete().in("id", deletedProfiles);
    if (result.error) throw new Error(result.error.message);
  }
}

let writeQueue: Promise<void> = Promise.resolve();
export function persistStore(store: Store): Promise<void> {
  const snapshot = copyStore(store);
  const pending = writeQueue.then(async () => {
    inheritDatabaseIds(snapshot, persistedSnapshot);
    await persistStoreSnapshot(snapshot, persistedSnapshot);
    persistedSnapshot = copyStore(snapshot);
  });
  writeQueue = pending.catch(() => undefined);
  return pending.then(
    () => mergeDatabaseIds(store, snapshot),
    (error: unknown) => { mergeDatabaseIds(store, snapshot); throw error; },
  );
}

export async function processPosSale(input: {
  store: Store; cashier: User; shift: Shift; receiptNumber: string; customer: Cust; lines: Line[];
  discountType: "percent" | "fixed" | null; discountInput: number; paymentMethod: string;
  paymentReference: string; amountPaid: number;
}): Promise<{ store: Store; receiptNumber: string }> {
  if (!input.cashier.dbId || !input.shift.dbId) throw new Error("The cashier profile or open shift is not synced to Supabase.");
  const items = input.lines.map((line) => {
    const item = input.store.items.find((candidate) => candidate.id === line.id);
    if (!item?.dbId) throw new Error(`Item "${line.name}" is not synced to Supabase.`);
    return {
      product_id: item.dbId, quantity: line.qty,
      ...(item.cat.trim().toLowerCase().startsWith("service") ? { name: line.name, price: line.price } : {}),
    };
  });
  const result = await getSupabaseBrowserClient().rpc("process_pos_sale", {
    p_cashier_id: input.cashier.dbId, p_receipt_number: input.receiptNumber, p_shift_id: input.shift.dbId,
    p_customer: {
      full_name: input.customer.n, address: input.customer.a, contact: input.customer.c,
      tin: input.customer.t, business_style: input.customer.b,
    },
    p_items: items, p_discount_type: input.discountType, p_discount_input: input.discountInput,
    p_payment_method: input.paymentMethod, p_payment_reference: input.paymentReference,
    p_amount_paid: input.amountPaid,
  });
  if (result.error) throw new Error(result.error.message);
  try {
    if (typeof result.data !== "string") throw new Error("Supabase did not return the recorded sale.");
    const store = await loadStoreFromSupabase();
    const sale = store.sales.find((candidate) => candidate.dbId === result.data);
    if (!sale) throw new Error("The recorded sale was not returned by Supabase.");
    return { store, receiptNumber: sale.id };
  } catch (error) {
    throw new Error(`Sale ${input.receiptNumber} was recorded, but the latest data could not be loaded. Reload before attempting another checkout. ${error instanceof Error ? error.message : ""}`);
  }
}

export async function getNextReceiptNumber(): Promise<string> {
  const result = await getSupabaseBrowserClient().from("sales")
    .select("receipt_number").order("receipt_number", { ascending: false }).limit(1);
  const rows = check(result) as { receipt_number?: string | null }[];
  const match = /^S([0-9]+)$/.exec(rows[0]?.receipt_number || "");
  const nextSequence = match ? Number(match[1]) + 1 : 1;
  return `S${String(nextSequence).padStart(6, "0")}`;
}

export async function processPosVoid(input: {
  sale: Sale; cashier: User; approver: User; reason: string; shift: Shift | undefined;
}): Promise<Store> {
  if (!input.sale.dbId || !input.approver.dbId) throw new Error("The sale or approving administrator is not synced to Supabase.");
  const result = await getSupabaseBrowserClient().rpc("process_pos_void", {
    p_sale_id: input.sale.dbId, p_voided_by: input.cashier.n, p_approved_by: input.approver.dbId,
    p_reason: input.reason, p_shift_id: input.shift?.dbId || null,
  });
  if (result.error) throw new Error(result.error.message);
  try {
    return await loadStoreFromSupabase();
  } catch (error) {
    throw new Error(`The void was recorded, but the latest data could not be loaded. Reload before repeating this action. ${error instanceof Error ? error.message : ""}`);
  }
}

export async function processPosReturn(input: {
  sale: Sale; cashier: User; approver: User; returnNumber: string; reason: string; restock: boolean;
  shift: Shift | undefined; lines: { index: number; quantity: number }[];
}): Promise<Store> {
  if (!input.sale.dbId || !input.approver.dbId) throw new Error("The sale or approving administrator is not synced to Supabase.");
  const items = input.lines.map(({ index, quantity }) => {
    const line = input.sale.lines[index];
    if (!line?.dbId) throw new Error(`Sale item "${line?.name || index}" is not synced to Supabase.`);
    return { sale_item_id: line.dbId, quantity };
  });
  const result = await getSupabaseBrowserClient().rpc("process_pos_return", {
    p_sale_id: input.sale.dbId, p_return_number: input.returnNumber, p_returned_by: input.cashier.n,
    p_approved_by: input.approver.dbId, p_reason: input.reason, p_restock: input.restock,
    p_shift_id: input.shift?.dbId || null, p_items: items,
  });
  if (result.error) throw new Error(result.error.message);
  try {
    return await loadStoreFromSupabase();
  } catch (error) {
    throw new Error(`Return ${input.returnNumber} was recorded, but the latest data could not be loaded. Reload before repeating this action. ${error instanceof Error ? error.message : ""}`);
  }
}
