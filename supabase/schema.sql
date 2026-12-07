create extension if not exists pgcrypto;

-- Vendor business profile
create table if not exists public.vendors (
    id uuid primary key references auth.users(id) on delete cascade,
    owner_name text not null,
    business_name text not null,
    phone text,
    address text,
    upi_id text,
    created_at timestamptz not null default now()
);

-- Products
create table if not exists public.products (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    name text not null,
    unit text not null default 'packet',
    selling_price numeric(12,2) not null default 0 check (selling_price >= 0),
    current_stock numeric(12,2) not null default 0 check (current_stock >= 0),
    is_active boolean not null default true,
    created_at timestamptz not null default now()
);

-- Customers
create table if not exists public.customers (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    name text not null,
    phone text,
    billing_cycle text not null default 'daily'
        check (billing_cycle in ('daily', 'monthly')),
    created_at timestamptz not null default now()
);

-- Optional customer-specific overrides for a product's default selling price
create unique index if not exists idx_customers_id_vendor_unique
on public.customers(id, vendor_id);

create unique index if not exists idx_products_id_vendor_unique
on public.products(id, vendor_id);

create table if not exists public.customer_product_prices (
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    customer_id uuid not null,
    product_id uuid not null,
    price numeric(12,2) not null check (price >= 0),
    created_at timestamptz not null default now(),
    primary key (customer_id, product_id),
    foreign key (customer_id, vendor_id)
        references public.customers(id, vendor_id) on delete cascade,
    foreign key (product_id, vendor_id)
        references public.products(id, vendor_id) on delete cascade
);

-- Purchases
create table if not exists public.purchases (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    supplier_name text,
    purchase_date date not null default current_date,
    total_amount numeric(12,2) not null default 0,
    notes text,
    created_at timestamptz not null default now()
);

create table if not exists public.purchase_items (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    purchase_id uuid not null references public.purchases(id) on delete cascade,
    product_id uuid not null references public.products(id),
    quantity numeric(12,2) not null check (quantity > 0),
    unit_cost numeric(12,2) not null check (unit_cost >= 0),
    total_amount numeric(12,2) not null check (total_amount >= 0)
);

-- Sales
create table if not exists public.sales (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    customer_id uuid references public.customers(id),
    sale_date date not null default current_date,
    total_amount numeric(12,2) not null default 0,
    paid_amount numeric(12,2) not null default 0,
    payment_status text not null default 'unpaid'
        check (payment_status in ('unpaid', 'partial', 'paid')),
    created_at timestamptz not null default now()
);

create table if not exists public.sale_items (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    sale_id uuid not null references public.sales(id) on delete cascade,
    product_id uuid not null references public.products(id),
    quantity numeric(12,2) not null check (quantity > 0),
    unit_price numeric(12,2) not null check (unit_price >= 0),
    total_amount numeric(12,2) not null check (total_amount >= 0)
);

-- Payments
create table if not exists public.payments (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    sale_id uuid references public.sales(id),
    amount numeric(12,2) not null check (amount > 0),
    payment_method text not null default 'cash',
    paid_at timestamptz not null default now(),
    notes text
);

-- Expenses
create table if not exists public.expenses (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    category text,
    description text,
    amount numeric(12,2) not null check (amount > 0),
    expense_date date not null default current_date,
    created_at timestamptz not null default now()
);

alter table public.products
    add column if not exists cost_price numeric(12,2) not null default 0
    check (cost_price >= 0);

alter table public.customers
    add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

alter table public.sale_items
    add column if not exists unit_cost numeric(12,2)
    check (unit_cost >= 0);

-- Enable Row Level Security
alter table public.vendors enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.customer_product_prices enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;

-- Vendor can access only their own profile
drop policy if exists "vendor_profile_access" on public.vendors;

create policy "vendor_profile_access"
on public.vendors
for all
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Vendor can access only their own business records
do $$
declare
    table_name text;
begin
    foreach table_name in array array[
        'products',
        'customers',
        'customer_product_prices',
        'purchases',
        'purchase_items',
        'sales',
        'sale_items',
        'payments',
        'expenses'
    ]
    loop
        execute format(
            'drop policy if exists "vendor_records_access" on public.%I',
            table_name
        );

        execute format(
            'create policy "vendor_records_access"
             on public.%I
             for all
             to authenticated
             using (vendor_id = (select auth.uid()))
             with check (vendor_id = (select auth.uid()))',
            table_name
        );
    end loop;
