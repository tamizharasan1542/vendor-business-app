create extension if not exists pgcrypto;

-- Vendor business profile
create table if not exists public.vendors (
    id uuid primary key references auth.users(id) on delete cascade,
    owner_user_id uuid references auth.users(id) on delete cascade,
    owner_name text not null,
    business_name text not null,
    phone text,
    address text,
    upi_id text,
    bank_account_name text,
    bank_account_number text,
    bank_ifsc text,
    created_at timestamptz not null default now()
);

alter table public.vendors
    add column if not exists bank_account_name text,
    add column if not exists bank_account_number text,
    add column if not exists bank_ifsc text;

-- A vendor row is a business workspace; its ID remains stable during migration.
alter table public.vendors
    add column if not exists owner_user_id uuid references auth.users(id) on delete cascade;

update public.vendors
set owner_user_id = id
where owner_user_id is null;

alter table public.vendors
    alter column owner_user_id set not null,
    alter column id set default gen_random_uuid();

alter table public.vendors
    drop constraint if exists vendors_id_fkey;

create table if not exists public.business_members (
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    role text not null check (role in ('owner', 'staff')),
    phone text,
    created_at timestamptz not null default now(),
    primary key (vendor_id, user_id)
);

insert into public.business_members (vendor_id, user_id, role, phone)
select id, owner_user_id, 'owner', phone
from public.vendors
on conflict (vendor_id, user_id) do update
set role = 'owner';

create table if not exists public.business_invitations (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    phone_digits text not null,
    invited_by uuid not null references auth.users(id) on delete cascade,
    accepted_by uuid references auth.users(id) on delete set null,
    accepted_at timestamptz,
    created_at timestamptz not null default now()
);

create unique index if not exists idx_business_invitation_pending_phone
on public.business_invitations(vendor_id, phone_digits)
where accepted_at is null;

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

create table if not exists public.customer_locations (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    customer_id uuid not null,
    label text not null,
    address text not null,
    latitude double precision not null check (latitude between -90 and 90),
    longitude double precision not null check (longitude between -180 and 180),
    created_at timestamptz not null default now(),
    foreign key (customer_id, vendor_id)
        references public.customers(id, vendor_id) on delete cascade,
    unique (id, customer_id, vendor_id)
);

create table if not exists public.customer_orders (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    customer_id uuid not null,
    location_id uuid not null,
    schedule_id uuid,
    scheduled_for date not null,
    location_label text not null,
    location_address text not null,
    latitude double precision not null check (latitude between -90 and 90),
    longitude double precision not null check (longitude between -180 and 180),
    status text not null default 'pending'
        check (status in ('pending', 'accepted', 'completed', 'cancelled')),
    created_at timestamptz not null default now(),
    foreign key (customer_id, vendor_id)
        references public.customers(id, vendor_id) on delete cascade,
    foreign key (location_id, customer_id, vendor_id)
        references public.customer_locations(id, customer_id, vendor_id),
    unique (id, vendor_id),
    unique (schedule_id, scheduled_for)
);

create table if not exists public.customer_order_items (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    order_id uuid not null,
    product_id uuid not null,
    quantity numeric(12,2) not null check (quantity > 0),
    unit_price numeric(12,2) not null check (unit_price >= 0),
    total_amount numeric(12,2) not null check (total_amount >= 0),
    foreign key (order_id, vendor_id)
        references public.customer_orders(id, vendor_id) on delete cascade,
    foreign key (product_id, vendor_id)
        references public.products(id, vendor_id)
);

create table if not exists public.customer_order_schedules (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    customer_id uuid not null,
    location_id uuid not null,
    starts_on date not null,
    active boolean not null default true,
    created_at timestamptz not null default now(),
    foreign key (customer_id, vendor_id)
        references public.customers(id, vendor_id) on delete cascade,
    foreign key (location_id, customer_id, vendor_id)
        references public.customer_locations(id, customer_id, vendor_id),
    unique (id, vendor_id)
);

