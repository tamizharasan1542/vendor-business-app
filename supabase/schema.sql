create extension if not exists pgcrypto;

-- Vendor business profile
create table if not exists public.vendors (
    id uuid primary key references auth.users(id) on delete cascade,
    owner_user_id uuid references auth.users(id) on delete cascade,
    owner_name text not null,
    business_name text not null,
    phone text,
    address text,
    business_description text,
    upi_id text,
    bank_account_name text,
    bank_account_number text,
    bank_ifsc text,
    razorpay_enabled boolean not null default false,
    created_at timestamptz not null default now()
);

alter table public.vendors
    add column if not exists business_description text,
    add column if not exists bank_account_name text,
    add column if not exists bank_account_number text,
    add column if not exists bank_ifsc text,
    add column if not exists razorpay_enabled boolean not null default false;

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
    role text not null check (role in ('owner', 'manager', 'operations')),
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
    role text not null default 'operations'
        check (role in ('manager', 'operations')),
    invited_by uuid not null references auth.users(id) on delete cascade,
    accepted_by uuid references auth.users(id) on delete set null,
    accepted_at timestamptz,
    created_at timestamptz not null default now()
);

alter table public.business_members
    drop constraint if exists business_members_role_check;

update public.business_members
set role = 'operations'
where role = 'staff';

alter table public.business_members
    add constraint business_members_role_check
    check (role in ('owner', 'manager', 'operations'));

alter table public.business_invitations
    add column if not exists role text not null default 'operations';

alter table public.business_invitations
    drop constraint if exists business_invitations_role_check;

alter table public.business_invitations
    add constraint business_invitations_role_check
    check (role in ('manager', 'operations'));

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
        check (billing_cycle in ('daily', 'weekly', 'monthly')),
    created_at timestamptz not null default now()
);

alter table public.customers
    drop constraint if exists customers_billing_cycle_check;
alter table public.customers
    add constraint customers_billing_cycle_check
    check (billing_cycle in ('daily', 'weekly', 'monthly'));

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

alter table public.customer_orders
    add column if not exists sale_id uuid references public.sales(id),
    add column if not exists delivered_at timestamptz;

create unique index if not exists idx_customer_orders_sale
on public.customer_orders(sale_id)
where sale_id is not null;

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

create table if not exists public.customer_vendor_requests (
    id uuid primary key default gen_random_uuid(),
    vendor_id uuid not null references public.vendors(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    requested_name text not null,
    verified_phone text not null,
    status text not null default 'pending'
        check (status in ('pending', 'accepted', 'declined')),
    customer_id uuid references public.customers(id) on delete set null,
    created_at timestamptz not null default now(),
    processed_at timestamptz,
    unique (id, vendor_id)
);

create unique index if not exists idx_customer_vendor_requests_pending
on public.customer_vendor_requests(vendor_id, user_id)
where status = 'pending';

create table if not exists public.notifications (
    id uuid primary key default gen_random_uuid(),
    recipient_user_id uuid not null references auth.users(id) on delete cascade,
    vendor_id uuid references public.vendors(id) on delete cascade,
    type text not null,
    title text not null,
    body text not null,
    data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    read_at timestamptz
);

create table if not exists public.push_subscriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    endpoint text not null unique,
    subscription jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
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

update public.vendors v
set razorpay_enabled = true
where exists (
    select 1
    from public.vendor_razorpay_credentials credentials
    where credentials.vendor_id = v.id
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

alter table public.products
    add column if not exists description text,
    add column if not exists image_url text;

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
          and member.role in ('owner', 'manager', 'operations')
    );
$$;

create or replace function public.has_business_management_access(p_vendor_id uuid)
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
          and member.role in ('owner', 'manager')
    );
$$;

create or replace function public.is_business_operations_staff(p_vendor_id uuid)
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
          and member.role = 'operations'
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
alter table public.customer_vendor_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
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
using (public.is_business_owner(vendor_id) and role in ('manager', 'operations'));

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

-- Clear legacy broad policies before applying role-specific access.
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

    end loop;
end $$;

drop policy if exists "business_products_read" on public.products;
create policy "business_products_read"
on public.products for select to authenticated
using (public.has_business_access(vendor_id));
drop policy if exists "business_products_write" on public.products;
create policy "business_products_write"
on public.products for all to authenticated
using (public.has_business_management_access(vendor_id))
with check (public.has_business_management_access(vendor_id));

drop policy if exists "business_customers_read" on public.customers;
create policy "business_customers_read"
on public.customers for select to authenticated
using (public.has_business_access(vendor_id));
drop policy if exists "business_customers_write" on public.customers;
create policy "business_customers_write"
on public.customers for all to authenticated
using (public.has_business_management_access(vendor_id))
with check (public.has_business_management_access(vendor_id));

drop policy if exists "business_customer_prices" on public.customer_product_prices;
drop policy if exists "business_customer_prices_read" on public.customer_product_prices;
create policy "business_customer_prices_read"
on public.customer_product_prices for select to authenticated
using (public.has_business_access(vendor_id));
drop policy if exists "business_customer_prices_write" on public.customer_product_prices;
create policy "business_customer_prices_write"
on public.customer_product_prices for all to authenticated
using (public.has_business_management_access(vendor_id))
with check (public.has_business_management_access(vendor_id));

