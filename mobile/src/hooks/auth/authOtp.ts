import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  mapAuthErrorMessage,
  normalizePhoneVN,
} from '../../lib/authHelpers';
import { getSupabaseClient, isSupabaseReady } from '../../lib/supabase';
import {
  MOBILE_OAUTH_REDIRECT_URI,
  type NotifyAuthFn,
} from './authTypes';

interface UseAuthOtpParams {
  notifyAuth: NotifyAuthFn;
  applyAuthenticatedSession: (
    session: Session | null,
    authUser: User | null,
    toastLabel?: string
  ) => Promise<boolean>;
  setAuthLoading: Dispatch<SetStateAction<boolean>>;
}

export function useAuthOtp({
  notifyAuth,
  applyAuthenticatedSession,
  setAuthLoading,
}: UseAuthOtpParams) {
  const sendPhoneOtp = useCallback(
    async (rawPhone: string): Promise<{ ok: boolean; normalized: string }> => {
      const normalized = normalizePhoneVN(rawPhone);
      if (!isSupabaseReady()) {
        notifyAuth('error', 'Chưa cấu hình Supabase.');
        return { ok: false, normalized };
      }
      if (!normalized || normalized.length < 10) {
        notifyAuth(
          'error',
          'Số điện thoại không hợp lệ (ví dụ: 0912345678).'
        );
        return { ok: false, normalized };
      }

      setAuthLoading(true);
      try {
        const { error } = await getSupabaseClient().auth.signInWithOtp({
          phone: normalized,
        });
        if (error) {
          notifyAuth('error', mapAuthErrorMessage(error));
          return { ok: false, normalized };
        }
        notifyAuth('info', `Đã gửi mã OTP tới ${normalized}`);
        return { ok: true, normalized };
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return { ok: false, normalized };
      } finally {
        setAuthLoading(false);
      }
    },
    [notifyAuth, setAuthLoading]
  );

  const verifyPhoneOtp = useCallback(
    async (rawPhone: string, token: string): Promise<boolean> => {
      const normalized = normalizePhoneVN(rawPhone);
      const otp = token.trim();
      if (!normalized || otp.length < 6) {
        notifyAuth('error', 'Vui lòng nhập đủ 6 chữ số OTP.');
        return false;
      }

      setAuthLoading(true);
      try {
        const { data, error } = await getSupabaseClient().auth.verifyOtp({
          phone: normalized,
          token: otp,
          type: 'sms',
        });
        if (error) {
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }
        return await applyAuthenticatedSession(
          data.session,
          data.user,
          `Đã xác thực SĐT ${normalized}!`
        );
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, notifyAuth, setAuthLoading]
  );

  const sendEmailOtp = useCallback(
    async (rawEmail: string): Promise<boolean> => {
      const email = rawEmail.trim().toLowerCase();
      if (!isSupabaseReady()) {
        notifyAuth('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      if (!email || !email.includes('@')) {
        notifyAuth('error', 'Vui lòng nhập địa chỉ email hợp lệ.');
        return false;
      }

      setAuthLoading(true);
      try {
        const { error } = await getSupabaseClient().auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: MOBILE_OAUTH_REDIRECT_URI,
          },
        });
        if (error) {
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }
        notifyAuth('info', `Đã gửi mã OTP / link đăng nhập tới ${email}`);
        return true;
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [notifyAuth, setAuthLoading]
  );

  const verifyEmailOtp = useCallback(
    async (rawEmail: string, token: string): Promise<boolean> => {
      const email = rawEmail.trim().toLowerCase();
      const otp = token.trim();
      if (!email || otp.length < 6) {
        notifyAuth('error', 'Vui lòng nhập đủ mã OTP trong email.');
        return false;
      }

      setAuthLoading(true);
      try {
        const { data, error } = await getSupabaseClient().auth.verifyOtp({
          email,
          token: otp,
          type: 'email',
        });
        if (error) {
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }
        return await applyAuthenticatedSession(
          data.session,
          data.user,
          `Đã đăng nhập: ${email}`
        );
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, notifyAuth, setAuthLoading]
  );

  const sendPasswordReset = useCallback(
    async (identifier: string): Promise<boolean> => {
      if (!isSupabaseReady()) return false;
      let targetEmail = identifier.trim().toLowerCase();
      if (!targetEmail) {
        notifyAuth('error', 'Nhập email hoặc @tài khoản để đặt lại mật khẩu.');
        return false;
      }

      setAuthLoading(true);
      try {
        const client = getSupabaseClient();
        if (!targetEmail.includes('@') || targetEmail.startsWith('@')) {
          try {
            const { data } = await client.rpc('resolve_login_identifier', {
              p_identifier: targetEmail,
            });
            const row = (Array.isArray(data) ? data[0] : data) as {
              resolved_email?: string | null;
            } | null;
            if (row?.resolved_email) {
              targetEmail = row.resolved_email;
            }
          } catch {
            // Ignore lookup failure
          }
        }
        if (!targetEmail.includes('@')) {
          notifyAuth(
            'error',
            'Không tìm thấy email liên kết với tài khoản này.'
          );
          return false;
        }
        const { error } = await client.auth.resetPasswordForEmail(targetEmail, {
          redirectTo: MOBILE_OAUTH_REDIRECT_URI,
        });
        if (error) {
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }
        notifyAuth(
          'success',
          `Đã gửi email đặt lại mật khẩu tới ${targetEmail}`
        );
        return true;
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [notifyAuth, setAuthLoading]
  );

  return {
    sendPhoneOtp,
    verifyPhoneOtp,
    sendEmailOtp,
    verifyEmailOtp,
    sendPasswordReset,
  };
}