end $$;

-- Grant access to authenticated application users
grant select, insert, update, delete
on public.vendors,
   public.products,
   public.customers,
   public.customer_product_prices,
   public.purchases,
   public.purchase_items,
   public.sales,
   public.sale_items,
   public.payments,
   public.expenses
to authenticated;

grant usage on schema public to authenticated;

create or replace function public.auth_phone_digits()
returns text
language sql
stable
set search_path = ''
as $$
    select regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '[^0-9]', '', 'g');
$$;

drop policy if exists "customer_records_access" on public.customers;
create policy "customer_records_access"
on public.customers
for select
to authenticated
using (
    auth_user_id = (select auth.uid())
    or (
        auth_user_id is null
        and
        (select public.auth_phone_digits()) <> ''
        and regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')
            = (select public.auth_phone_digits())
    )
);

drop policy if exists "customer_business_access" on public.vendors;
create policy "customer_business_access"
on public.vendors
for select
to authenticated
using (
    exists (
        select 1
        from public.customers c
        where c.vendor_id = vendors.id
          and (
              c.auth_user_id = (select auth.uid())
              or (
                  c.auth_user_id is null
                  and
                  (select public.auth_phone_digits()) <> ''
                  and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g')
                      = (select public.auth_phone_digits())
              )
          )
    )
);

drop policy if exists "customer_sales_access" on public.sales;
create policy "customer_sales_access"
on public.sales
for select
to authenticated
using (
    exists (
        select 1
        from public.customers c
        where c.id = sales.customer_id
          and (
              c.auth_user_id = (select auth.uid())
              or (
                  c.auth_user_id is null
                  and
                  (select public.auth_phone_digits()) <> ''
                  and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g')
                      = (select public.auth_phone_digits())
              )
          )
    )
);

drop policy if exists "customer_sale_items_access" on public.sale_items;
create policy "customer_sale_items_access"
on public.sale_items
for select
to authenticated
using (
    exists (
        select 1
        from public.sales s
        join public.customers c on c.id = s.customer_id
        where s.id = sale_items.sale_id
          and (
              c.auth_user_id = (select auth.uid())
              or (
                  c.auth_user_id is null
                  and
                  (select public.auth_phone_digits()) <> ''
                  and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g')
                      = (select public.auth_phone_digits())
              )
          )
    )
);

drop policy if exists "customer_products_access" on public.products;
create policy "customer_products_access"
on public.products
for select
to authenticated
using (
    exists (
        select 1
        from public.sale_items si
        join public.sales s on s.id = si.sale_id
        join public.customers c on c.id = s.customer_id
        where si.product_id = products.id
          and (
              c.auth_user_id = (select auth.uid())
              or (
                  c.auth_user_id is null
                  and
                  (select public.auth_phone_digits()) <> ''
                  and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g')
                      = (select public.auth_phone_digits())
              )
          )
    )
);

create or replace function public.claim_customer_records()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    claimed_count integer;
    phone_digits text := public.auth_phone_digits();
begin
    if auth.uid() is null or phone_digits = '' then
        raise exception 'A verified phone number is required';
    end if;

    update public.customers
    set auth_user_id = auth.uid()
    where regexp_replace(coalesce(customers.phone, ''), '[^0-9]', '', 'g') = phone_digits
      and (customers.auth_user_id is null or customers.auth_user_id = auth.uid());

    get diagnostics claimed_count = row_count;
    return claimed_count;
end;
$$;

create or replace function public.sync_verified_phone()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    phone_digits text := public.auth_phone_digits();
    verified_phone text;
begin
    if auth.uid() is null or phone_digits = '' then
        raise exception 'A verified phone number is required';
    end if;
    verified_phone := '+' || phone_digits;

    update public.vendors
    set phone = verified_phone
    where id = auth.uid();

    update public.customers
    set phone = verified_phone
    where auth_user_id = auth.uid();
end;
$$;

