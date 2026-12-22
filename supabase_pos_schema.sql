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
  warranty text,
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
  cashier_name text not null,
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
  cashier_name text not null,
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

create sequence if not exists public.sale_receipt_number_seq;

begin;
lock table public.sales in access exclusive mode;

-- Renumber existing sales from the oldest transaction to the newest.
-- Temporary values prevent unique-key conflicts while updating receipt numbers.
update public.sales
set receipt_number = '__TMP__' || gen_random_uuid()::text;

with ordered_sales as (
  select
    id,
    row_number() over (
      order by sold_at asc, created_at asc, id asc
    ) as sequence_number
  from public.sales
)
update public.sales as sales
set receipt_number =
  'S' || lpad(ordered_sales.sequence_number::text, 6, '0')
from ordered_sales
where sales.id = ordered_sales.id;

select setval(
  'public.sale_receipt_number_seq',
  greatest(
    (select last_value from public.sale_receipt_number_seq),
    (select coalesce(
      max(substring(receipt_number from '^S([0-9]+)$')::bigint),
      0
    ) from public.sales),
    1
  ),
  (select count(*) > 0 from public.sales)
    or (select is_called from public.sale_receipt_number_seq)
);
commit;

alter table public.shifts add column if not exists cashier_name text;
update public.shifts as shifts
set cashier_name = profiles.full_name
from public.profiles as profiles
where shifts.cashier_id = profiles.id and shifts.cashier_name is null;
alter table public.shifts alter column cashier_name set not null;

alter table public.sales add column if not exists cashier_name text;
update public.sales as sales
set cashier_name = profiles.full_name
from public.profiles as profiles
where sales.cashier_id = profiles.id and sales.cashier_name is null;
alter table public.sales alter column cashier_name set not null;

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
  warranty text,
  line_number integer not null default 0,
  line_total numeric(12,2) not null
);

alter table public.products add column if not exists warranty text;
alter table public.sale_items add column if not exists warranty text;
alter table public.sale_items add column if not exists line_number integer;
with ranked_items as (
  select id, row_number() over (partition by sale_id order by id)::integer - 1 as position
  from public.sale_items
)
update public.sale_items as items
set line_number = ranked_items.position
from ranked_items
where items.id = ranked_items.id and items.line_number is null;
alter table public.sale_items alter column line_number set default 0;
alter table public.sale_items alter column line_number set not null;

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  reference_number text unique not null,
  category text not null,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  incurred_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  created_by_name text,
  edited_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.expenses add column if not exists reference_number text;
update public.expenses set reference_number = id::text where reference_number is null;
alter table public.expenses alter column reference_number set not null;
alter table public.expenses add column if not exists created_by_name text;
update public.expenses as expenses
set created_by_name = profiles.full_name
from public.profiles as profiles
where expenses.created_by = profiles.id and expenses.created_by_name is null;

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

