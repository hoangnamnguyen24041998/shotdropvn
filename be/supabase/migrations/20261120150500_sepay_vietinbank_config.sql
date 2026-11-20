-- =========================================================
-- ShotDropVN — Configure VietinBank SePay Receiving Account
-- Account decoded from user's SePay VietQR:
--   Bank: VietinBank (BIN 970415)
--   Account: 109887874675
--   Holder: NGUYEN HOANG NAM
--   Transfer Memo Prefix: SEVQR (required by VietinBank + SePay)
-- =========================================================

update public.payment_config
set bank_code          = 'VietinBank',
    account_number     = '109887874675',
    account_holder     = 'NGUYEN HOANG NAM',
    pro_monthly_amount = 100000,
    pro_duration_days  = 30,
    order_prefix       = 'SDPRO',
    updated_at         = now()
where id = 1;

create or replace function public.create_pro_payment_order(p_months integer default 1)
returns public.pro_payment_orders
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid          uuid := auth.uid();
    v_months       integer := greatest(1, least(coalesce(p_months, 1), 12));
    v_cfg          public.payment_config%rowtype;
    v_bank_code    text;
    v_account_no   text;
    v_holder       text;
    v_needs_sevqr  boolean;
    v_amount       integer;
    v_existing     public.pro_payment_orders%rowtype;
    v_created      public.pro_payment_orders%rowtype;
    v_chars        constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_suffix       text;
    v_code         text;
    v_attempt      integer := 0;
    v_i            integer;
begin
    if v_uid is null then
        raise exception 'Vui lòng đăng nhập để nâng cấp gói Pro.';
    end if;

    select * into v_cfg from public.payment_config where id = 1;
    v_bank_code := btrim(coalesce(v_cfg.bank_code, ''));
    v_account_no := regexp_replace(coalesce(v_cfg.account_number, ''), '\s+', '', 'g');
    v_holder := upper(btrim(coalesce(v_cfg.account_holder, '')));

    if not found or v_bank_code = '' or v_account_no = '' then
        raise exception 'Cổng thanh toán VietQR SePay chưa cấu hình tài khoản ngân hàng nhận tiền.';
    end if;

    -- VietinBank personal accounts connected to SePay require `SEVQR ` in transfer memo
    v_needs_sevqr := upper(v_bank_code) in ('VIETINBANK', 'ICB', 'CTG');
    v_amount := v_cfg.pro_monthly_amount * v_months;

    update public.pro_payment_orders
    set status = 'expired',
        updated_at = now()
    where user_id = v_uid
      and status = 'pending'
      and expires_at < now();

    select * into v_existing
    from public.pro_payment_orders
    where user_id = v_uid
      and status = 'pending'
      and months = v_months
      and amount_vnd = v_amount
      and upper(bank_code) = upper(v_bank_code)
      and account_number = v_account_no
      and (not v_needs_sevqr or order_code like 'SEVQR %')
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

        if v_needs_sevqr then
            v_code := 'SEVQR ' || upper(btrim(v_cfg.order_prefix)) || v_suffix;
        else
            v_code := upper(btrim(v_cfg.order_prefix)) || v_suffix;
        end if;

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
                v_bank_code,
                v_account_no,
                v_holder,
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
