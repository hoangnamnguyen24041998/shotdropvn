-- =========================================================
-- ShotDropVN — SePay VietQR Pro Billing (100,000 VND / month)
-- Modeled after MoneyLoud's SePay Edge Function webhook pattern.
-- Idempotent migration: safe to run multiple times.
-- =========================================================

-- ---------------------------------------------------------
-- 1. Payment Configuration (Single-row admin-managed config)
-- ---------------------------------------------------------
create table if not exists public.payment_config (
    id                  integer primary key default 1 check (id = 1),
    bank_code           text not null default '',
    account_number      text not null default '',
    account_holder      text not null default '',
    pro_monthly_amount  integer not null default 100000 check (pro_monthly_amount > 0),
    pro_duration_days   integer not null default 30 check (pro_duration_days >= 1),
    order_prefix        text not null default 'SDPRO' check (char_length(order_prefix) >= 2 and char_length(order_prefix) <= 12),
    updated_at          timestamptz not null default now()
);

insert into public.payment_config (
    id,
    bank_code,
    account_number,
    account_holder,
    pro_monthly_amount,
    pro_duration_days,
    order_prefix
)
values (1, '', '', '', 100000, 30, 'SDPRO')
on conflict (id) do nothing;

alter table public.payment_config enable row level security;

revoke all on public.payment_config from anon, authenticated;
grant select on public.payment_config to authenticated;

drop policy if exists "payment_config_select_authenticated" on public.payment_config;
create policy "payment_config_select_authenticated"
    on public.payment_config for select
    to authenticated
    using (true);

-- ---------------------------------------------------------
-- 2. Pro Payment Orders (VietQR orders awaiting SePay webhook)
-- ---------------------------------------------------------
create table if not exists public.pro_payment_orders (
    id                    uuid primary key default gen_random_uuid(),
    user_id               uuid not null references auth.users (id) on delete cascade,
    order_code            text not null unique,
    plan                  text not null default 'pro' check (plan in ('pro')),
    months                integer not null default 1 check (months >= 1 and months <= 24),
    amount_vnd            integer not null check (amount_vnd > 0),
    status                text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'cancelled')),
    bank_code             text not null,
    account_number        text not null,
    account_holder        text not null,
    sepay_transaction_id  text unique,
    paid_amount           integer,
    paid_at               timestamptz,
    expires_at            timestamptz not null,
    created_at            timestamptz not null default now(),
    updated_at            timestamptz not null default now()
);

create index if not exists pro_payment_orders_user_created_idx
    on public.pro_payment_orders (user_id, created_at desc);

create index if not exists pro_payment_orders_status_expires_idx
    on public.pro_payment_orders (status, expires_at);

alter table public.pro_payment_orders enable row level security;

revoke all on public.pro_payment_orders from anon, authenticated;
grant select on public.pro_payment_orders to authenticated;

drop policy if exists "pro_payment_orders_select_own" on public.pro_payment_orders;
create policy "pro_payment_orders_select_own"
    on public.pro_payment_orders for select
    to authenticated
    using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------
-- 3. SePay Webhook Transactions Audit Log (Service-role only)
-- ---------------------------------------------------------
create table if not exists public.sepay_transactions (
    id                    uuid primary key default gen_random_uuid(),
    sepay_transaction_id  text not null unique,
    gateway               text,
    transaction_date      text,
    account_number        text,
    sub_account           text,
    payment_code          text,
    content               text,
    transfer_type         text not null,
    description           text,
    transfer_amount       numeric not null,
    accumulated           numeric,
    reference_code        text,
    matched_order_id      uuid references public.pro_payment_orders (id) on delete set null,
    matched_user_id       uuid references auth.users (id) on delete set null,
    processed             boolean not null default false,
    raw_payload           jsonb not null,
    created_at            timestamptz not null default now()
);

create index if not exists sepay_transactions_matched_order_idx
    on public.sepay_transactions (matched_order_id)
    where matched_order_id is not null;