-- Keeps UI-only settings, backups, and details not represented by company_settings.
create table if not exists public.pos_app_settings (
  id integer primary key default 1 check (id = 1),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.pos_voids (
  sale_id uuid primary key references public.sales(id) on delete cascade,
  voided_at timestamptz not null default now(),
  voided_by text not null,
  approved_by text not null,
  reason text not null,
  shift_id uuid references public.shifts(id)
);

create table if not exists public.pos_returns (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  return_number text unique not null,
  returned_at timestamptz not null default now(),
  returned_by text not null,
  approved_by text not null,
  reason text not null,
  restock boolean not null default true,
  payment_method text not null check (payment_method in ('Cash', 'GCash', 'Bank Transfer', 'Credit')),
  shift_id uuid references public.shifts(id),
  amount numeric(12,2) not null check (amount >= 0)
);

create table if not exists public.pos_return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.pos_returns(id) on delete cascade,
  sale_item_id uuid references public.sale_items(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0)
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
alter table public.pos_app_settings disable row level security;
alter table public.pos_voids disable row level security;
alter table public.pos_returns disable row level security;
alter table public.pos_return_items disable row level security;

create index if not exists sales_sold_at_idx on public.sales (sold_at);
create index if not exists sales_cashier_sold_at_idx on public.sales (cashier_id, sold_at);
create index if not exists sale_items_sale_id_idx on public.sale_items (sale_id);
create index if not exists expenses_incurred_at_idx on public.expenses (incurred_at);
create index if not exists inventory_movements_product_id_idx
  on public.inventory_movements (product_id, created_at);
create index if not exists pos_returns_sale_id_idx on public.pos_returns (sale_id, returned_at);
create index if not exists pos_return_items_return_id_idx on public.pos_return_items (return_id);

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
  v_line_number integer := 0;
  v_cashier_name text;
  v_receipt_number text;
begin
  if p_cashier_id is null or not exists (
    select 1 from public.profiles where id = p_cashier_id
  ) then
    raise exception 'A valid cashier profile is required';
  end if;
  select full_name into v_cashier_name from public.profiles where id = p_cashier_id;
  if p_receipt_number is null or length(trim(p_receipt_number)) = 0 then
    raise exception 'Receipt number is required';
  end if;
  v_receipt_number := 'S' || lpad(nextval('public.sale_receipt_number_seq')::text, 6, '0');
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
    receipt_number, cashier_id, cashier_name, shift_id, customer_id, customer_snapshot,
    subtotal, discount_type, discount_input, discount_amount, total,
    payment_method, payment_reference, amount_paid, change_amount
  )
  values (
    v_receipt_number, p_cashier_id, v_cashier_name, p_shift_id, v_customer_id,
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
      quantity, unit_price, unit_cost, tax_type, warranty, line_number, line_total
    )
    values (
      v_sale_id, v_product.id, v_line_name, v_product.barcode,
      v_product.serial_number, v_quantity, v_line_price, v_product.cost,
      v_product.tax_type, v_product.warranty, v_line_number, round(v_line_price * v_quantity, 2)
    )
    returning id into v_sale_item_id;
    v_line_number := v_line_number + 1;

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

