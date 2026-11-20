export type OAuthProviderId = 'google';
export type PlanTier = 'free' | 'pro';

export interface WebAuthProfile {
  id: string;
  email: string;
  displayName: string;
  username?: string | null;
  phone?: string | null;
  studioName?: string | null;
  phoneOrZalo?: string | null;
  avatarUrl?: string | null;
  authMethod?: string | null;
}

export interface WebEntitlements {
  plan: PlanTier;
  status: 'active' | 'expired';
  maxActiveSessions: number;
  maxPhotosPerSession: number | null;
  allowDesktopSync: boolean;
  allowWatermarkOff: boolean;
  expiresAt?: string | null;
}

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
  sepay_transaction_id?: string | null;
  paid_amount?: number | null;
  paid_at?: string | null;
  expires_at: string;
  created_at: string;
}

export const PRO_MONTHLY_PRICE_VND = 100000;

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(amount)}đ`;
}

export function buildSePayQrUrl(order: {
  bank_code: string;
  account_number: string;
  amount_vnd: number;
  order_code: string;
}): string {
  const params = new URLSearchParams({
    acc: order.account_number,
    bank: order.bank_code,
    amount: String(order.amount_vnd),
    des: order.order_code,
    template: 'compact',
  });
  return `https://qr.sepay.vn/img?${params.toString()}`;
}

export function normalizePhoneVN(raw: string): string {
  const cleaned = raw.replace(/[^0-9+]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.startsWith('84') && cleaned.length >= 10) return `+${cleaned}`;
  if (cleaned.startsWith('0') && cleaned.length >= 9) {
    return `+84${cleaned.slice(1)}`;
  }
  return `+${cleaned}`;
}

export function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

export function isLikelyPhoneInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@')) return false;
  return /^\+?[0-9\s.-]{9,15}$/.test(trimmed);
}

export async function isOAuthProviderEnabled(
  supabaseUrl: string,
  anonKey: string,
  provider: 'google'
): Promise<{ checked: boolean; enabled: boolean }> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return { checked: false, enabled: true };
    const json = (await res.json()) as { external?: Record<string, boolean> };
    return {
      checked: true,
      enabled: Boolean(json?.external?.[provider]),
    };
  } catch {
    return { checked: false, enabled: true };
  }
}

export function mapAuthErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Lỗi xác thực.');
  const lower = raw.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Tài khoản hoặc mật khẩu chưa chính xác.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email chưa được xác nhận. Hãy kiểm tra hộp thư hoặc dùng OTP Email.';
  }
  if (lower.includes('user already registered')) {
    return 'Email hoặc tài khoản này đã được đăng ký.';
  }
  if (lower.includes('unsupported phone provider') || lower.includes('sms provider')) {
    return 'Nhà cung cấp SMS OTP chưa được bật trên Supabase. Vui lòng bật SMS provider hoặc dùng Email / Google.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'Phương thức OAuth này chưa được kích hoạt trên Supabase Dashboard.';
  }
  if (lower.includes('token has expired') || lower.includes('invalid otp')) {
    return 'Mã OTP đã hết hạn hoặc không hợp lệ.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Thao tác quá nhanh — vui lòng thử lại sau 60 giây.';
  }
  return raw;
}
