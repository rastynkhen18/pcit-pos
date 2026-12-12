create or replace function public.current_profile_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
$$;

revoke all on function public.current_profile_role() from public;
grant execute on function public.current_profile_role() to authenticated;

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.shifts enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.expenses enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.company_settings enable row level security;

drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.current_profile_role()) = 'admin');

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin"
  on public.profiles for update to authenticated
  using ((select public.current_profile_role()) = 'admin')
  with check ((select public.current_profile_role()) = 'admin');

drop policy if exists "products_select_authenticated" on public.products;
create policy "products_select_authenticated"
  on public.products for select to authenticated
  using (is_active or (select public.current_profile_role()) = 'admin');

drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert"
  on public.products for insert to authenticated
  with check ((select public.current_profile_role()) = 'admin');

drop policy if exists "products_admin_update" on public.products;
create policy "products_admin_update"
  on public.products for update to authenticated
  using ((select public.current_profile_role()) = 'admin')
  with check ((select public.current_profile_role()) = 'admin');

drop policy if exists "products_admin_delete" on public.products;
create policy "products_admin_delete"
  on public.products for delete to authenticated
  using ((select public.current_profile_role()) = 'admin');

drop policy if exists "customers_authenticated_select" on public.customers;
create policy "customers_authenticated_select"
  on public.customers for select to authenticated using (true);

drop policy if exists "customers_authenticated_insert" on public.customers;
create policy "customers_authenticated_insert"
  on public.customers for insert to authenticated with check (true);

drop policy if exists "customers_admin_update" on public.customers;
create policy "customers_admin_update"
  on public.customers for update to authenticated
  using ((select public.current_profile_role()) = 'admin')
  with check ((select public.current_profile_role()) = 'admin');

drop policy if exists "customers_admin_delete" on public.customers;
create policy "customers_admin_delete"
  on public.customers for delete to authenticated
  using ((select public.current_profile_role()) = 'admin');

drop policy if exists "shifts_select_owner_or_admin" on public.shifts;
create policy "shifts_select_owner_or_admin"
  on public.shifts for select to authenticated
  using (cashier_id = (select auth.uid()) or (select public.current_profile_role()) = 'admin');

drop policy if exists "shifts_insert_owner" on public.shifts;
create policy "shifts_insert_owner"
  on public.shifts for insert to authenticated
  with check (cashier_id = (select auth.uid()));

drop policy if exists "shifts_update_owner" on public.shifts;
create policy "shifts_update_owner"
  on public.shifts for update to authenticated
  using (cashier_id = (select auth.uid()) and closed_at is null)
  with check (cashier_id = (select auth.uid()));

drop policy if exists "sales_select_owner_or_admin" on public.sales;
create policy "sales_select_owner_or_admin"
  on public.sales for select to authenticated
  using (cashier_id = (select auth.uid()) or (select public.current_profile_role()) = 'admin');

drop policy if exists "sale_items_select_owner_or_admin" on public.sale_items;
create policy "sale_items_select_owner_or_admin"
  on public.sale_items for select to authenticated
  using (
    exists (
      select 1 from public.sales s
      where s.id = sale_id
        and (s.cashier_id = (select auth.uid()) or (select public.current_profile_role()) = 'admin')
    )
  );

drop policy if exists "expenses_select_owner_or_admin" on public.expenses;
create policy "expenses_select_owner_or_admin"
  on public.expenses for select to authenticated
  using (created_by = (select auth.uid()) or (select public.current_profile_role()) = 'admin');

drop policy if exists "expenses_insert_owner" on public.expenses;
create policy "expenses_insert_owner"
  on public.expenses for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists "expenses_update_owner_or_admin" on public.expenses;
create policy "expenses_update_owner_or_admin"
  on public.expenses for update to authenticated
  using (created_by = (select auth.uid()) or (select public.current_profile_role()) = 'admin')
  with check (created_by = (select auth.uid()) or (select public.current_profile_role()) = 'admin');

drop policy if exists "expenses_admin_delete" on public.expenses;
create policy "expenses_admin_delete"
  on public.expenses for delete to authenticated
  using ((select public.current_profile_role()) = 'admin');

