create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  full_name text not null,
  password text not null,
  role text not null default 'cashier' check (role in ('admin', 'cashier')),
  badge_code_hash text unique,
  created_at timestamptz not null default now()
);
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles alter column id set default gen_random_uuid();

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  barcode text unique not null,
  category text,
  serial_number text,
  item_type text not null default 'product'
    check (item_type in ('product', 'service')),
  price numeric(12,2) not null default 0 check (price >= 0),
  cost numeric(12,2) not null default 0 check (cost >= 0),
  stock integer not null default 0,
  tax_type text not null default 'T' check (tax_type in ('T', 'X', 'Z')),
  image_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text,
  address text,
  contact text,
  tin text,
  business_style text,
  created_at timestamptz not null default now()
);

create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  cashier_id uuid not null references public.profiles(id),
  opened_at timestamptz not null default now(),
  opening_cash numeric(12,2) not null default 0,
  closed_at timestamptz,
  counted_cash numeric(12,2),
  created_at timestamptz not null default now()
);

-- Prevent a cashier from having more than one open shift.
create unique index if not exists shifts_one_open_per_cashier
  on public.shifts (cashier_id)
  where closed_at is null;

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  receipt_number text unique not null,
  cashier_id uuid not null references public.profiles(id),
  shift_id uuid references public.shifts(id),
  customer_id uuid references public.customers(id) on delete set null,
  -- Snapshot preserves customer details as they were on the receipt.
  customer_snapshot jsonb not null default '{}'::jsonb,
  sold_at timestamptz not null default now(),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  discount_type text check (discount_type in ('percent', 'fixed')),
  discount_input numeric(12,2),
  discount_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null check (total >= 0),
  payment_method text not null
    check (payment_method in ('Cash', 'GCash', 'Bank Transfer', 'Credit')),
  payment_reference text,
  amount_paid numeric(12,2) not null default 0,
  change_amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  -- Snapshots keep old receipts accurate if product details change later.
  product_name text not null,
  barcode text,
  serial_number text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost numeric(12,2) not null default 0,
  tax_type text not null default 'T' check (tax_type in ('T', 'X', 'Z')),
  line_total numeric(12,2) not null
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  incurred_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  edited_at timestamptz,
  created_at timestamptz not null default now()
);

-- Optional but recommended: audit stock changes and sales deductions.
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  sale_item_id uuid references public.sale_items(id) on delete set null,
  changed_by uuid references public.profiles(id),
  quantity_delta integer not null,
  movement_type text not null
    check (movement_type in ('sale', 'restock', 'adjustment', 'return')),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.company_settings (
  id integer primary key default 1 check (id = 1),
  business_name text not null,
  address text,
  contact text,
  tin text,
  vat_tin text,
  min_number text,
  serial_number text,
  show_tin boolean not null default false,
  vat_rate numeric(5,2) not null default 12,
  low_stock_threshold integer not null default 3,
  receipt_footer text,
  letter_footer text,
  paper_size text not null default '80'
    check (paper_size in ('58', '80', 'L')),
  logo_path text,
  cover_image_path text,
  updated_at timestamptz not null default now()
);

alter table public.profiles disable row level security;
alter table public.products disable row level security;
alter table public.customers disable row level security;
alter table public.shifts disable row level security;
alter table public.sales disable row level security;
alter table public.sale_items disable row level security;
alter table public.expenses disable row level security;
alter table public.inventory_movements disable row level security;
alter table public.company_settings disable row level security;

create index if not exists sales_sold_at_idx on public.sales (sold_at);
create index if not exists sales_cashier_sold_at_idx on public.sales (cashier_id, sold_at);
create index if not exists sale_items_sale_id_idx on public.sale_items (sale_id);
create index if not exists expenses_incurred_at_idx on public.expenses (incurred_at);
create index if not exists inventory_movements_product_id_idx
  on public.inventory_movements (product_id, created_at);

