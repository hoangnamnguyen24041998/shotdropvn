import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, QrCode } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { ProPaymentOrder } from '../types/shotdrop';

const PRO_MONTHLY_PRICE_VND = 100000;
const DURATION_OPTIONS = [
  { months: 1, label: '1 tháng' },
  { months: 3, label: '3 tháng' },
  { months: 12, label: '12 tháng' },
] as const;

const VND_FORMATTER = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
});

function formatVnd(amount: number): string {
  return `${VND_FORMATTER.format(amount)}đ`;
}

function buildSePayQrUrl(order: ProPaymentOrder): string {
  const params = new URLSearchParams({
    acc: order.account_number,
    bank: order.bank_code,
    amount: String(order.amount_vnd),
    des: order.order_code,
    template: 'compact',
  });
  return `https://qr.sepay.vn/img?${params.toString()}`;
}

interface ProSePayCheckoutProps {
  userId: string;
  isPro: boolean;
  onUpgraded?: () => Promise<void>;
}

export const ProSePayCheckout: React.FC<ProSePayCheckoutProps> = ({
  userId,
  isPro,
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
        setErrorMsg('Không nhận được mã đơn thanh toán.');
        return;
      }
      setOrder(row);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo đơn thanh toán.');
    } finally {
      setCreating(false);
    }
  }, []);

  const orderId = order?.id ?? null;
  const isOrderPaid = order?.status === 'paid';

  useEffect(() => {
    if (!orderId || isOrderPaid) return;
    let alive = true;

    const markPaid = () => {
      if (!alive) return;
      setOrder((prev) => (prev ? { ...prev, status: 'paid' } : prev));
      setJustPaid(true);
      void onUpgradedRef.current?.();
    };

    const channel = supabase
      .channel(`desktop_pro_order_${orderId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'pro_payment_orders',
          filter: `id=eq.${orderId}`,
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
        .eq('id', orderId)
        .maybeSingle()
        .then(({ data }) => {
          if (alive && data?.status === 'paid') {
            markPaid();
          }
        });
    }, 5000);

    return () => {
      alive = false;
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [isOrderPaid, orderId]);

  const totalAmount = PRO_MONTHLY_PRICE_VND * selectedMonths;

  return (
    <div className="studio-card rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[14px] font-bold text-[#111110] flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-[#16A34A]" strokeWidth={2} />
            {isPro ? 'Gia hạn gói Pro qua SePay' : 'Thanh toán nâng cấp Pro (VietQR)'}
          </div>
          <p className="text-[11.5px] text-[#686761] mt-0.5">
            Quét VietQR — tự động lên gói Pro ngay sau khi chuyển khoản.
          </p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] text-[#166534] text-[11px] font-bold tabular-nums shrink-0">
          100k/tháng
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {DURATION_OPTIONS.map((opt) => {
          const active = selectedMonths === opt.months;
          return (
            <button
              key={opt.months}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setSelectedMonths(opt.months);
                setOrder(null);
                setJustPaid(false);
                setErrorMsg(null);
              }}
              className={`rounded-xl border px-2.5 py-2 text-center transition-colors cursor-pointer ${
                active
                  ? 'bg-[#111110] border-[#111110] text-white'
                  : 'bg-[#FAFAF8] border-[#E4E4E0] text-[#111110] hover:bg-[#EFEFEC]'
              }`}
            >
              <div className="text-[12px] font-bold">{opt.label}</div>
              <div
                className={`text-[11px] tabular-nums ${
                  active ? 'text-[#D6D6D1]' : 'text-[#686761]'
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
          className="rounded-xl bg-[#FEE2E2] border border-[#FECACA] px-3.5 py-2.5 text-[12px] font-semibold text-[#DC2626]"
        >
          {errorMsg}
        </div>
      )}

      {justPaid || order?.status === 'paid' ? (
        <div className="rounded-xl bg-[#DCFCE7] border border-[#86EFAC] p-4 text-center space-y-1.5">
          <CheckCircle2 className="w-7 h-7 text-[#16A34A] mx-auto" strokeWidth={2} />
          <div className="text-[13.5px] font-bold text-[#166534]">
            Thanh toán thành công! Đã kích hoạt gói Pro
          </div>
          <p className="text-[11.5px] text-[#166534]">
            Tài khoản đã mở tối đa 20 phiên QR, hẹn giờ tự kết thúc và Sync Desktop 2 chiều.
          </p>
        </div>
      ) : !order ? (
        <button
          type="button"
          disabled={creating}
          onClick={() => void handleCreateOrder(selectedMonths)}
          className="w-full h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
        >
          {creating
            ? 'Đang tạo mã VietQR...'
            : `Tạo mã VietQR — ${formatVnd(totalAmount)}`}
        </button>
      ) : (
        <div className="rounded-xl bg-[#FAFAF8] border border-[#E4E4E0] p-4 space-y-3">
          <div className="flex flex-col items-center gap-2">
            <div className="p-2 rounded-xl bg-white border border-[#E4E4E0]">
              <img
                src={buildSePayQrUrl(order)}
                alt={`VietQR ${order.order_code}`}
                width={192}
                height={192}
                className="w-48 h-48 object-contain rounded-lg"
              />
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-[11px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] animate-pulse" />
              Đang chờ SePay xác nhận tự động...
            </span>
          </div>

          <div className="space-y-1.5 text-[12px]">
            <div className="flex items-center justify-between bg-white rounded-lg border border-[#E4E4E0] px-3 py-2">
              <span className="text-[#686761]">Ngân hàng</span>
              <span className="font-bold text-[#111110]">
                {order.bank_code}
                {order.account_holder ? ` • ${order.account_holder}` : ''}
              </span>
            </div>

            <div className="flex items-center justify-between bg-white rounded-lg border border-[#E4E4E0] px-3 py-2">
              <span className="text-[#686761]">Số tài khoản</span>
              <button
                type="button"
                aria-label="Sao chép số tài khoản"
                onClick={() => void handleCopy('acc', order.account_number)}
                className="inline-flex items-center gap-1.5 font-bold text-[#111110] tabular-nums cursor-pointer"
              >
                <span>{order.account_number}</span>
                {copiedKey === 'acc' ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" strokeWidth={2.2} />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#686761]" strokeWidth={1.9} />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between bg-white rounded-lg border border-[#E4E4E0] px-3 py-2">
              <span className="text-[#686761]">Số tiền</span>
              <span className="font-bold text-[#111110] tabular-nums">
                {formatVnd(order.amount_vnd)}
              </span>
            </div>

            <div className="flex items-center justify-between bg-[#DCFCE7] rounded-lg border border-[#86EFAC] px-3 py-2">
              <span className="text-[#166534] font-semibold">Nội dung CK</span>
              <button
                type="button"
                aria-label="Sao chép nội dung chuyển khoản"
                onClick={() => void handleCopy('code', order.order_code)}
                className="inline-flex items-center gap-1.5 font-extrabold text-[#166534] tracking-wider tabular-nums cursor-pointer"
              >
                <span>{order.order_code}</span>
                {copiedKey === 'code' ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" strokeWidth={2.4} />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#166534]" strokeWidth={2} />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