drop policy if exists "inventory_movements_select_owner_or_admin" on public.inventory_movements;
create policy "inventory_movements_select_owner_or_admin"
  on public.inventory_movements for select to authenticated
  using (changed_by = (select auth.uid()) or (select public.current_profile_role()) = 'admin');

drop policy if exists "company_settings_authenticated_select" on public.company_settings;
create policy "company_settings_authenticated_select"
  on public.company_settings for select to authenticated using (true);

drop policy if exists "company_settings_admin_insert" on public.company_settings;
create policy "company_settings_admin_insert"
  on public.company_settings for insert to authenticated
  with check ((select public.current_profile_role()) = 'admin');

drop policy if exists "company_settings_admin_update" on public.company_settings;
create policy "company_settings_admin_update"
  on public.company_settings for update to authenticated
  using ((select public.current_profile_role()) = 'admin')
  with check ((select public.current_profile_role()) = 'admin');

create or replace function public.process_pos_sale(
  p_receipt_number text,
  p_shift_id uuid,
  p_customer jsonb,
  p_items jsonb,
  p_discount_type text,
  p_discount_input numeric,
  p_payment_method text,
  p_payment_reference text,
  p_amount_paid numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cashier_id uuid := auth.uid();
  v_sale_id uuid;
  v_customer_id uuid;
  v_customer_snapshot jsonb := coalesce(p_customer, '{}'::jsonb);
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_total numeric(12,2);
  v_change numeric(12,2);
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity integer;
  v_line_total numeric(12,2);
  v_customer_name text;
begin
  if v_cashier_id is null then
    raise exception 'Authentication required';
  end if;

  if p_receipt_number is null or length(trim(p_receipt_number)) = 0 then
    raise exception 'Receipt number is required';
  end if;
  if p_payment_method not in ('Cash', 'GCash', 'Bank Transfer', 'Credit') then
    raise exception 'Unsupported payment method';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A sale must contain at least one item';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_items) as item(value)
    group by item.value->>'product_id'
    having count(*) > 1
  ) then
    raise exception 'A product may only appear once in the sale';
  end if;
  if p_discount_type is not null and p_discount_type not in ('percent', 'fixed') then
    raise exception 'Unsupported discount type';
  end if;
  if coalesce(p_discount_input, 0) < 0 or coalesce(p_amount_paid, 0) < 0 then
    raise exception 'Discount and payment cannot be negative';
  end if;

  if p_shift_id is null or not exists (
    select 1 from public.shifts sh
    where sh.id = p_shift_id and sh.cashier_id = v_cashier_id and sh.closed_at is null
  ) then
    raise exception 'The selected shift is not open for this cashier';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if (v_item->>'product_id') is null then
      raise exception 'Each sale item must specify a product';
    end if;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity < 1 then
      raise exception 'Sale quantities must be positive whole numbers';
    end if;

    select * into v_product
    from public.products p
    where p.id = (v_item->>'product_id')::uuid and p.is_active
    for update;
    if not found then
      raise exception 'A selected product is no longer available';
    end if;
    if v_product.item_type = 'product' and v_product.stock < v_quantity then
      raise exception 'Insufficient stock for %', v_product.name;
    end if;

    v_line_total := round(v_product.price * v_quantity, 2);
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  if p_discount_type = 'percent' then
    if coalesce(p_discount_input, 0) > 100 then
      raise exception 'Percentage discount cannot exceed 100';
    end if;
    v_discount := round(v_subtotal * coalesce(p_discount_input, 0) / 100, 2);
  elsif p_discount_type = 'fixed' then
    v_discount := least(round(coalesce(p_discount_input, 0), 2), v_subtotal);
  end if;
  v_total := greatest(v_subtotal - v_discount, 0);

  if p_payment_method = 'Cash' and coalesce(p_amount_paid, 0) < v_total then
    raise exception 'Cash received is less than the sale total';
  end if;
  if p_payment_method <> 'Cash' and p_payment_method <> 'Credit'
     and coalesce(p_amount_paid, 0) < v_total then
    raise exception 'Payment amount is less than the sale total';
  end if;
  v_change := greatest(coalesce(p_amount_paid, 0) - v_total, 0);

  v_customer_name := nullif(trim(v_customer_snapshot->>'full_name'), '');
  if v_customer_name is not null
     or nullif(trim(v_customer_snapshot->>'address'), '') is not null
     or nullif(trim(v_customer_snapshot->>'contact'), '') is not null
     or nullif(trim(v_customer_snapshot->>'tin'), '') is not null
     or nullif(trim(v_customer_snapshot->>'business_style'), '') is not null then
    insert into public.customers (full_name, address, contact, tin, business_style)
    values (
      v_customer_name,
      nullif(trim(v_customer_snapshot->>'address'), ''),
      nullif(trim(v_customer_snapshot->>'contact'), ''),
      nullif(trim(v_customer_snapshot->>'tin'), ''),
      nullif(trim(v_customer_snapshot->>'business_style'), '')
    )
    returning id into v_customer_id;
  end if;

  insert into public.sales (
    receipt_number, cashier_id, shift_id, customer_id, customer_snapshot,
    subtotal, discount_type, discount_input, discount_amount, total,
    payment_method, payment_reference, amount_paid, change_amount
  )
  values (
    trim(p_receipt_number), v_cashier_id, p_shift_id, v_customer_id,
    v_customer_snapshot, v_subtotal, p_discount_type, p_discount_input,
    v_discount, v_total, p_payment_method, nullif(trim(p_payment_reference), ''),
    coalesce(p_amount_paid, 0), v_change
  )
  returning id into v_sale_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product from public.products p
    where p.id = (v_item->>'product_id')::uuid and p.is_active
    for update;
    v_line_total := round(v_product.price * v_quantity, 2);

    insert into public.sale_items (
      sale_id, product_id, product_name, barcode, serial_number,
      quantity, unit_price, unit_cost, tax_type, line_total
    )
    values (
      v_sale_id, v_product.id, v_product.name, v_product.barcode,
      v_product.serial_number, v_quantity, v_product.price, v_product.cost,
      v_product.tax_type, v_line_total
    );

    if v_product.item_type = 'product' then
      update public.products set stock = stock - v_quantity, updated_at = now()
      where id = v_product.id;

      insert into public.inventory_movements (
        product_id, changed_by, quantity_delta, movement_type, note
      )
      values (
        v_product.id, v_cashier_id, -v_quantity, 'sale',
        'Sale ' || trim(p_receipt_number)
      );
    end if;
  end loop;

  return v_sale_id;
