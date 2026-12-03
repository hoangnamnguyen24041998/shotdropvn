export interface ProPaymentOrder {
  id: string;
  user_id: string;
  order_code: string;
  plan: 'pro';
  months: number;
  amount_vnd: number;
  status: 'pending' | 'paid' | 'expired' | 'cancelled';
  bank_code: string;
  account_number: string;
  account_holder: string;
  expires_at: string;
}

export const PRO_MONTHLY_PRICE_VND = 100000;

export const DURATION_OPTIONS = [
  { months: 1, label: '1 tháng' },
  { months: 3, label: '3 tháng' },
  { months: 12, label: '12 tháng' },
] as const;

export function formatVnd(amount: number): string {
  return `${amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

export function buildSePayQrUrl(order: ProPaymentOrder): string {
  return (
    `https://qr.sepay.vn/img?acc=${encodeURIComponent(order.account_number)}` +
    `&bank=${encodeURIComponent(order.bank_code)}` +
    `&amount=${encodeURIComponent(String(order.amount_vnd))}` +
    `&des=${encodeURIComponent(order.order_code)}` +
    `&template=compact`
  );
}

export function buildShareTransferMessage(order: ProPaymentOrder): string {
  return (
    `Thanh toán ShotDropVN Pro (${order.months} tháng)\n` +
    `Ngân hàng: ${order.bank_code}\n` +
    `STK: ${order.account_number}\n` +
    (order.account_holder ? `Chủ TK: ${order.account_holder}\n` : '') +
    `Số tiền: ${order.amount_vnd}\n` +
    `Nội dung CK: ${order.order_code}`
  );
}