drop policy if exists "business_purchases" on public.purchases;
create policy "business_purchases"
on public.purchases for all to authenticated
using (public.has_business_management_access(vendor_id))
with check (public.has_business_management_access(vendor_id));
drop policy if exists "business_purchase_items" on public.purchase_items;
create policy "business_purchase_items"
on public.purchase_items for all to authenticated
using (public.has_business_management_access(vendor_id))
with check (public.has_business_management_access(vendor_id));

drop policy if exists "business_sales_read" on public.sales;
create policy "business_sales_read"
on public.sales for select to authenticated
using (
    public.has_business_management_access(vendor_id)
    or (
        public.is_business_operations_staff(vendor_id)
        and sale_date = (now() at time zone 'Asia/Kolkata')::date
    )
);
drop policy if exists "business_sale_items_read" on public.sale_items;
create policy "business_sale_items_read"
on public.sale_items for select to authenticated
using (
    public.has_business_management_access(vendor_id)
    or (
        public.is_business_operations_staff(vendor_id)
        and exists (
            select 1
            from public.sales s
            where s.id = sale_items.sale_id
              and s.vendor_id = sale_items.vendor_id
              and s.sale_date = (now() at time zone 'Asia/Kolkata')::date
        )
    )
);
drop policy if exists "business_payments" on public.payments;
create policy "business_payments"
on public.payments for all to authenticated
using (public.has_business_management_access(vendor_id))
with check (public.has_business_management_access(vendor_id));
drop policy if exists "business_expenses" on public.expenses;
create policy "business_expenses"
on public.expenses for all to authenticated
using (public.has_business_management_access(vendor_id))
with check (public.has_business_management_access(vendor_id));

drop policy if exists "business_customer_locations_read" on public.customer_locations;
create policy "business_customer_locations_read"
on public.customer_locations for select to authenticated
using (public.has_business_management_access(vendor_id));

drop policy if exists "business_customer_orders_read" on public.customer_orders;
create policy "business_customer_orders_read"
on public.customer_orders for select to authenticated
using (
    public.has_business_management_access(vendor_id)
    or (
        public.is_business_operations_staff(vendor_id)
        and scheduled_for = (now() at time zone 'Asia/Kolkata')::date
    )
);
drop policy if exists "business_customer_orders_update" on public.customer_orders;
create policy "business_customer_orders_update"
on public.customer_orders for update to authenticated
using (
    public.has_business_management_access(vendor_id)
    or (
        public.is_business_operations_staff(vendor_id)
        and scheduled_for = (now() at time zone 'Asia/Kolkata')::date
    )
)
with check (
    public.has_business_management_access(vendor_id)
    or (
        public.is_business_operations_staff(vendor_id)
        and scheduled_for = (now() at time zone 'Asia/Kolkata')::date
    )
);

drop policy if exists "business_customer_order_items_read" on public.customer_order_items;
create policy "business_customer_order_items_read"
on public.customer_order_items for select to authenticated
using (
    public.has_business_management_access(vendor_id)
    or (
        public.is_business_operations_staff(vendor_id)
        and exists (
            select 1
            from public.customer_orders o
            where o.id = customer_order_items.order_id
              and o.vendor_id = customer_order_items.vendor_id
              and o.scheduled_for = (now() at time zone 'Asia/Kolkata')::date
        )
    )
);

drop policy if exists "business_customer_order_schedules" on public.customer_order_schedules;
create policy "business_customer_order_schedules"
on public.customer_order_schedules for select to authenticated
using (public.has_business_management_access(vendor_id));
drop policy if exists "business_customer_order_schedule_items" on public.customer_order_schedule_items;
create policy "business_customer_order_schedule_items"
on public.customer_order_schedule_items for select to authenticated
using (public.has_business_management_access(vendor_id));

drop policy if exists "customer_vendor_requests_customer_read" on public.customer_vendor_requests;
create policy "customer_vendor_requests_customer_read"
on public.customer_vendor_requests for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists "customer_vendor_requests_business_read" on public.customer_vendor_requests;
create policy "customer_vendor_requests_business_read"
on public.customer_vendor_requests for select to authenticated
using (public.has_business_management_access(vendor_id));

drop policy if exists "notifications_read_own" on public.notifications;
create policy "notifications_read_own"
on public.notifications for select to authenticated
using (recipient_user_id = (select auth.uid()));
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
on public.notifications for update to authenticated
using (recipient_user_id = (select auth.uid()))
with check (recipient_user_id = (select auth.uid()));

drop policy if exists "push_subscriptions_manage_own" on public.push_subscriptions;
create policy "push_subscriptions_manage_own"
on public.push_subscriptions for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- Grant access to authenticated application users
revoke insert, update, delete on public.vendors from authenticated;
grant select on public.vendors to authenticated;
grant update (owner_name, business_name, phone, address, business_description, upi_id)
on public.vendors to authenticated;
grant update (bank_account_name, bank_account_number, bank_ifsc)
on public.vendors to authenticated;

revoke select on public.products from authenticated;
grant select (id, vendor_id, name, unit, selling_price, current_stock, is_active, created_at, description, image_url)
on public.products to authenticated;
grant insert, update, delete on public.products to authenticated;

grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.customer_product_prices to authenticated;
grant select, insert, update, delete on public.purchases, public.purchase_items to authenticated;
grant select on public.sales, public.payments, public.expenses to authenticated;
revoke select on public.sale_items from authenticated;
grant select (id, vendor_id, sale_id, product_id, quantity, unit_price, total_amount)
on public.sale_items to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.customer_locations to authenticated;
grant select on public.customer_orders, public.customer_order_items,
    public.customer_order_schedules, public.customer_order_schedule_items to authenticated;
revoke update on public.customer_orders from authenticated;
grant update (status) on public.customer_orders to authenticated;
grant select on public.customer_vendor_requests, public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

revoke all on public.vendor_razorpay_credentials,
    public.razorpay_payment_intents from anon, authenticated;

grant select, delete on public.business_members to authenticated;
grant select, delete on public.business_invitations to authenticated;
grant usage on schema public to authenticated;

create or replace view public.customer_vendor_directory
with (security_barrier = true)
as
select id, business_name, business_description, address, phone, upi_id, razorpay_enabled
from public.vendors;

grant select on public.customer_vendor_directory to authenticated;

do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (
           select 1 from pg_publication_tables
           where pubname = 'supabase_realtime'
             and schemaname = 'public'
             and tablename = 'notifications'
       ) then
        alter publication supabase_realtime add table public.notifications;
    end if;
end $$;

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