create or replace function public.record_purchase(
    p_purchase_date date,
    p_supplier_name text,
    p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_vendor_id uuid := auth.uid();
    purchase_id uuid;
    item record;
    product_row record;
    purchase_total numeric(12,2) := 0;
begin
    if v_vendor_id is null then
        raise exception 'Authentication is required';
    end if;
    if jsonb_typeof(p_items) is distinct from 'array'
       or jsonb_array_length(p_items) = 0 then
        raise exception 'At least one purchase item is required';
    end if;

    for item in
        select
            (payload.value ->> 'product_id')::uuid as product_id,
            sum((payload.value ->> 'quantity')::numeric) as quantity,
            sum(
                (payload.value ->> 'quantity')::numeric
                * (payload.value ->> 'unit_cost')::numeric
            ) as total_amount
        from jsonb_array_elements(p_items) as payload(value)
        group by (payload.value ->> 'product_id')::uuid
        order by (payload.value ->> 'product_id')::uuid
    loop
        if item.quantity <= 0 or item.total_amount < 0 then
            raise exception 'Purchase quantities must be positive and costs cannot be negative';
        end if;
        select current_stock, cost_price
        into product_row
        from public.products as p
        where p.id = item.product_id and p.vendor_id = v_vendor_id
        for update;
        if not found then
            raise exception 'A purchase item does not belong to this business';
        end if;
        purchase_total := purchase_total + item.total_amount;
    end loop;

    insert into public.purchases (
        vendor_id, purchase_date, supplier_name, total_amount
    )
    values (
        v_vendor_id, coalesce(p_purchase_date, current_date),
        nullif(trim(p_supplier_name), ''), purchase_total
    )
    returning id into purchase_id;

    for item in
        select
            (payload.value ->> 'product_id')::uuid as product_id,
            sum((payload.value ->> 'quantity')::numeric) as quantity,
            sum(
                (payload.value ->> 'quantity')::numeric
                * (payload.value ->> 'unit_cost')::numeric
            ) as total_amount
        from jsonb_array_elements(p_items) as payload(value)
        group by (payload.value ->> 'product_id')::uuid
        order by (payload.value ->> 'product_id')::uuid
    loop
        select current_stock, cost_price
        into product_row
        from public.products as p
        where p.id = item.product_id and p.vendor_id = v_vendor_id
        for update;

        insert into public.purchase_items (
            vendor_id, purchase_id, product_id, quantity, unit_cost, total_amount
        )
        values (
            v_vendor_id, purchase_id, item.product_id, item.quantity,
            item.total_amount / item.quantity, item.total_amount
        );

        update public.products
        set cost_price = case
                when current_stock + item.quantity = 0 then 0
                else (
                    current_stock * cost_price + item.total_amount
                ) / (current_stock + item.quantity)
            end,
            current_stock = current_stock + item.quantity
        where products.id = item.product_id and products.vendor_id = v_vendor_id;
    end loop;

    return purchase_id;
end;
$$;

create or replace function public.record_sale(
    p_customer_id uuid,
    p_sale_date date,
    p_items jsonb,
    p_paid boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_vendor_id uuid := auth.uid();
    sale_id uuid;
    item record;
    product_row record;
    sale_total numeric(12,2) := 0;
begin
    if v_vendor_id is null then
        raise exception 'Authentication is required';
    end if;
    if p_customer_id is null or not exists (
        select 1 from public.customers c
        where c.id = p_customer_id and c.vendor_id = v_vendor_id
    ) then
        raise exception 'Choose a customer belonging to this business';
    end if;
    if jsonb_typeof(p_items) is distinct from 'array'
       or jsonb_array_length(p_items) = 0 then
        raise exception 'At least one sale item is required';
    end if;

    for item in
        select
            (payload.value ->> 'product_id')::uuid as product_id,
            sum((payload.value ->> 'quantity')::numeric) as quantity
        from jsonb_array_elements(p_items) as payload(value)
        group by (payload.value ->> 'product_id')::uuid
        order by (payload.value ->> 'product_id')::uuid
    loop
        if item.quantity <= 0 then
            raise exception 'Sale quantities must be positive';
        end if;
        select
            p.current_stock,
            coalesce(customer_price.price, p.selling_price) as selling_price
        into product_row
        from public.products as p
        left join public.customer_product_prices as customer_price
            on customer_price.product_id = p.id
           and customer_price.customer_id = p_customer_id
           and customer_price.vendor_id = v_vendor_id
        where p.id = item.product_id and p.vendor_id = v_vendor_id
        for update of p;
        if not found then
            raise exception 'A sale item does not belong to this business';
        end if;
        if product_row.current_stock < item.quantity then
            raise exception 'Not enough stock for one or more sale items';
        end if;
        sale_total := sale_total + item.quantity * product_row.selling_price;
    end loop;

    insert into public.sales (
        vendor_id, customer_id, sale_date, total_amount, paid_amount, payment_status
    )
    values (
        v_vendor_id, p_customer_id, coalesce(p_sale_date, current_date),
        sale_total, case when p_paid then sale_total else 0 end,
        case when p_paid then 'paid' else 'unpaid' end
    )
    returning id into sale_id;

    for item in
        select
            (payload.value ->> 'product_id')::uuid as product_id,
            sum((payload.value ->> 'quantity')::numeric) as quantity
        from jsonb_array_elements(p_items) as payload(value)
        group by (payload.value ->> 'product_id')::uuid
        order by (payload.value ->> 'product_id')::uuid
    loop
        select
            p.current_stock,
            coalesce(customer_price.price, p.selling_price) as selling_price,
            p.cost_price
        into product_row
        from public.products as p
        left join public.customer_product_prices as customer_price
            on customer_price.product_id = p.id
           and customer_price.customer_id = p_customer_id
           and customer_price.vendor_id = v_vendor_id
        where p.id = item.product_id and p.vendor_id = v_vendor_id
        for update of p;

        insert into public.sale_items (
            vendor_id, sale_id, product_id, quantity, unit_price,
            unit_cost, total_amount
        )
        values (
            v_vendor_id, sale_id, item.product_id, item.quantity,
            product_row.selling_price, product_row.cost_price,
            item.quantity * product_row.selling_price
        );

        update public.products
        set current_stock = current_stock - item.quantity
        where products.id = item.product_id and products.vendor_id = v_vendor_id;
    end loop;

    if p_paid and sale_total > 0 then
        insert into public.payments (
            vendor_id, sale_id, amount, payment_method, notes
        )
        values (
            v_vendor_id, sale_id, sale_total, 'manual',
            'Vendor recorded payment as received'
        );
    end if;

    return sale_id;
end;
$$;

create or replace function public.confirm_sale_paid(p_sale_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    sale_row record;
begin
    if auth.uid() is null then
        raise exception 'Authentication is required';
    end if;

    select id, total_amount, paid_amount
    into sale_row
    from public.sales
    where id = p_sale_id
      and vendor_id = auth.uid()
      and payment_status <> 'paid'
    for update;

    if not found then
        raise exception 'Unpaid bill not found for this business';
    end if;

    if sale_row.total_amount > sale_row.paid_amount then
        insert into public.payments (
            vendor_id, sale_id, amount, payment_method, notes
        )
        values (
            auth.uid(), p_sale_id,
            sale_row.total_amount - sale_row.paid_amount,
            'manual', 'Vendor recorded payment as received'
        );
    end if;

    update public.sales
    set paid_amount = total_amount, payment_status = 'paid'
    where id = p_sale_id and vendor_id = auth.uid();
end;
$$;

revoke all on function public.claim_customer_records() from public;
revoke all on function public.sync_verified_phone() from public;
revoke all on function public.auth_phone_digits() from public;
revoke all on function public.record_purchase(date, text, jsonb) from public;
revoke all on function public.record_sale(uuid, date, jsonb, boolean) from public;
revoke all on function public.confirm_sale_paid(uuid) from public;

grant execute on function public.claim_customer_records() to authenticated;
grant execute on function public.sync_verified_phone() to authenticated;
grant execute on function public.auth_phone_digits() to authenticated;
grant execute on function public.record_purchase(date, text, jsonb) to authenticated;
grant execute on function public.record_sale(uuid, date, jsonb, boolean) to authenticated;
grant execute on function public.confirm_sale_paid(uuid) to authenticated;

-- Helpful indexes
create index if not exists idx_customers_auth_user
on public.customers(auth_user_id);

create index if not exists idx_products_vendor
on public.products(vendor_id);

create index if not exists idx_customers_vendor
on public.customers(vendor_id);

create index if not exists idx_customer_product_prices_vendor
on public.customer_product_prices(vendor_id, customer_id, product_id);

create index if not exists idx_sales_vendor_date
on public.sales(vendor_id, sale_date);

create index if not exists idx_purchases_vendor_date
on public.purchases(vendor_id, purchase_date);

notify pgrst, 'reload schema';