end;
$$;

revoke all on function public.process_pos_sale(text, uuid, jsonb, jsonb, text, numeric, text, text, numeric) from public;
grant execute on function public.process_pos_sale(text, uuid, jsonb, jsonb, text, numeric, text, text, numeric) to authenticated;

create or replace function public.adjust_product_stock(
  p_product_id uuid,
  p_quantity_delta integer,
  p_note text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock integer;
  v_movement_type text;
begin
  if auth.uid() is null or (select public.current_profile_role()) <> 'admin' then
    raise exception 'Administrator access required';
  end if;
  if p_quantity_delta = 0 then
    raise exception 'Stock adjustment cannot be zero';
  end if;

  v_movement_type := case when p_quantity_delta > 0 then 'restock' else 'adjustment' end;
  update public.products
  set stock = stock + p_quantity_delta, updated_at = now()
  where id = p_product_id
    and stock + p_quantity_delta >= 0
  returning stock into v_stock;

  if not found then
    raise exception 'Product not found or adjustment would make stock negative';
  end if;

  insert into public.inventory_movements (
    product_id, changed_by, quantity_delta, movement_type, note
  )
  values (p_product_id, auth.uid(), p_quantity_delta, v_movement_type, nullif(trim(p_note), ''));

  return v_stock;
end;
$$;

revoke all on function public.adjust_product_stock(uuid, integer, text) from public;
grant execute on function public.adjust_product_stock(uuid, integer, text) to authenticated;