create index if not exists sepay_transactions_matched_user_idx
    on public.sepay_transactions (matched_user_id, created_at desc)
    where matched_user_id is not null;

alter table public.sepay_transactions enable row level security;
revoke all on public.sepay_transactions from anon, authenticated;

-- ---------------------------------------------------------
-- 4. Enable Realtime for Instant Pro Activation on All Clients
-- ---------------------------------------------------------
do $$
begin
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'pro_payment_orders'
    ) then
        alter publication supabase_realtime add table public.pro_payment_orders;
    end if;

    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'subscriptions'
    ) then
        alter publication supabase_realtime add table public.subscriptions;
    end if;
end $$;

-- ---------------------------------------------------------
-- 5. RPC: Create or Reuse Pending Pro Payment Order
-- ---------------------------------------------------------
create or replace function public.create_pro_payment_order(p_months integer default 1)
returns public.pro_payment_orders
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid       uuid := auth.uid();
    v_months    integer := greatest(1, least(coalesce(p_months, 1), 12));
    v_cfg       public.payment_config%rowtype;
    v_amount    integer;
    v_existing  public.pro_payment_orders%rowtype;
    v_created   public.pro_payment_orders%rowtype;
    v_chars     constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_suffix    text;
    v_code      text;
    v_attempt   integer := 0;
    v_i         integer;
begin
    if v_uid is null then
        raise exception 'Vui lòng đăng nhập để nâng cấp gói Pro.';
    end if;

    select * into v_cfg from public.payment_config where id = 1;
    if not found
       or btrim(coalesce(v_cfg.bank_code, '')) = ''
       or btrim(coalesce(v_cfg.account_number, '')) = ''
    then
        raise exception 'Cổng thanh toán VietQR SePay chưa cấu hình tài khoản ngân hàng nhận tiền.';
    end if;

    v_amount := v_cfg.pro_monthly_amount * v_months;

    -- Mark stale pending orders as expired
    update public.pro_payment_orders
    set status = 'expired',
        updated_at = now()
    where user_id = v_uid
      and status = 'pending'
      and expires_at < now();

    -- Reuse an unexpired pending order matching the same amount & bank info
    select * into v_existing
    from public.pro_payment_orders
    where user_id = v_uid
      and status = 'pending'
      and months = v_months
      and amount_vnd = v_amount
      and bank_code = upper(btrim(v_cfg.bank_code))
      and account_number = regexp_replace(v_cfg.account_number, '\s+', '', 'g')
      and expires_at > now() + interval '2 minutes'
    order by created_at desc
    limit 1;

    if found then
        return v_existing;
    end if;

    loop
        v_attempt := v_attempt + 1;
        if v_attempt > 20 then
            raise exception 'Không tạo được mã đơn thanh toán, vui lòng thử lại.';
        end if;

        v_suffix := '';
        for v_i in 1..6 loop
            v_suffix := v_suffix || substr(v_chars, 1 + floor(random() * length(v_chars))::integer, 1);
        end loop;
        v_code := upper(btrim(v_cfg.order_prefix)) || v_suffix;

        begin
            insert into public.pro_payment_orders (
                user_id,
                order_code,
                plan,
                months,
                amount_vnd,
                status,
                bank_code,
                account_number,
                account_holder,
                expires_at
            )
            values (
                v_uid,
                v_code,
                'pro',
                v_months,
                v_amount,
                'pending',
                upper(btrim(v_cfg.bank_code)),
                regexp_replace(v_cfg.account_number, '\s+', '', 'g'),
                upper(btrim(coalesce(v_cfg.account_holder, ''))),
                now() + interval '30 minutes'
            )
            returning * into v_created;

            return v_created;
        exception
            when unique_violation then
                -- Retry with another random suffix
        end;
    end loop;
end;
$$;

revoke all on function public.create_pro_payment_order(integer) from public, anon;
grant execute on function public.create_pro_payment_order(integer) to authenticated;
