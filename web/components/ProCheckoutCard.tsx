'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  PRO_MONTHLY_PRICE_VND,
  buildSePayQrUrl,
  formatVnd,
  type ProPaymentOrder,
  type WebEntitlements,
} from '@/lib/authHelpers';
import { CheckIcon, CopyLinkIcon } from './WebIcons';

interface ProCheckoutCardProps {
  userId: string;
  entitlements: WebEntitlements;
  onUpgraded?: () => Promise<void> | void;
}

const DURATION_OPTIONS = [
  { months: 1, label: '1 tháng', badge: 'Phổ biến' },
  { months: 3, label: '3 tháng' },
  { months: 12, label: '12 tháng' },
] as const;

export const ProCheckoutCard: React.FC<ProCheckoutCardProps> = ({
  userId,
  entitlements,
  onUpgraded,
}) => {
  const [selectedMonths, setSelectedMonths] = useState<number>(1);
  const [order, setOrder] = useState<ProPaymentOrder | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [justPaid, setJustPaid] = useState(false);
  const onUpgradedRef = useRef(onUpgraded);
  onUpgradedRef.current = onUpgraded;

  const isPro = entitlements.plan === 'pro';

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCreateOrder = useCallback(async (months: number) => {
    setCreating(true);
    setErrorMsg(null);
    setJustPaid(false);
    try {
      const { data, error } = await supabase.rpc('create_pro_payment_order', {
        p_months: months,
      });
      if (error) {
        setErrorMsg(error.message || 'Không tạo được đơn thanh toán.');
        return;
      }
      const row = (Array.isArray(data) ? data[0] : data) as ProPaymentOrder | null;
      if (!row?.order_code) {
        setErrorMsg('Không nhận được thông tin đơn thanh toán.');
        return;
      }
      setOrder(row);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo đơn thanh toán.');
    } finally {
      setCreating(false);
    }
  }, []);

  // Realtime + 5s polling while awaiting SePay webhook confirmation
  useEffect(() => {
    if (!order || order.status === 'paid') return;

    const markPaid = () => {
      setOrder((prev) => (prev ? { ...prev, status: 'paid' } : prev));
      setJustPaid(true);
      void onUpgradedRef.current?.();
    };

    const channel = supabase
      .channel(`pro_order_${order.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'pro_payment_orders',
          filter: `id=eq.${order.id}`,
        },
        (payload) => {
          const updated = payload.new as Partial<ProPaymentOrder> | null;
          if (updated?.status === 'paid') {
            markPaid();
          }
        }
      )
      .subscribe();

    const poll = window.setInterval(() => {
      void supabase
        .from('pro_payment_orders')
        .select('status')
        .eq('id', order.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.status === 'paid') {
            markPaid();
          }
        });
    }, 5000);

    return () => {
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [order, userId]);

  const totalAmount = PRO_MONTHLY_PRICE_VND * selectedMonths;
  const expiryText = entitlements.expiresAt
    ? new Date(entitlements.expiresAt).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : null;

  return (
    <div className="rounded-2xl bg-white border border-stone-200 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-stone-900">
            {isPro ? 'Gia hạn gói ShotDropVN Pro' : 'Nâng cấp gói ShotDropVN Pro'}
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 mt-1">
            Chuyển khoản VietQR qua SePay — hệ thống tự động kích hoạt gói Pro sau vài giây.
          </p>
        </div>
        <div className="text-right">
          <div className="text-xl font-extrabold text-stone-900 tabular-nums">
            {formatVnd(PRO_MONTHLY_PRICE_VND)}
            <span className="text-xs font-semibold text-stone-500"> / tháng</span>
          </div>
          {isPro && expiryText && (
            <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
              Hiệu lực đến {expiryText}
            </div>
          )}
        </div>
      </div>

      {/* Duration selector */}
      <div className="grid grid-cols-3 gap-2">
        {DURATION_OPTIONS.map((opt) => {
          const active = selectedMonths === opt.months;
          return (
            <button
              key={opt.months}
              type="button"
              onClick={() => {
                setSelectedMonths(opt.months);
                setOrder(null);
                setJustPaid(false);
                setErrorMsg(null);
              }}
              className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                active
                  ? 'bg-stone-900 border-stone-900 text-white'
                  : 'bg-stone-50 border-stone-200 text-stone-900 hover:bg-stone-100'
              }`}
            >
              <div className="text-xs font-bold">{opt.label}</div>
              <div
                className={`text-xs font-semibold tabular-nums mt-0.5 ${
                  active ? 'text-stone-300' : 'text-stone-600'
                }`}
              >
                {formatVnd(PRO_MONTHLY_PRICE_VND * opt.months)}
              </div>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700 leading-relaxed"
        >
          {errorMsg}
        </div>
      )}

      {justPaid || order?.status === 'paid' ? (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
          <div className="w-10 h-10 rounded-full bg-emerald-600 text-white mx-auto flex items-center justify-center">
            <CheckIcon className="w-5 h-5" />
          </div>
          <div className="text-base font-extrabold text-emerald-900">
            Thanh toán thành công! Đã kích hoạt gói Pro
          </div>
          <p className="text-xs text-emerald-800 leading-relaxed">
            Tài khoản của bạn đã mở 20 phiên QR song song, không giới hạn ảnh, hẹn giờ tự kết thúc và Sync Desktop 2 chiều.
          </p>
        </div>
      ) : !order ? (
        <button
          type="button"
          disabled={creating}
          onClick={() => void handleCreateOrder(selectedMonths)}
          className="w-full h-11 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-bold transition cursor-pointer disabled:opacity-50"
        >
          {creating
            ? 'Đang tạo mã VietQR...'
            : `Thanh toán VietQR — ${formatVnd(totalAmount)}`}
        </button>
      ) : (
        <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-5 flex flex-col items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-white border border-stone-200 shadow-2xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={buildSePayQrUrl(order)}
                alt={`VietQR ${order.order_code}`}
                className="w-52 h-52 object-contain rounded-lg"
              />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              Đang chờ xác nhận từ SePay...
            </div>
          </div>

          <div className="md:col-span-7 space-y-2.5 text-xs">
            <div className="rounded-xl bg-white border border-stone-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-stone-500 font-medium">Ngân hàng</div>
                <div className="font-bold text-stone-900 mt-0.5">{order.bank_code}</div>
              </div>
              {order.account_holder && (
                <div className="text-right">
                  <div className="text-[11px] text-stone-500 font-medium">Chủ tài khoản</div>
                  <div className="font-bold text-stone-900 mt-0.5">{order.account_holder}</div>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white border border-stone-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-stone-500 font-medium">Số tài khoản</div>
                <div className="font-extrabold text-sm text-stone-900 tabular-nums mt-0.5">
                  {order.account_number}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy('acc', order.account_number)}
                className="h-8 px-2.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'acc' ? (
                  <>
                    <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <CopyLinkIcon className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>

            <div className="rounded-xl bg-white border border-stone-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-stone-500 font-medium">Số tiền chính xác</div>
                <div className="font-extrabold text-sm text-stone-900 tabular-nums mt-0.5">
                  {formatVnd(order.amount_vnd)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy('amt', String(order.amount_vnd))}
                className="h-8 px-2.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'amt' ? (
                  <>
                    <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <CopyLinkIcon className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-emerald-800 font-semibold">
                  Nội dung chuyển khoản (bắt buộc đúng)
                </div>
                <div className="font-extrabold text-sm tracking-wider text-emerald-950 tabular-nums mt-0.5">
                  {order.order_code}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy('code', order.order_code)}
                className="h-8 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'code' ? (
                  <>
                    <CheckIcon className="w-3.5 h-3.5" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <CopyLinkIcon className="w-3.5 h-3.5" />
                    Copy mã
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] text-stone-500 leading-relaxed pt-1">
              Mở app Ngân hàng bất kỳ và quét mã QR. Giữ nguyên nội dung{' '}
              <strong className="text-stone-800">{order.order_code}</strong> để hệ thống SePay nâng cấp tài khoản tự động.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