create table if not exists public.customer_order_schedule_items (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    schedule_id uuid not null,
    product_id uuid not null,
    quantity numeric(12,2) not null check (quantity > 0),
    unit_price numeric(12,2) not null check (unit_price >= 0),
    foreign key (schedule_id, vendor_id)
        references public.customer_order_schedules(id, vendor_id) on delete cascade,
    foreign key (product_id, vendor_id)
        references public.products(id, vendor_id)
);

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'customer_orders_schedule_id_fkey'
          and conrelid = 'public.customer_orders'::regclass
    ) then
        alter table public.customer_orders
            add constraint customer_orders_schedule_id_fkey
            foreign key (schedule_id)
            references public.customer_order_schedules(id)
            on delete set null;
    end if;
end $$;

create table if not exists public.vendor_razorpay_credentials (
    vendor_id uuid primary key references public.vendors(id) on delete cascade,
    key_id text not null,
    encrypted_key_secret text not null,
    encrypted_webhook_secret text not null,
    updated_at timestamptz not null default now()
);

create table if not exists public.razorpay_payment_intents (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    customer_ids uuid[] not null,
    sale_ids uuid[] not null,
    amount_paise bigint not null check (amount_paise > 0),
    razorpay_order_id text unique,
    razorpay_payment_id text unique,
    status text not null default 'created'
        check (status in ('created', 'captured', 'failed')),
    created_at timestamptz not null default now(),
    captured_at timestamptz
);

alter table public.payments
    add column if not exists provider_payment_id text;

create unique index if not exists idx_payments_provider_payment_id
on public.payments(provider_payment_id)
where provider_payment_id is not null;

alter table public.products
    add column if not exists cost_price numeric(12,2) not null default 0
    check (cost_price >= 0);

alter table public.customers
    add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

alter table public.sale_items
    add column if not exists unit_cost numeric(12,2)
    check (unit_cost >= 0);

create or replace function public.has_business_access(p_vendor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.business_members as member
        where member.vendor_id = p_vendor_id
          and member.user_id = (select auth.uid())
          and member.role in ('owner', 'staff')
    );
$$;

create or replace function public.is_business_owner(p_vendor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.business_members as member
        where member.vendor_id = p_vendor_id
          and member.user_id = (select auth.uid())
          and member.role = 'owner'
    );
$$;

-- Enable Row Level Security
alter table public.vendors enable row level security;
alter table public.business_members enable row level security;
alter table public.business_invitations enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.customer_product_prices enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.customer_locations enable row level security;
alter table public.customer_orders enable row level security;
alter table public.customer_order_items enable row level security;
alter table public.customer_order_schedules enable row level security;
alter table public.customer_order_schedule_items enable row level security;
alter table public.vendor_razorpay_credentials enable row level security;
alter table public.razorpay_payment_intents enable row level security;

-- Business profile access
drop policy if exists "vendor_profile_access" on public.vendors;
drop policy if exists "business_profile_read" on public.vendors;
drop policy if exists "business_profile_update" on public.vendors;

create policy "business_profile_read"
on public.vendors
for select
to authenticated
using (public.has_business_access(id));

drop policy if exists "customer_business_profile_read" on public.vendors;
create policy "customer_business_profile_read"
on public.vendors
for select
to authenticated
using (
    exists (
        select 1
        from public.customers c
        where c.vendor_id = vendors.id
          and c.auth_user_id = (select auth.uid())
    )
);

create policy "business_profile_update"
on public.vendors
for update
to authenticated
using (public.is_business_owner(id))
with check (public.is_business_owner(id));

drop policy if exists "business_members_read" on public.business_members;
create policy "business_members_read"
on public.business_members
for select
to authenticated
using (
    user_id = (select auth.uid())
    or public.is_business_owner(vendor_id)
);

drop policy if exists "business_members_remove_staff" on public.business_members;
create policy "business_members_remove_staff"
on public.business_members
for delete
to authenticated
using (public.is_business_owner(vendor_id) and role = 'staff');