create or replace function public.process_pos_sale(
  p_cashier_id uuid,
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
  v_sale_id uuid;
  v_sale_item_id uuid;
  v_customer_id uuid;
  v_customer_snapshot jsonb := coalesce(p_customer, '{}'::jsonb);
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_total numeric(12,2);
  v_change numeric(12,2);
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity integer;
  v_line_name text;
  v_line_price numeric(12,2);
  v_is_service boolean;
begin
  if p_cashier_id is null or not exists (
    select 1 from public.profiles where id = p_cashier_id
  ) then
    raise exception 'A valid cashier profile is required';
  end if;
  if p_receipt_number is null or length(trim(p_receipt_number)) = 0 then
    raise exception 'Receipt number is required';
  end if;
  if p_payment_method is null or p_payment_method not in ('Cash', 'GCash', 'Bank Transfer', 'Credit') then
    raise exception 'Unsupported payment method';
  end if;
  if coalesce(jsonb_typeof(p_items), '') <> 'array' then
    raise exception 'A sale must contain at least one item';
  end if;
  if jsonb_array_length(p_items) = 0 then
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
  if not exists (
    select 1 from public.shifts
    where id = p_shift_id and cashier_id = p_cashier_id and closed_at is null
  ) then
    raise exception 'The selected shift is not open for this cashier';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if nullif(v_item->>'product_id', '') is null then
      raise exception 'Each sale item must specify a product';
    end if;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity is null or v_quantity < 1 then
      raise exception 'Sale quantities must be positive whole numbers';
    end if;

    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid and is_active
    for update;
    if not found then
      raise exception 'A selected product is no longer available';
    end if;
    v_is_service := v_product.item_type = 'service'
      or lower(trim(coalesce(v_product.category, ''))) in ('service', 'services');
    v_line_name := v_product.name;
    v_line_price := v_product.price;
    if v_is_service then
      if v_item ? 'name' then
        if jsonb_typeof(v_item->'name') <> 'string' then
          raise exception 'Service descriptions must be text';
        end if;
        v_line_name := nullif(trim(v_item->>'name'), '');
        if v_line_name is null then
          raise exception 'Service description is required';
        end if;
      end if;
      if v_item ? 'price' then
        if jsonb_typeof(v_item->'price') <> 'number' then
          raise exception 'Service price must be a number';
        end if;
        v_line_price := (v_item->>'price')::numeric;
      end if;
      if v_line_price < 0 then
        raise exception 'Service price cannot be negative';
      end if;
    end if;
    if not v_is_service and v_product.stock < v_quantity then
      raise exception 'Insufficient stock for %', v_product.name;
    end if;

    v_subtotal := v_subtotal + round(v_line_price * v_quantity, 2);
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
  if p_payment_method not in ('Cash', 'Credit') and coalesce(p_amount_paid, 0) < v_total then
    raise exception 'Payment amount is less than the sale total';
  end if;
  v_change := greatest(coalesce(p_amount_paid, 0) - v_total, 0);

  if nullif(trim(v_customer_snapshot->>'full_name'), '') is not null
    or nullif(trim(v_customer_snapshot->>'address'), '') is not null
    or nullif(trim(v_customer_snapshot->>'contact'), '') is not null
    or nullif(trim(v_customer_snapshot->>'tin'), '') is not null
    or nullif(trim(v_customer_snapshot->>'business_style'), '') is not null then
    insert into public.customers (full_name, address, contact, tin, business_style)
    values (
      nullif(trim(v_customer_snapshot->>'full_name'), ''),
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
    trim(p_receipt_number), p_cashier_id, p_shift_id, v_customer_id,
    v_customer_snapshot, v_subtotal, p_discount_type, p_discount_input,
    v_discount, v_total, p_payment_method, nullif(trim(p_payment_reference), ''),
    coalesce(p_amount_paid, 0), v_change
  )
  returning id into v_sale_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid and is_active
    for update;
    v_is_service := v_product.item_type = 'service'
      or lower(trim(coalesce(v_product.category, ''))) in ('service', 'services');
    v_line_name := v_product.name;
    v_line_price := v_product.price;
    if v_is_service and v_item ? 'name' then
      if jsonb_typeof(v_item->'name') <> 'string' then
        raise exception 'Service descriptions must be text';
      end if;
      v_line_name := nullif(trim(v_item->>'name'), '');
      if v_line_name is null then
        raise exception 'Service description is required';
      end if;
    end if;
    if v_is_service and v_item ? 'price' then
      if jsonb_typeof(v_item->'price') <> 'number' then
        raise exception 'Service price must be a number';
      end if;
      v_line_price := (v_item->>'price')::numeric;
    end if;
    if v_line_price < 0 then
      raise exception 'Service price cannot be negative';
    end if;

    insert into public.sale_items (
      sale_id, product_id, product_name, barcode, serial_number,
      quantity, unit_price, unit_cost, tax_type, line_total
    )
    values (
      v_sale_id, v_product.id, v_line_name, v_product.barcode,
      v_product.serial_number, v_quantity, v_line_price, v_product.cost,
      v_product.tax_type, round(v_line_price * v_quantity, 2)
    )
    returning id into v_sale_item_id;

    if not v_is_service then
      update public.products
      set stock = stock - v_quantity, updated_at = now()
      where id = v_product.id;

      insert into public.inventory_movements (
        product_id, sale_item_id, changed_by, quantity_delta, movement_type, note
      )
      values (
        v_product.id, v_sale_item_id, p_cashier_id, -v_quantity, 'sale',
        'Sale ' || trim(p_receipt_number)
      );
    end if;
  end loop;

  return v_sale_id;
end;
$$;

create or replace function public.adjust_product_stock(
  p_product_id uuid,
  p_quantity_delta integer,
  p_note text,
  p_changed_by uuid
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
  if not exists (
    select 1 from public.profiles where id = p_changed_by and role = 'admin'
  ) then
    raise exception 'Administrator access required';
  end if;
  if p_quantity_delta = 0 then
    raise exception 'Stock adjustment cannot be zero';
  end if;

  v_movement_type := case when p_quantity_delta > 0 then 'restock' else 'adjustment' end;
  update public.products
  set stock = stock + p_quantity_delta, updated_at = now()
  where id = p_product_id and stock + p_quantity_delta >= 0
  returning stock into v_stock;

  if not found then
    raise exception 'Product not found or adjustment would make stock negative';
  end if;

  insert into public.inventory_movements (
    product_id, changed_by, quantity_delta, movement_type, note
  )
  values (
    p_product_id, p_changed_by, p_quantity_delta, v_movement_type, nullif(trim(p_note), '')
  );

  return v_stock;
end;
$$;

grant execute on function public.process_pos_sale(uuid, text, uuid, jsonb, jsonb, text, numeric, text, text, numeric) to anon, authenticated;
grant execute on function public.adjust_product_stock(uuid, integer, text, uuid) to anon, authenticated;
drop function if exists public.process_pos_sale(text, uuid, jsonb, jsonb, text, numeric, text, text, numeric);
drop function if exists public.adjust_product_stock(uuid, integer, text);

-- Seed sample accounts directly in public.profiles.
with seed_users (id, username, full_name, password, role) as (
  values
    ('11111111-1111-4111-8111-111111111101'::uuid, 'philyee', 'Philyee', 'Admin123', 'admin'),
    ('11111111-1111-4111-8111-111111111102'::uuid, 'jermain', 'Jermain', 'Jermain123', 'cashier'),
    ('11111111-1111-4111-8111-111111111103'::uuid, 'khen',    'Khen',    'Khen123',    'cashier'),
    ('11111111-1111-4111-8111-111111111104'::uuid, 'earl',    'Earl',    'Earl123',    'cashier')
)
insert into public.profiles (id, username, full_name, password, role)
select id, username, full_name, password, role
from seed_users
on conflict (username) do update
set
  full_name = excluded.full_name,
  password = excluded.password,
  role = excluded.role;

notify pgrst, 'reload schema';