create or replace function public.request_to_join_vendor(
    p_vendor_id uuid,
    p_requested_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    request_id uuid;
    phone_digits text := public.auth_phone_digits();
    verified_phone text;
begin
    if auth.uid() is null or phone_digits = '' then
        raise exception 'A verified phone number is required to request a business';
    end if;
    if nullif(trim(p_requested_name), '') is null then
        raise exception 'Enter your name before sending the request';
    end if;
    if not exists (select 1 from public.vendors v where v.id = p_vendor_id) then
        raise exception 'Business not found';
    end if;
    if exists (
        select 1 from public.customers c
        where c.vendor_id = p_vendor_id and c.auth_user_id = auth.uid()
    ) then
        raise exception 'You are already linked to this business';
    end if;
    -- A number is either a vendor or a customer, never both.
    if exists (select 1 from public.business_members m where m.user_id = auth.uid()) then
        raise exception 'This mobile number belongs to a business account and cannot be used as a customer';
    end if;

    verified_phone := '+' || phone_digits;
    insert into public.customer_vendor_requests (
        vendor_id, user_id, requested_name, verified_phone
    )
    values (p_vendor_id, auth.uid(), trim(p_requested_name), verified_phone)
    on conflict (vendor_id, user_id) where status = 'pending'
    do update set requested_name = excluded.requested_name,
                  verified_phone = excluded.verified_phone
    returning id into request_id;

    return request_id;
end;
$$;

create or replace function public.approve_customer_vendor_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    request_row public.customer_vendor_requests%rowtype;
    linked_customer_id uuid;
begin
    if auth.uid() is null then
        raise exception 'Authentication is required';
    end if;

    select * into request_row
    from public.customer_vendor_requests r
    where r.id = p_request_id
    for update;
    if not found or request_row.status <> 'pending'
       or not public.has_business_management_access(request_row.vendor_id) then
        raise exception 'Pending customer request not found for this business';
    end if;

    select c.id into linked_customer_id
    from public.customers c
    where c.vendor_id = request_row.vendor_id
      and (
          c.auth_user_id = request_row.user_id
          or regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g')
             = regexp_replace(request_row.verified_phone, '[^0-9]', '', 'g')
      )
    order by (c.auth_user_id = request_row.user_id) desc
    limit 1
    for update;

    if linked_customer_id is null then
        insert into public.customers (
            vendor_id, name, phone, auth_user_id, billing_cycle
        )
        values (
            request_row.vendor_id, request_row.requested_name,
            request_row.verified_phone, request_row.user_id, 'daily'
        )
        returning id into linked_customer_id;
    else
        update public.customers
        set auth_user_id = request_row.user_id,
            phone = request_row.verified_phone
        where id = linked_customer_id;
    end if;

    update public.customer_vendor_requests
    set status = 'accepted',
        customer_id = linked_customer_id,
        processed_at = now()
    where id = request_row.id;

    update public.notifications
    set read_at = coalesce(read_at, now())
    where vendor_id = request_row.vendor_id
      and type = 'customer_join_request'
      and data ->> 'request_id' = request_row.id::text;

    return linked_customer_id;
end;
$$;

create or replace function public.decline_customer_vendor_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    request_row public.customer_vendor_requests%rowtype;
begin
    select * into request_row
    from public.customer_vendor_requests r
    where r.id = p_request_id
    for update;
    if not found or request_row.status <> 'pending'
       or not public.has_business_management_access(request_row.vendor_id) then
        raise exception 'Pending customer request not found for this business';
    end if;

    update public.customer_vendor_requests
    set status = 'declined', processed_at = now()
    where id = request_row.id;

    update public.notifications
    set read_at = coalesce(read_at, now())
    where vendor_id = request_row.vendor_id
      and type = 'customer_join_request'
      and data ->> 'request_id' = request_row.id::text;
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

drop function if exists public.create_business(text, text, text, text, text);

create or replace function public.create_business(
    p_owner_name text,
    p_business_name text,
    p_phone text,
    p_address text default null,
    p_upi_id text default null,
    p_business_description text default null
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
    -- Customer accounts cannot create a business.
    if exists (select 1 from public.customers c where c.auth_user_id = auth.uid())
       or exists (
           select 1 from auth.users u
           where u.id = auth.uid()
             and u.raw_user_meta_data ->> 'account_type' = 'customer'
       ) then
        raise exception 'This mobile number is registered as a customer and cannot create a business';
    end if;

    insert into public.vendors (
        owner_user_id, owner_name, business_name, phone, address, upi_id,
        business_description
    )
    values (
        auth.uid(), trim(p_owner_name), trim(p_business_name), owner_phone,
        nullif(trim(p_address), ''), nullif(trim(p_upi_id), ''),
        nullif(trim(p_business_description), '')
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
        select id, vendor_id, role
        from public.business_invitations
        where business_invitations.phone_digits = v_phone_digits
          and accepted_at is null
        for update
    loop
        insert into public.business_members (vendor_id, user_id, role, phone)
        values (invite_row.vendor_id, auth.uid(), invite_row.role, '+' || v_phone_digits)
        on conflict (vendor_id, user_id) do nothing;

        update public.business_invitations
        set accepted_by = auth.uid(), accepted_at = now()
        where id = invite_row.id;
        accepted_count := accepted_count + 1;
    end loop;

    return accepted_count;
end;
$$;

drop function if exists public.invite_business_staff(uuid, text);

create or replace function public.invite_business_staff(
    p_vendor_id uuid,
    p_phone text,
    p_role text default 'operations'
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
    if p_role not in ('manager', 'operations') then
        raise exception 'Choose Business Manager or Operations Staff';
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

    insert into public.business_invitations (vendor_id, phone_digits, role, invited_by)
    values (p_vendor_id, v_phone_digits, p_role, auth.uid())
    on conflict (vendor_id, phone_digits) where accepted_at is null
    do update set role = excluded.role, invited_by = auth.uid(), created_at = now()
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
      and role in ('manager', 'operations');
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
       or not public.has_business_management_access(v_vendor_id) then
        raise exception 'Only a business owner or manager can record stock purchases';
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
    if public.is_business_operations_staff(v_vendor_id)
       and coalesce(p_sale_date, (now() at time zone 'Asia/Kolkata')::date)
           <> (now() at time zone 'Asia/Kolkata')::date then
        raise exception 'Operations Staff can only record sales for today';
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
            p.selling_price
        into product_row
        from public.products as p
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
            p.selling_price,
            p.cost_price
        into product_row
        from public.products as p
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

create or replace function public.get_purchase_catalog(p_vendor_id uuid)
returns table (
    id uuid,
    name text,
    unit text,
    cost_price numeric,
    current_stock numeric
)
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.has_business_management_access(p_vendor_id) then
        raise exception 'Only a business owner or manager can view purchase cost details';
    end if;

    return query
    select p.id, p.name, p.unit, p.cost_price, p.current_stock
    from public.products p
    where p.vendor_id = p_vendor_id
      and p.is_active
    order by p.name;
end;
$$;

create or replace function public.get_realized_profit(
    p_vendor_id uuid,
    p_sale_ids uuid[]
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.has_business_management_access(p_vendor_id) then
        raise exception 'Only a business owner or manager can view profit reports';
    end if;

    return (
        select coalesce(sum(si.total_amount - coalesce(si.unit_cost, 0) * si.quantity), 0)
        from public.sale_items si
        where si.vendor_id = p_vendor_id
          and si.sale_id = any(coalesce(p_sale_ids, array[]::uuid[]))
    );
end;
$$;

create or replace function public.create_sale_from_customer_order(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    order_row public.customer_orders%rowtype;
    item record;
    product_row record;
    sale_id uuid;
    sale_total numeric(12,2) := 0;
    local_sale_date date := (now() at time zone 'Asia/Kolkata')::date;
begin
    if auth.uid() is null then
        raise exception 'Authentication is required';
    end if;

    select * into order_row
    from public.customer_orders o
    where o.id = p_order_id
    for update;
    if not found or not public.has_business_access(order_row.vendor_id) then
        raise exception 'Order not found for this business';
    end if;
    if order_row.sale_id is not null then
        return order_row.sale_id;
    end if;
    if order_row.status <> 'accepted' then
        raise exception 'Accept the order before marking it delivered';
    end if;

    for item in
        select oi.product_id, sum(oi.quantity) as quantity,
               sum(oi.total_amount) as total_amount
        from public.customer_order_items oi
        where oi.order_id = order_row.id
          and oi.vendor_id = order_row.vendor_id
        group by oi.product_id
        order by oi.product_id
    loop
        select p.current_stock, p.cost_price
        into product_row
        from public.products p
        where p.id = item.product_id and p.vendor_id = order_row.vendor_id
        for update;
        if not found then
            raise exception 'A product in this order is no longer available';
        end if;
        if product_row.current_stock < item.quantity then
            raise exception 'Not enough stock to complete this order';
        end if;
        sale_total := sale_total + item.total_amount;
    end loop;

    if sale_total <= 0 then
        raise exception 'This order does not contain billable items';
    end if;

    insert into public.sales (
        vendor_id, customer_id, sale_date, total_amount, paid_amount, payment_status
    )
    values (
        order_row.vendor_id, order_row.customer_id, local_sale_date,
        sale_total, 0, 'unpaid'
    )
    returning id into sale_id;

    for item in
        select oi.product_id, sum(oi.quantity) as quantity,
               sum(oi.total_amount) as total_amount
        from public.customer_order_items oi
        where oi.order_id = order_row.id
          and oi.vendor_id = order_row.vendor_id
        group by oi.product_id
        order by oi.product_id
    loop
        select p.cost_price
        into product_row
        from public.products p
        where p.id = item.product_id and p.vendor_id = order_row.vendor_id;

        insert into public.sale_items (
            vendor_id, sale_id, product_id, quantity, unit_price,
            unit_cost, total_amount
        )
        values (
            order_row.vendor_id, sale_id, item.product_id, item.quantity,
            item.total_amount / item.quantity, product_row.cost_price, item.total_amount
        );

        update public.products
        set current_stock = current_stock - item.quantity
        where id = item.product_id and vendor_id = order_row.vendor_id;
    end loop;

    return sale_id;
end;
$$;

create or replace function public.create_bill_on_order_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.status = 'completed' and old.status is distinct from 'completed' then
        new.sale_id := public.create_sale_from_customer_order(new.id);
        new.delivered_at := now();
    end if;
    return new;
end;
$$;

drop trigger if exists customer_order_delivery_bill on public.customer_orders;
create trigger customer_order_delivery_bill
before update of status on public.customer_orders
for each row
execute function public.create_bill_on_order_delivery();

create or replace function public.notify_vendor_members(
    p_vendor_id uuid,
    p_type text,
    p_title text,
    p_body text,
    p_data jsonb default '{}'::jsonb,
    p_management_only boolean default false
)
returns void
language sql
security definer
set search_path = ''
as $$
    insert into public.notifications (
        recipient_user_id, vendor_id, type, title, body, data
    )
    select member.user_id, p_vendor_id, p_type, p_title, p_body, coalesce(p_data, '{}'::jsonb)
    from public.business_members member
    where member.vendor_id = p_vendor_id
      and (not p_management_only or member.role in ('owner', 'manager'));
$$;

create or replace function public.notify_customer_order_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    customer_name text;
begin
    select c.name into customer_name
    from public.customers c
    where c.id = new.customer_id;

    perform public.notify_vendor_members(
        new.vendor_id,
        'customer_order_created',
        'New customer order',
        coalesce(customer_name, 'A customer') || ' scheduled an order for ' || new.scheduled_for::text || '.',
        jsonb_build_object('order_id', new.id, 'customer_id', new.customer_id),
        false
    );
    return new;
end;
$$;

create or replace function public.notify_customer_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    recipient_id uuid;
    status_title text;
    status_body text;
begin
    if new.status is not distinct from old.status then
        return new;
    end if;

    select c.auth_user_id into recipient_id
    from public.customers c
    where c.id = new.customer_id and c.vendor_id = new.vendor_id;

    if recipient_id is null then
        return new;
    end if;

    status_title := case new.status
        when 'accepted' then 'Order accepted'
        when 'completed' then 'Order delivered'
        when 'cancelled' then 'Order cancelled'
        else 'Order updated'
    end;
    status_body := case new.status
        when 'accepted' then 'Your order for ' || new.scheduled_for::text || ' was accepted.'
        when 'completed' then 'Your order for ' || new.scheduled_for::text || ' was delivered. Your bill is ready.'
        when 'cancelled' then 'Your order for ' || new.scheduled_for::text || ' was cancelled.'
        else 'Your order status changed to ' || new.status || '.'
    end;

    insert into public.notifications (
        recipient_user_id, vendor_id, type, title, body, data
    )
    values (
        recipient_id, new.vendor_id, 'customer_order_' || new.status,
        status_title, status_body,
        jsonb_build_object('order_id', new.id, 'sale_id', new.sale_id)
    );
    return new;
end;
$$;

create or replace function public.notify_sale_payment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    recipient_id uuid;
begin
    if new.payment_status <> 'paid' then
        return new;
    end if;
    if tg_op = 'UPDATE' and old.payment_status = 'paid' then
        return new;
    end if;

    select c.auth_user_id into recipient_id
    from public.customers c
    where c.id = new.customer_id and c.vendor_id = new.vendor_id;

    if recipient_id is not null then
        insert into public.notifications (
            recipient_user_id, vendor_id, type, title, body, data
        )
        values (
            recipient_id, new.vendor_id, 'bill_paid',
            'Bill payment received',
            'Your bill dated ' || new.sale_date::text || ' is marked paid.',
            jsonb_build_object('sale_id', new.id)
        );
    end if;

    if tg_op = 'UPDATE' then
        perform public.notify_vendor_members(
            new.vendor_id,
            'customer_bill_paid',
            'Customer paid a bill',
            'A customer bill dated ' || new.sale_date::text || ' has been paid.',
            jsonb_build_object('sale_id', new.id),
            false
        );
    end if;
    return new;
end;
$$;

create or replace function public.notify_customer_vendor_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if tg_op = 'INSERT' then
        if new.status = 'pending' then
            perform public.notify_vendor_members(
                new.vendor_id,
                'customer_join_request',
                'New customer request',
                new.requested_name || ' asked to connect with your business.',
                jsonb_build_object('request_id', new.id),
                true
            );
        end if;
    elsif tg_op = 'UPDATE' then
        if old.status = 'pending' and new.status in ('accepted', 'declined') then
            insert into public.notifications (
                recipient_user_id, vendor_id, type, title, body, data
            )
            values (
                new.user_id, new.vendor_id,
                case new.status when 'accepted' then 'customer_join_accepted' else 'customer_join_declined' end,
                case new.status when 'accepted' then 'Business request accepted' else 'Business request declined' end,
                case new.status
                    when 'accepted' then 'Your customer account is ready for this business.'
                    else 'The business did not approve your connection request.'
                end,
                jsonb_build_object('customer_id', new.customer_id)
            );
        end if;
    end if;
    return new;
end;
$$;

drop trigger if exists customer_order_created_notification on public.customer_orders;
create trigger customer_order_created_notification
after insert on public.customer_orders
for each row execute function public.notify_customer_order_created();

drop trigger if exists customer_order_status_notification on public.customer_orders;
create trigger customer_order_status_notification
after update of status on public.customer_orders
for each row execute function public.notify_customer_order_status();

drop trigger if exists sale_payment_status_notification on public.sales;
create trigger sale_payment_status_notification
after insert or update of payment_status on public.sales
for each row execute function public.notify_sale_payment_status();

drop trigger if exists customer_vendor_request_notification on public.customer_vendor_requests;
create trigger customer_vendor_request_notification
after insert or update of status on public.customer_vendor_requests
for each row execute function public.notify_customer_vendor_request();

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
      and public.has_business_management_access(vendor_id)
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
            p.selling_price
        into product_row
        from public.products p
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
            p.selling_price
        into product_row
        from public.products p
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
    if public.is_business_operations_staff(p_vendor_id)
       and p_order_date <> (now() at time zone 'Asia/Kolkata')::date then
        raise exception 'Operations Staff can only open today’s orders';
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

create or replace function public.generate_routine_orders_for_day(
    p_order_date date default (now() at time zone 'Asia/Kolkata')::date
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    schedule_row record;
    generated_order_id uuid;
    created_count integer := 0;
begin
    if p_order_date <> (now() at time zone 'Asia/Kolkata')::date then
        raise exception 'Routine order generation only accepts the current India date';
    end if;

    for schedule_row in
        select s.id, s.vendor_id, s.customer_id
        from public.customer_order_schedules s
        where s.active and s.starts_on <= p_order_date
        order by s.vendor_id, s.id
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
        returning id into generated_order_id;

        if generated_order_id is not null then
            insert into public.customer_order_items (
                vendor_id, order_id, product_id, quantity, unit_price, total_amount
            )
            select schedule_row.vendor_id, generated_order_id,
                   item.product_id, item.quantity, item.unit_price,
                   item.quantity * item.unit_price
            from public.customer_order_schedule_items item
            where item.schedule_id = schedule_row.id;
            created_count := created_count + 1;
            generated_order_id := null;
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
revoke all on function public.has_business_management_access(uuid) from public;
revoke all on function public.is_business_operations_staff(uuid) from public;
revoke all on function public.is_business_owner(uuid) from public;
revoke all on function public.create_business(text, text, text, text, text, text) from public;
revoke all on function public.accept_business_invitations() from public;
revoke all on function public.invite_business_staff(uuid, text, text) from public;
revoke all on function public.revoke_business_invitation(uuid) from public;
revoke all on function public.remove_business_staff(uuid, uuid) from public;
revoke all on function public.record_purchase(date, text, jsonb, uuid) from public;
revoke all on function public.record_sale(uuid, date, jsonb, boolean, uuid) from public;
revoke all on function public.request_to_join_vendor(uuid, text) from public;
revoke all on function public.approve_customer_vendor_request(uuid) from public;
revoke all on function public.decline_customer_vendor_request(uuid) from public;
revoke all on function public.get_purchase_catalog(uuid) from public;
revoke all on function public.get_realized_profit(uuid, uuid[]) from public;
revoke all on function public.create_sale_from_customer_order(uuid) from public;
revoke all on function public.generate_routine_orders_for_day(date) from public;
revoke all on function public.notify_vendor_members(uuid, text, text, text, jsonb, boolean) from public;
revoke all on function public.notify_customer_order_created() from public;
revoke all on function public.notify_customer_order_status() from public;
revoke all on function public.notify_sale_payment_status() from public;
revoke all on function public.notify_customer_vendor_request() from public;
revoke all on function public.create_bill_on_order_delivery() from public;
revoke all on function public.confirm_sale_paid(uuid) from public;

grant execute on function public.claim_customer_records() to authenticated;
grant execute on function public.sync_verified_phone() to authenticated;
grant execute on function public.auth_phone_digits() to authenticated;
grant execute on function public.has_business_access(uuid) to authenticated;
grant execute on function public.has_business_management_access(uuid) to authenticated;
grant execute on function public.is_business_operations_staff(uuid) to authenticated;
grant execute on function public.is_business_owner(uuid) to authenticated;
grant execute on function public.create_business(text, text, text, text, text, text) to authenticated;
grant execute on function public.accept_business_invitations() to authenticated;
grant execute on function public.invite_business_staff(uuid, text, text) to authenticated;
grant execute on function public.revoke_business_invitation(uuid) to authenticated;
grant execute on function public.remove_business_staff(uuid, uuid) to authenticated;
grant execute on function public.record_purchase(date, text, jsonb, uuid) to authenticated;
grant execute on function public.record_sale(uuid, date, jsonb, boolean, uuid) to authenticated;
grant execute on function public.request_to_join_vendor(uuid, text) to authenticated;
grant execute on function public.approve_customer_vendor_request(uuid) to authenticated;
grant execute on function public.decline_customer_vendor_request(uuid) to authenticated;
grant execute on function public.get_purchase_catalog(uuid) to authenticated;
grant execute on function public.get_realized_profit(uuid, uuid[]) to authenticated;
grant execute on function public.generate_routine_orders_for_day(date) to service_role;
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

create index if not exists idx_notifications_recipient_created
on public.notifications(recipient_user_id, created_at desc);

create index if not exists idx_notifications_unread
on public.notifications(recipient_user_id, created_at desc)
where read_at is null;

create index if not exists idx_customer_vendor_requests_business_status
on public.customer_vendor_requests(vendor_id, status, created_at desc);

create index if not exists idx_purchases_vendor_date
on public.purchases(vendor_id, purchase_date);

notify pgrst, 'reload schema';

-- Business phone numbers cannot be added as new customers. Rows that already
-- exist are untouched; the check only runs when a customer row is inserted.
create or replace function public.block_business_phone_as_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    new_digits text := regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g');
begin
    if new_digits = '' then
        return new;
    end if;
    if exists (
           select 1 from public.vendors v
           where regexp_replace(coalesce(v.phone, ''), '[^0-9]', '', 'g') = new_digits
       )
       or exists (
           select 1 from public.business_members m
           where regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g') = new_digits
       ) then
        raise exception 'This mobile number belongs to a business account and cannot be used as a customer';
    end if;
    return new;
end;
$$;

drop trigger if exists customers_block_business_phone on public.customers;
create trigger customers_block_business_phone
before insert on public.customers
for each row execute function public.block_business_phone_as_customer();

-- Customers can read the payment history of their own bills.
drop policy if exists "customer_payments_read" on public.payments;
create policy "customer_payments_read"
on public.payments for select to authenticated
using (
    exists (
        select 1
        from public.sales s
        join public.customers c on c.id = s.customer_id
        where s.id = payments.sale_id
          and c.auth_user_id = (select auth.uid())
    )
);

-- Product photos. Wrapped so a storage permission problem can never roll back
-- the rest of this script; if it fails, create the bucket in Dashboard > Storage.
do $$
begin
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
        'product-images', 'product-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp']
    )
    on conflict (id) do update
    set public = true,
        file_size_limit = 5242880,
        allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

    -- Files live under <business id>/<file name>; only owners and managers of
    -- that business may write there. The bucket is public so customers see photos.
    drop policy if exists "product_images_insert" on storage.objects;
    create policy "product_images_insert"
    on storage.objects for insert to authenticated
    with check (
        bucket_id = 'product-images'
        and public.has_business_management_access(((storage.foldername(name))[1])::uuid)
    );
    drop policy if exists "product_images_update" on storage.objects;
    create policy "product_images_update"
    on storage.objects for update to authenticated
    using (
        bucket_id = 'product-images'
        and public.has_business_management_access(((storage.foldername(name))[1])::uuid)
    );
    drop policy if exists "product_images_delete" on storage.objects;
    create policy "product_images_delete"
    on storage.objects for delete to authenticated
    using (
        bucket_id = 'product-images'
        and public.has_business_management_access(((storage.foldername(name))[1])::uuid)
    );
exception when others then
    raise notice 'Product image storage setup skipped: %', sqlerrm;
end $$;

-- Profit per order, for the net profit breakdown on the dashboard.
create or replace function public.get_sale_profits(
    p_vendor_id uuid,
    p_sale_ids uuid[]
)
returns table (order_sale_id uuid, profit numeric)
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.has_business_management_access(p_vendor_id) then
        raise exception 'Only a business owner or manager can view profit reports';
    end if;

    return query
    select si.sale_id,
           coalesce(sum(si.total_amount - coalesce(si.unit_cost, 0) * si.quantity), 0)
    from public.sale_items si
    where si.vendor_id = p_vendor_id
      and si.sale_id = any(coalesce(p_sale_ids, array[]::uuid[]))
    group by si.sale_id;
end;
$$;
revoke all on function public.get_sale_profits(uuid, uuid[]) from public;
grant execute on function public.get_sale_profits(uuid, uuid[]) to authenticated;

-- The server-side role used by Edge Functions (payments, push, SMS) needs
-- explicit access: newer Supabase projects do not grant it on new tables.
-- service_role bypasses row-level security and is never exposed to browsers.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public
    grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
    grant usage, select on sequences to service_role;

-- Deleting a product. Blocked while it still has stock, is part of a daily
-- routine, or is on an upcoming order. A product that already appears in
-- past bills or purchases is hidden (is_active = false) instead of being
-- removed, so old bills keep working.
create or replace function public.delete_product(p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    product_row public.products%rowtype;
    routine_names text[];
    routine_total integer;
    upcoming_orders integer;
    has_history boolean;
begin
    select * into product_row from public.products where id = p_product_id for update;
    if not found or auth.uid() is null
       or not public.has_business_management_access(product_row.vendor_id) then
        raise exception 'Product not found for this business';
    end if;

    if product_row.current_stock > 0 then
        return jsonb_build_object('status', 'blocked_stock', 'stock', product_row.current_stock);
    end if;

    select count(distinct s.customer_id),
           coalesce((array_agg(distinct c.name))[1:5], '{}')
    into routine_total, routine_names
    from public.customer_order_schedule_items i
    join public.customer_order_schedules s on s.id = i.schedule_id and s.active
    join public.customers c on c.id = s.customer_id
    where i.product_id = p_product_id;
    if routine_total > 0 then
        return jsonb_build_object(
            'status', 'blocked_routine',
            'customers', routine_total,
            'names', to_jsonb(routine_names)
        );
    end if;

    select count(distinct o.id) into upcoming_orders
    from public.customer_order_items i
    join public.customer_orders o on o.id = i.order_id
    where i.product_id = p_product_id
      and o.status in ('pending', 'accepted');
    if upcoming_orders > 0 then
        return jsonb_build_object('status', 'blocked_orders', 'orders', upcoming_orders);
    end if;

    has_history :=
        exists (select 1 from public.sale_items where product_id = p_product_id)
        or exists (select 1 from public.purchase_items where product_id = p_product_id)
        or exists (select 1 from public.customer_order_items where product_id = p_product_id)
        or exists (select 1 from public.customer_order_schedule_items where product_id = p_product_id);

    if has_history then
        update public.products set is_active = false where id = p_product_id;
        return jsonb_build_object('status', 'archived');
    end if;

    delete from public.products where id = p_product_id;
    return jsonb_build_object('status', 'deleted');
end;
$$;
revoke all on function public.delete_product(uuid) from public;
grant execute on function public.delete_product(uuid) to authenticated;

-- Product categories, so customers can search and filter across all vendors.
alter table public.products
    add column if not exists category text;

create index if not exists idx_products_category
on public.products(category)
where is_active;

-- Any signed-in user can browse the active product catalog of every vendor
-- (name, photo, price, category). Cost price stays hidden by the column grants.
revoke select on public.products from authenticated;
grant select (id, vendor_id, name, unit, selling_price, current_stock, is_active, created_at, description, image_url, category)
on public.products to authenticated;

drop policy if exists "catalog_products_read" on public.products;
create policy "catalog_products_read"
on public.products for select to authenticated
using (is_active);

-- Connect the signed-in customer to a vendor the first time they order from
-- it. Ordering from several vendors in one cart needs no separate request step.
create or replace function public.connect_to_vendor(
    p_vendor_id uuid,
    p_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    existing_id uuid;
    new_id uuid;
    phone_digits text := public.auth_phone_digits();
    display_name text;
begin
    if auth.uid() is null or phone_digits = '' then
        raise exception 'A verified phone number is required';
    end if;
    if not exists (select 1 from public.vendors v where v.id = p_vendor_id) then
        raise exception 'Business not found';
    end if;
    if exists (select 1 from public.business_members m where m.user_id = auth.uid()) then
        raise exception 'This mobile number belongs to a business account and cannot be used as a customer';
    end if;

    select c.id into existing_id
    from public.customers c
    where c.vendor_id = p_vendor_id and c.auth_user_id = auth.uid()
    limit 1;
    if existing_id is not null then
        return existing_id;
    end if;

    -- Reuse a customer entry the vendor already created for this phone number.
    select c.id into existing_id
    from public.customers c
    where c.vendor_id = p_vendor_id
      and c.auth_user_id is null
      and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g') = phone_digits
    limit 1;
    if existing_id is not null then
        update public.customers set auth_user_id = auth.uid() where id = existing_id;
        return existing_id;
    end if;

    select coalesce(nullif(trim(p_name), ''), (
        select c.name from public.customers c
        where c.auth_user_id = auth.uid() order by c.created_at limit 1
    ), 'Customer') into display_name;

    insert into public.customers (vendor_id, name, phone, auth_user_id, billing_cycle)
    values (p_vendor_id, display_name, '+' || phone_digits, auth.uid(), 'daily')
    returning id into new_id;

    perform public.notify_vendor_members(
        p_vendor_id,
        'customer_connected',
        'New customer',
        display_name || ' is now ordering from you.',
        jsonb_build_object('customer_id', new_id),
        false
    );
    return new_id;
end;
$$;
revoke all on function public.connect_to_vendor(uuid, text) from public;
grant execute on function public.connect_to_vendor(uuid, text) to authenticated;

notify pgrst, 'reload schema';