drop policy if exists "business_invitations_read" on public.business_invitations;
create policy "business_invitations_read"
on public.business_invitations
for select
to authenticated
using (public.is_business_owner(vendor_id));

drop policy if exists "business_invitations_delete" on public.business_invitations;
create policy "business_invitations_delete"
on public.business_invitations
for delete
to authenticated
using (public.is_business_owner(vendor_id));

-- Owners and invited staff can access records only for businesses they belong to.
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
        'expenses',
        'customer_locations',
        'customer_orders',
        'customer_order_items',
        'customer_order_schedules',
        'customer_order_schedule_items'
    ]
    loop
        execute format(
            'drop policy if exists "vendor_records_access" on public.%I',
            table_name
        );
        execute format(
            'drop policy if exists "business_records_access" on public.%I',
            table_name
        );

        execute format(
            'create policy "business_records_access"
             on public.%I
             for all
             to authenticated
             using (public.has_business_access(vendor_id))
             with check (public.has_business_access(vendor_id))',
            table_name
        );
    end loop;
end $$;

-- Grant access to authenticated application users
revoke insert, update, delete on public.vendors from authenticated;
grant select on public.vendors to authenticated;
grant update (owner_name, business_name, phone, address, upi_id)
on public.vendors to authenticated;
grant update (bank_account_name, bank_account_number, bank_ifsc)
on public.vendors to authenticated;

grant select, insert, update, delete
on public.products,
   public.customers,
   public.customer_product_prices,
   public.purchases,
   public.purchase_items,
   public.sales,
   public.sale_items,
   public.payments,
   public.expenses,
   public.customer_locations,
   public.customer_orders,
   public.customer_order_items,
   public.customer_order_schedules,
   public.customer_order_schedule_items
to authenticated;

revoke all on public.vendor_razorpay_credentials,
    public.razorpay_payment_intents from anon, authenticated;

grant select, delete on public.business_members to authenticated;
grant select, delete on public.business_invitations to authenticated;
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

drop policy if exists "customer_order_products_access" on public.products;
create policy "customer_order_products_access"
on public.products
for select
to authenticated
using (
    exists (
        select 1
        from public.customers c
        where c.vendor_id = products.vendor_id
          and c.auth_user_id = (select auth.uid())
    )
);

drop policy if exists "customer_product_prices_read" on public.customer_product_prices;
create policy "customer_product_prices_read"
on public.customer_product_prices
for select
to authenticated
using (
    exists (
        select 1
        from public.customers c
        where c.id = customer_product_prices.customer_id
          and c.vendor_id = customer_product_prices.vendor_id
          and c.auth_user_id = (select auth.uid())
    )
);

drop policy if exists "customer_locations_access" on public.customer_locations;
create policy "customer_locations_access"
on public.customer_locations
for all
to authenticated
using (
    exists (
        select 1
        from public.customers c
        where c.id = customer_locations.customer_id
          and c.vendor_id = customer_locations.vendor_id
          and c.auth_user_id = (select auth.uid())
    )
)
with check (
    exists (
        select 1
        from public.customers c
        where c.id = customer_locations.customer_id
          and c.vendor_id = customer_locations.vendor_id
          and c.auth_user_id = (select auth.uid())
    )
);

drop policy if exists "customer_orders_read" on public.customer_orders;
create policy "customer_orders_read"
on public.customer_orders
for select
to authenticated
using (
    exists (
        select 1
        from public.customers c
        where c.id = customer_orders.customer_id
          and c.vendor_id = customer_orders.vendor_id
          and c.auth_user_id = (select auth.uid())
    )
);

drop policy if exists "customer_order_items_read" on public.customer_order_items;
create policy "customer_order_items_read"
on public.customer_order_items
for select
to authenticated
using (
    exists (
        select 1
        from public.customer_orders o
        join public.customers c on c.id = o.customer_id
        where o.id = customer_order_items.order_id
          and c.auth_user_id = (select auth.uid())
    )
);