create or replace function public.process_pos_void(
  p_sale_id uuid,
  p_voided_by text,
  p_approved_by uuid,
  p_reason text,
  p_shift_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sale public.sales%rowtype;
  v_item public.sale_items%rowtype;
  v_product public.products%rowtype;
begin
  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sale not found';
  end if;
  if exists (select 1 from public.pos_voids where sale_id = p_sale_id) then
    raise exception 'Sale is already voided';
  end if;
  if exists (select 1 from public.pos_returns where sale_id = p_sale_id) then
    raise exception 'A sale with returns cannot be voided';
  end if;
  if not exists (select 1 from public.profiles where id = p_approved_by and role = 'admin') then
    raise exception 'Administrator approval is required';
  end if;
  if not exists (select 1 from public.profiles where id = v_sale.cashier_id) then
    raise exception 'Sale cashier profile not found';
  end if;

  for v_item in select * from public.sale_items where sale_id = p_sale_id
  loop
    if v_item.product_id is null then
      continue;
    end if;
    select * into v_product from public.products where id = v_item.product_id for update;
    if found and v_product.item_type <> 'service'
      and lower(trim(coalesce(v_product.category, ''))) not in ('service', 'services') then
      update public.products
      set stock = stock + v_item.quantity, updated_at = now()
      where id = v_product.id;
      insert into public.inventory_movements (
        product_id, sale_item_id, changed_by, quantity_delta, movement_type, note
      )
      values (
        v_product.id, v_item.id, p_approved_by, v_item.quantity, 'return',
        'Void sale ' || v_sale.receipt_number
      );
    end if;
  end loop;

  insert into public.pos_voids (sale_id, voided_by, approved_by, reason, shift_id)
  select p_sale_id, p_voided_by, profile.full_name, p_reason, p_shift_id
  from public.profiles as profile where profile.id = p_approved_by;
end;
$$;

create or replace function public.process_pos_return(
  p_sale_id uuid,
  p_return_number text,
  p_returned_by text,
  p_approved_by uuid,
  p_reason text,
  p_restock boolean,
  p_shift_id uuid,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sale public.sales%rowtype;
  v_sale_item public.sale_items%rowtype;
  v_product public.products%rowtype;
  v_return_id uuid;
  v_entry jsonb;
  v_quantity integer;
  v_already_returned integer;
  v_subtotal numeric(12,2) := 0;
  v_amount numeric(12,2);
begin
  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sale not found';
  end if;
  if exists (select 1 from public.pos_voids where sale_id = p_sale_id) then
    raise exception 'A voided sale cannot be returned';
  end if;
  if not exists (select 1 from public.profiles where id = p_approved_by and role = 'admin') then
    raise exception 'Administrator approval is required';
  end if;
  if p_return_number is null or length(trim(p_return_number)) = 0 then
    raise exception 'Return number is required';
  end if;
  if coalesce(jsonb_typeof(p_items), '') <> 'array' then
    raise exception 'A return must contain at least one item';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'A return must contain at least one item';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as entry(value)
    group by entry.value->>'sale_item_id' having count(*) > 1
  ) then
    raise exception 'A sale item may only appear once in a return';
  end if;

  for v_entry in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_entry->>'quantity')::integer;
    if v_quantity is null or v_quantity < 1 then
      raise exception 'Return quantities must be positive whole numbers';
    end if;
    select * into v_sale_item
    from public.sale_items
    where id = (v_entry->>'sale_item_id')::uuid and sale_id = p_sale_id;
    if not found then
      raise exception 'A selected sale item was not found';
    end if;
    select coalesce(sum(return_item.quantity), 0)::integer into v_already_returned
    from public.pos_return_items as return_item
    join public.pos_returns as prior_return on prior_return.id = return_item.return_id
    where prior_return.sale_id = p_sale_id and return_item.sale_item_id = v_sale_item.id;
    if v_already_returned + v_quantity > v_sale_item.quantity then
      raise exception 'Return quantity is more than what was sold: %', v_sale_item.product_name;
    end if;
    v_subtotal := v_subtotal + round(v_sale_item.unit_price * v_quantity, 2);
  end loop;

  v_amount := case when v_sale.subtotal = 0 then 0
    else round(v_subtotal * v_sale.total / v_sale.subtotal, 2) end;
  insert into public.pos_returns (
    sale_id, return_number, returned_by, approved_by, reason, restock,
    payment_method, shift_id, amount
  )
  select p_sale_id, trim(p_return_number), p_returned_by, profile.full_name, p_reason, p_restock,
    v_sale.payment_method, p_shift_id, v_amount
  from public.profiles as profile where profile.id = p_approved_by
  returning id into v_return_id;

  for v_entry in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_entry->>'quantity')::integer;
    select * into v_sale_item
    from public.sale_items
    where id = (v_entry->>'sale_item_id')::uuid and sale_id = p_sale_id;
    insert into public.pos_return_items (
      return_id, sale_item_id, product_id, product_name, quantity, unit_price, line_total
    )
    values (
      v_return_id, v_sale_item.id, v_sale_item.product_id, v_sale_item.product_name,
      v_quantity, v_sale_item.unit_price, round(v_sale_item.unit_price * v_quantity, 2)
    );
    if p_restock and v_sale_item.product_id is not null then
      select * into v_product from public.products where id = v_sale_item.product_id for update;
      if found and v_product.item_type <> 'service'
        and lower(trim(coalesce(v_product.category, ''))) not in ('service', 'services') then
        update public.products
        set stock = stock + v_quantity, updated_at = now()
        where id = v_product.id;
        insert into public.inventory_movements (
          product_id, sale_item_id, changed_by, quantity_delta, movement_type, note
        )
        values (
          v_product.id, v_sale_item.id, p_approved_by, v_quantity, 'return',
          'Return ' || trim(p_return_number)
        );
      end if;
    end if;
  end loop;
  return v_return_id;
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
grant execute on function public.process_pos_void(uuid, text, uuid, text, uuid) to anon, authenticated;
grant execute on function public.process_pos_return(uuid, text, text, uuid, text, boolean, uuid, jsonb) to anon, authenticated;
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
