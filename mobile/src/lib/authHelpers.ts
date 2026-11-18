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
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      signal: controller.signal,
    });
    clearTimeout(timer);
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

export function parseOAuthCallbackUrl(url: string): {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  errorDescription?: string;
} {
  try {
    const [baseAndQuery, hashPart = ''] = url.split('#');
    const queryIdx = baseAndQuery.indexOf('?');
    const queryStr = queryIdx >= 0 ? baseAndQuery.slice(queryIdx + 1) : '';
    const queryParams = new URLSearchParams(queryStr);
    const hashParams = new URLSearchParams(hashPart);

    const code = queryParams.get('code') || undefined;
    const accessToken =
      hashParams.get('access_token') ||
      queryParams.get('access_token') ||
      undefined;
    const refreshToken =
      hashParams.get('refresh_token') ||
      queryParams.get('refresh_token') ||
      undefined;
    const errorDescription =
      queryParams.get('error_description') ||
      hashParams.get('error_description') ||
      queryParams.get('error') ||
      hashParams.get('error') ||
      undefined;

    return { code, accessToken, refreshToken, errorDescription };
  } catch {
    return {};
  }
}

export function mapAuthErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Lỗi xác thực.');
  const lower = raw.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Tài khoản hoặc mật khẩu chưa chính xác.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email chưa được xác nhận. Vui lòng kiểm tra hộp thư hoặc dùng OTP Email.';
  }
  if (lower.includes('user already registered')) {
    return 'Email hoặc tài khoản này đã được đăng ký trước đó.';
  }
  if (lower.includes('unsupported phone provider') || lower.includes('sms provider')) {
    return 'Nhà cung cấp SMS OTP chưa được bật trên Supabase. Vui lòng bật Twilio/MessageBird hoặc dùng Email / Google.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'Phương thức đăng nhập OAuth này chưa được kích hoạt trên Supabase Dashboard.';
  }
  if (lower.includes('token has expired') || lower.includes('invalid otp')) {
    return 'Mã OTP đã hết hạn hoặc không hợp lệ. Vui lòng gửi lại mã mới.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Bạn thao tác hơi nhanh — vui lòng đợi khoảng 60 giây rồi thử lại.';
  }
  return raw;
}