drop policy if exists "customer_order_schedules_read" on public.customer_order_schedules;
create policy "customer_order_schedules_read"
on public.customer_order_schedules
for select
to authenticated
using (
    exists (
        select 1
        from public.customers c
        where c.id = customer_order_schedules.customer_id
          and c.vendor_id = customer_order_schedules.vendor_id
          and c.auth_user_id = (select auth.uid())
    )
);

drop policy if exists "customer_order_schedule_items_read" on public.customer_order_schedule_items;
create policy "customer_order_schedule_items_read"
on public.customer_order_schedule_items
for select
to authenticated
using (
    exists (
        select 1
        from public.customer_order_schedules s
        join public.customers c on c.id = s.customer_id
        where s.id = customer_order_schedule_items.schedule_id
          and c.auth_user_id = (select auth.uid())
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
    where owner_user_id = auth.uid();

    update public.business_members
    set phone = verified_phone
    where user_id = auth.uid();

    update public.customers
    set phone = verified_phone
    where auth_user_id = auth.uid();
end;
$$;

create or replace function public.create_business(
    p_owner_name text,
    p_business_name text,
    p_phone text,
    p_address text default null,
    p_upi_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    business_id uuid;
    owner_phone text;
begin
    if auth.uid() is null then
        raise exception 'Authentication is required';
    end if;
    if nullif(trim(p_owner_name), '') is null
       or nullif(trim(p_business_name), '') is null then
        raise exception 'Owner and business names are required';
    end if;
    owner_phone := nullif(trim(p_phone), '');

    insert into public.vendors (
        owner_user_id, owner_name, business_name, phone, address, upi_id
    )
    values (
        auth.uid(), trim(p_owner_name), trim(p_business_name), owner_phone,
        nullif(trim(p_address), ''), nullif(trim(p_upi_id), '')
    )
    returning id into business_id;

    insert into public.business_members (vendor_id, user_id, role, phone)
    values (business_id, auth.uid(), 'owner', owner_phone);

    return business_id;
end;
$$;

create or replace function public.accept_business_invitations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_phone_digits text := public.auth_phone_digits();
    invite_row record;
    accepted_count integer := 0;
begin
    if auth.uid() is null or v_phone_digits = '' then
        raise exception 'A verified phone number is required';
    end if;

    for invite_row in
        select id, vendor_id
        from public.business_invitations
        where business_invitations.phone_digits = v_phone_digits
          and accepted_at is null
        for update
    loop
        insert into public.business_members (vendor_id, user_id, role, phone)
        values (invite_row.vendor_id, auth.uid(), 'staff', '+' || v_phone_digits)
        on conflict (vendor_id, user_id) do nothing;

        update public.business_invitations
        set accepted_by = auth.uid(), accepted_at = now()
        where id = invite_row.id;
        accepted_count := accepted_count + 1;
    end loop;

    return accepted_count;
end;
$$;

create or replace function public.invite_business_staff(
    p_vendor_id uuid,
    p_phone text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_phone_digits text;
    invitation_id uuid;
begin
    if auth.uid() is null or not public.is_business_owner(p_vendor_id) then
        raise exception 'Only a business owner can invite staff';
    end if;
    if p_phone !~ '^\+[1-9][0-9]{7,14}$' then
        raise exception 'Enter a phone number in international format';
    end if;

    v_phone_digits := regexp_replace(p_phone, '[^0-9]', '', 'g');
    if v_phone_digits = public.auth_phone_digits() then
        raise exception 'You already own this business';
    end if;
    if exists (
        select 1
        from public.business_members as member
        where member.vendor_id = p_vendor_id
          and member.phone is not null
          and regexp_replace(member.phone, '[^0-9]', '', 'g') = v_phone_digits
    ) then
        raise exception 'This phone number already has business access';
    end if;

    insert into public.business_invitations (vendor_id, phone_digits, invited_by)
    values (p_vendor_id, v_phone_digits, auth.uid())
    on conflict (vendor_id, phone_digits) where accepted_at is null
    do update set invited_by = auth.uid(), created_at = now()
    returning id into invitation_id;

    return invitation_id;
end;
$$;

create or replace function public.revoke_business_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.business_invitations
    where id = p_invitation_id
      and public.is_business_owner(vendor_id)
      and accepted_at is null;
end;
$$;

create or replace function public.remove_business_staff(
    p_vendor_id uuid,
    p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.is_business_owner(p_vendor_id) then
        raise exception 'Only a business owner can remove staff';
    end if;

    delete from public.business_members
    where vendor_id = p_vendor_id
      and user_id = p_user_id
      and role = 'staff';
end;
$$;

drop function if exists public.record_purchase(date, text, jsonb);
drop function if exists public.record_purchase(date, text, jsonb, uuid);

create or replace function public.record_purchase(
    p_purchase_date date,
    p_supplier_name text,
    p_items jsonb,
    p_vendor_id uuid default auth.uid()
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_vendor_id uuid := p_vendor_id;
    purchase_id uuid;
    item record;
    product_row record;
    purchase_total numeric(12,2) := 0;
begin
    if auth.uid() is null or v_vendor_id is null
       or not public.has_business_access(v_vendor_id) then
        raise exception 'You do not have access to this business';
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

drop function if exists public.record_sale(uuid, date, jsonb, boolean);
drop function if exists public.record_sale(uuid, date, jsonb, boolean, uuid);

create or replace function public.record_sale(
    p_customer_id uuid,
    p_sale_date date,
    p_items jsonb,
    p_paid boolean default false,
    p_vendor_id uuid default auth.uid()
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_vendor_id uuid := p_vendor_id;
    sale_id uuid;
    item record;
    product_row record;
    sale_total numeric(12,2) := 0;
begin
    if auth.uid() is null or v_vendor_id is null
       or not public.has_business_access(v_vendor_id) then
        raise exception 'You do not have access to this business';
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

    select id, vendor_id, total_amount, paid_amount
    into sale_row
    from public.sales
    where id = p_sale_id
      and public.has_business_access(vendor_id)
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
            sale_row.vendor_id, p_sale_id,
            sale_row.total_amount - sale_row.paid_amount,
            'manual', 'Vendor recorded payment as received'
        );
    end if;

    update public.sales
    set paid_amount = total_amount, payment_status = 'paid'
    where id = p_sale_id and vendor_id = sale_row.vendor_id;
end;
$$;

create or replace function public.place_customer_order(
    p_vendor_id uuid,
    p_location_id uuid,
    p_scheduled_for date,
    p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_customer_id uuid;
    v_order_id uuid;
    item record;
    product_row record;
begin
    select c.id into v_customer_id
    from public.customers c
    where c.vendor_id = p_vendor_id
      and c.auth_user_id = auth.uid()
    limit 1;
    if auth.uid() is null or v_customer_id is null then
        raise exception 'A linked customer account is required to place an order';
    end if;
    if p_scheduled_for < (now() at time zone 'Asia/Kolkata')::date + 1 then
        raise exception 'Orders must be placed at least one day in advance';
    end if;
    if not exists (
        select 1 from public.customer_locations l
        where l.id = p_location_id
          and l.vendor_id = p_vendor_id
          and l.customer_id = v_customer_id
    ) then
        raise exception 'Choose one of your saved delivery locations';
    end if;
    if jsonb_typeof(p_items) is distinct from 'array'
       or jsonb_array_length(p_items) = 0 then
        raise exception 'At least one product is required';
    end if;

    insert into public.customer_orders (
        vendor_id, customer_id, location_id, scheduled_for,
        location_label, location_address, latitude, longitude
    )
    select p_vendor_id, v_customer_id, l.id, p_scheduled_for,
           l.label, l.address, l.latitude, l.longitude
    from public.customer_locations l
    where l.id = p_location_id
    returning id into v_order_id;

    for item in
        select
            (payload.value ->> 'product_id')::uuid as product_id,
            sum((payload.value ->> 'quantity')::numeric) as quantity
        from jsonb_array_elements(p_items) as payload(value)
        group by (payload.value ->> 'product_id')::uuid
        order by (payload.value ->> 'product_id')::uuid
    loop
        if item.quantity <= 0 then
            raise exception 'Order quantities must be positive';
        end if;
        select
            p.is_active,
            coalesce(customer_price.price, p.selling_price) as selling_price
        into product_row
        from public.products p
        left join public.customer_product_prices customer_price
            on customer_price.product_id = p.id
           and customer_price.customer_id = v_customer_id
           and customer_price.vendor_id = p_vendor_id
        where p.id = item.product_id and p.vendor_id = p_vendor_id;
        if not found or not product_row.is_active then
            raise exception 'An order item is unavailable from this business';
        end if;

        insert into public.customer_order_items (
            vendor_id, order_id, product_id, quantity, unit_price, total_amount
        )
        values (
            p_vendor_id, v_order_id, item.product_id, item.quantity,
            product_row.selling_price, item.quantity * product_row.selling_price
        );
    end loop;

    return v_order_id;
end;
$$;

create or replace function public.create_customer_order_schedule(
    p_vendor_id uuid,
    p_location_id uuid,
    p_starts_on date,
    p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_customer_id uuid;
    v_schedule_id uuid;
    item record;
    product_row record;
begin
    select c.id into v_customer_id
    from public.customers c
    where c.vendor_id = p_vendor_id
      and c.auth_user_id = auth.uid()
    limit 1;
    if auth.uid() is null or v_customer_id is null then
        raise exception 'A linked customer account is required to schedule orders';
    end if;
    if p_starts_on < (now() at time zone 'Asia/Kolkata')::date + 1 then
        raise exception 'Daily orders must start at least one day in advance';
    end if;
    if not exists (
        select 1 from public.customer_locations l
        where l.id = p_location_id
          and l.vendor_id = p_vendor_id
          and l.customer_id = v_customer_id
    ) then
        raise exception 'Choose one of your saved delivery locations';
    end if;
    if jsonb_typeof(p_items) is distinct from 'array'
       or jsonb_array_length(p_items) = 0 then
        raise exception 'At least one product is required';
    end if;

    insert into public.customer_order_schedules (
        vendor_id, customer_id, location_id, starts_on
    )
    values (p_vendor_id, v_customer_id, p_location_id, p_starts_on)
    returning id into v_schedule_id;

    for item in
        select
            (payload.value ->> 'product_id')::uuid as product_id,
            sum((payload.value ->> 'quantity')::numeric) as quantity
        from jsonb_array_elements(p_items) as payload(value)
        group by (payload.value ->> 'product_id')::uuid
        order by (payload.value ->> 'product_id')::uuid
    loop
        if item.quantity <= 0 then
            raise exception 'Order quantities must be positive';
        end if;
        select
            p.is_active,
            coalesce(customer_price.price, p.selling_price) as selling_price
        into product_row
        from public.products p
        left join public.customer_product_prices customer_price
            on customer_price.product_id = p.id
           and customer_price.customer_id = v_customer_id
           and customer_price.vendor_id = p_vendor_id
        where p.id = item.product_id and p.vendor_id = p_vendor_id;
        if not found or not product_row.is_active then
            raise exception 'An order item is unavailable from this business';
        end if;

        insert into public.customer_order_schedule_items (
            vendor_id, schedule_id, product_id, quantity, unit_price
        )
        values (
            p_vendor_id, v_schedule_id, item.product_id, item.quantity,
            product_row.selling_price
        );
    end loop;

    return v_schedule_id;
end;
$$;

create or replace function public.cancel_customer_order_schedule(p_schedule_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.customer_order_schedules s
    set active = false
    where s.id = p_schedule_id
      and exists (
          select 1 from public.customers c
          where c.id = s.customer_id
            and c.vendor_id = s.vendor_id
            and c.auth_user_id = auth.uid()
      );
    if not found then
        raise exception 'Active daily order schedule not found';
    end if;

    update public.customer_orders o
    set status = 'cancelled'
    where o.schedule_id = p_schedule_id
      and o.scheduled_for > (now() at time zone 'Asia/Kolkata')::date
      and o.status = 'pending';
end;
$$;

create or replace function public.materialize_customer_orders(
    p_vendor_id uuid,
    p_order_date date
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    schedule_row record;
    order_id uuid;
    created_count integer := 0;
begin
    if auth.uid() is null
       or p_order_date < (now() at time zone 'Asia/Kolkata')::date then
        raise exception 'A valid future order date and signed-in account are required';
    end if;

    for schedule_row in
        select s.id, s.vendor_id, s.customer_id, s.location_id
        from public.customer_order_schedules s
        where s.vendor_id = p_vendor_id
          and s.active
          and s.starts_on <= p_order_date
          and (
              public.has_business_access(s.vendor_id)
              or exists (
                  select 1 from public.customers c
                  where c.id = s.customer_id
                    and c.auth_user_id = auth.uid()
              )
          )
    loop
        insert into public.customer_orders (
            vendor_id, customer_id, location_id, schedule_id, scheduled_for,
            location_label, location_address, latitude, longitude
        )
        select s.vendor_id, s.customer_id, l.id, s.id, p_order_date,
               l.label, l.address, l.latitude, l.longitude
        from public.customer_order_schedules s
        join public.customer_locations l
          on l.id = s.location_id
         and l.customer_id = s.customer_id
         and l.vendor_id = s.vendor_id
        where s.id = schedule_row.id
        on conflict (schedule_id, scheduled_for) do nothing
        returning id into order_id;

        if order_id is not null then
            insert into public.customer_order_items (
                vendor_id, order_id, product_id, quantity, unit_price, total_amount
            )
            select schedule_row.vendor_id, order_id, item.product_id, item.quantity,
                   item.unit_price, item.quantity * item.unit_price
            from public.customer_order_schedule_items item
            where item.schedule_id = schedule_row.id;
            created_count := created_count + 1;
            order_id := null;
        end if;
    end loop;

    return created_count;
end;
$$;

create or replace function public.record_verified_razorpay_payment(
    p_intent_id uuid,
    p_payment_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    intent_row public.razorpay_payment_intents%rowtype;
    sale_row record;
    total_due numeric(12,2) := 0;
    first_payment boolean := true;
begin
    select * into intent_row
    from public.razorpay_payment_intents
    where id = p_intent_id
    for update;
    if not found then
        raise exception 'Payment order was not found';
    end if;
    if intent_row.status = 'captured' then
        if intent_row.razorpay_payment_id = p_payment_id then
            return;
        end if;
        raise exception 'Payment order was already completed';
    end if;
    if intent_row.status <> 'created' or nullif(trim(p_payment_id), '') is null then
        raise exception 'Payment order is not awaiting payment';
    end if;

    for sale_row in
        select s.id, s.total_amount, s.paid_amount, s.payment_status
        from public.sales s
        where s.id = any(intent_row.sale_ids)
          and s.vendor_id = intent_row.vendor_id
          and s.customer_id = any(intent_row.customer_ids)
        order by s.id
        for update
    loop
        if sale_row.payment_status = 'paid' then
            raise exception 'A selected bill has already been paid';
        end if;
        total_due := total_due + sale_row.total_amount - sale_row.paid_amount;
    end loop;
    if total_due <= 0 or round(total_due * 100) <> intent_row.amount_paise then
        raise exception 'The bill balance changed before payment was confirmed';
    end if;

    for sale_row in
        select s.id, s.total_amount, s.paid_amount
        from public.sales s
        where s.id = any(intent_row.sale_ids)
          and s.vendor_id = intent_row.vendor_id
          and s.customer_id = any(intent_row.customer_ids)
        order by s.id
        for update
    loop
        insert into public.payments (
            vendor_id, sale_id, amount, payment_method, provider_payment_id, notes
        )
        values (
            intent_row.vendor_id,
            sale_row.id,
            sale_row.total_amount - sale_row.paid_amount,
            'razorpay_upi',
            case when first_payment then p_payment_id else null end,
            'Verified Razorpay payment'
        );
        first_payment := false;

        update public.sales
        set paid_amount = total_amount, payment_status = 'paid'
        where id = sale_row.id;
    end loop;

    update public.razorpay_payment_intents
    set status = 'captured',
        razorpay_payment_id = p_payment_id,
        captured_at = now()
    where id = intent_row.id;
end;
$$;

revoke all on function public.place_customer_order(uuid, uuid, date, jsonb) from public;
revoke all on function public.create_customer_order_schedule(uuid, uuid, date, jsonb) from public;
revoke all on function public.cancel_customer_order_schedule(uuid) from public;
revoke all on function public.materialize_customer_orders(uuid, date) from public;
revoke all on function public.record_verified_razorpay_payment(uuid, text) from public;

grant execute on function public.place_customer_order(uuid, uuid, date, jsonb) to authenticated;
grant execute on function public.create_customer_order_schedule(uuid, uuid, date, jsonb) to authenticated;
grant execute on function public.cancel_customer_order_schedule(uuid) to authenticated;
grant execute on function public.materialize_customer_orders(uuid, date) to authenticated;
grant execute on function public.record_verified_razorpay_payment(uuid, text) to service_role;

revoke all on function public.claim_customer_records() from public;
revoke all on function public.sync_verified_phone() from public;
revoke all on function public.auth_phone_digits() from public;
revoke all on function public.has_business_access(uuid) from public;
revoke all on function public.is_business_owner(uuid) from public;
revoke all on function public.create_business(text, text, text, text, text) from public;
revoke all on function public.accept_business_invitations() from public;
revoke all on function public.invite_business_staff(uuid, text) from public;
revoke all on function public.revoke_business_invitation(uuid) from public;
revoke all on function public.remove_business_staff(uuid, uuid) from public;
revoke all on function public.record_purchase(date, text, jsonb, uuid) from public;
revoke all on function public.record_sale(uuid, date, jsonb, boolean, uuid) from public;
revoke all on function public.confirm_sale_paid(uuid) from public;

grant execute on function public.claim_customer_records() to authenticated;
grant execute on function public.sync_verified_phone() to authenticated;
grant execute on function public.auth_phone_digits() to authenticated;
grant execute on function public.has_business_access(uuid) to authenticated;
grant execute on function public.is_business_owner(uuid) to authenticated;
grant execute on function public.create_business(text, text, text, text, text) to authenticated;
grant execute on function public.accept_business_invitations() to authenticated;
grant execute on function public.invite_business_staff(uuid, text) to authenticated;
grant execute on function public.revoke_business_invitation(uuid) to authenticated;
grant execute on function public.remove_business_staff(uuid, uuid) to authenticated;
grant execute on function public.record_purchase(date, text, jsonb, uuid) to authenticated;
grant execute on function public.record_sale(uuid, date, jsonb, boolean, uuid) to authenticated;
grant execute on function public.confirm_sale_paid(uuid) to authenticated;

-- Helpful indexes
create index if not exists idx_vendors_owner_user
on public.vendors(owner_user_id);

create index if not exists idx_business_members_user
on public.business_members(user_id, vendor_id);

create index if not exists idx_business_invitations_phone
on public.business_invitations(phone_digits)
where accepted_at is null;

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

create index if not exists idx_customer_orders_vendor_date
on public.customer_orders(vendor_id, scheduled_for, status);

create index if not exists idx_customer_orders_customer_date
on public.customer_orders(customer_id, scheduled_for);

create index if not exists idx_customer_order_schedules_vendor_active
on public.customer_order_schedules(vendor_id, starts_on)
where active;

create index if not exists idx_customer_locations_customer
on public.customer_locations(customer_id, vendor_id);

create index if not exists idx_purchases_vendor_date
on public.purchases(vendor_id, purchase_date);

notify pgrst, 'reload schema';