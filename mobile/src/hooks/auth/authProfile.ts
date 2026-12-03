import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system/legacy';
import type { Session, User } from '@supabase/supabase-js';
import {
  isLikelyPhoneInput,
  mapAuthErrorMessage,
  normalizePhoneVN,
  sanitizeUsername,
} from '../../lib/authHelpers';
import { getSupabaseClient, isSupabaseReady } from '../../lib/supabase';
import type { DispatchLoadingAction } from '../useLoadingOverlay';
import type { AuthUserSummary } from '../../types';
import {
  MOBILE_OAUTH_REDIRECT_URI,
  type NotifyAuthFn,
  type ProfileUpdatePayload,
  type SignUpAccountPayload,
} from './authTypes';

interface UseAuthProfileParams {
  user: AuthUserSummary | null;
  setUser: Dispatch<SetStateAction<AuthUserSummary | null>>;
  notifyAuth: NotifyAuthFn;
  applyAuthenticatedSession: (
    session: Session | null,
    authUser: User | null,
    toastLabel?: string
  ) => Promise<boolean>;
  setAuthLoading: Dispatch<SetStateAction<boolean>>;
  dispatchLoadingRef: MutableRefObject<DispatchLoadingAction | undefined>;
}

export function useAuthProfile({
  user,
  setUser,
  notifyAuth,
  applyAuthenticatedSession,
  setAuthLoading,
  dispatchLoadingRef,
}: UseAuthProfileParams) {
  const signInWithIdentifier = useCallback(
    async (identifier: string, password: string): Promise<boolean> => {
      if (!isSupabaseReady()) {
        notifyAuth('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      const cleaned = identifier.trim();
      if (!cleaned || password.length < 6) {
        notifyAuth(
          'error',
          'Nhập Email / @tài khoản / SĐT và mật khẩu tối thiểu 6 ký tự.'
        );
        return false;
      }

      setAuthLoading(true);
      try {
        const client = getSupabaseClient();
        let targetEmail: string | null =
          cleaned.includes('@') && !cleaned.startsWith('@')
            ? cleaned.toLowerCase()
            : null;
        let targetPhone: string | null = isLikelyPhoneInput(cleaned)
          ? normalizePhoneVN(cleaned)
          : null;

        if (!targetEmail) {
          try {
            const { data } = await client.rpc('resolve_login_identifier', {
              p_identifier: cleaned,
            });
            const row = (Array.isArray(data) ? data[0] : data) as {
              resolved_email?: string | null;
              resolved_phone?: string | null;
            } | null;
            if (row?.resolved_email) targetEmail = row.resolved_email;
            if (!targetPhone && row?.resolved_phone) {
              targetPhone = row.resolved_phone;
            }
          } catch {
            // RPC unavailable if migration hasn't been pushed yet
          }
        }

        if (!targetEmail && !targetPhone) {
          notifyAuth(
            'error',
            'Không tìm thấy tài khoản khớp với tên tài khoản này.'
          );
          return false;
        }

        const res = targetEmail
          ? await client.auth.signInWithPassword({
              email: targetEmail,
              password,
            })
          : await client.auth.signInWithPassword({
              phone: targetPhone!,
              password,
            });

        if (res.error) {
          notifyAuth('error', mapAuthErrorMessage(res.error));
          return false;
        }

        return await applyAuthenticatedSession(
          res.data.session,
          res.data.user,
          `Chào mừng trở lại, ${res.data.user?.email || targetPhone || cleaned}!`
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

  const signUpAccount = useCallback(
    async (payload: SignUpAccountPayload): Promise<boolean> => {
      if (!isSupabaseReady()) {
        notifyAuth('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      const trimmedEmail = payload.email.trim().toLowerCase();
      const cleanedUsername = payload.username
        ? sanitizeUsername(payload.username)
        : '';
      const cleanedPhone = payload.phone
        ? normalizePhoneVN(payload.phone)
        : '';

      if (
        !trimmedEmail ||
        !trimmedEmail.includes('@') ||
        payload.password.length < 6
      ) {
        notifyAuth(
          'error',
          'Vui lòng nhập email hợp lệ và mật khẩu tối thiểu 6 ký tự.'
        );
        return false;
      }

      setAuthLoading(true);
      try {
        const client = getSupabaseClient();
        const res = await client.auth.signUp({
          email: trimmedEmail,
          password: payload.password,
          options: {
            emailRedirectTo: MOBILE_OAUTH_REDIRECT_URI,
            data: {
              full_name:
                payload.displayName?.trim() ||
                cleanedUsername ||
                trimmedEmail.split('@')[0],
              username: cleanedUsername || undefined,
              studio_name: payload.studioName?.trim() || undefined,
              phone: cleanedPhone || undefined,
            },
          },
        });

        if (res.error) {
          notifyAuth('error', mapAuthErrorMessage(res.error));
          return false;
        }

        if (!res.data.session || !res.data.user) {
          notifyAuth(
            'info',
            'Đã tạo tài khoản! Kiểm tra hộp thư hoặc dùng mã OTP Email để kích hoạt.'
          );
          return true;
        }

        return await applyAuthenticatedSession(
          res.data.session,
          res.data.user,
          `Đã tạo tài khoản @${cleanedUsername || trimmedEmail.split('@')[0]}!`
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

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload): Promise<boolean> => {
      if (!user || !isSupabaseReady()) return false;
      setAuthLoading(true);
      dispatchLoadingRef.current?.({
        type: 'SHOW',
        title: 'Đang lưu hồ sơ...',
        subtitle: 'Đang cập nhật thông tin tài khoản',
      });
      try {
        const client = getSupabaseClient();

        const uploadAvatarTask = async (): Promise<string | null> => {
          if (!payload.avatarLocalUri) return null;
          const base64 = await FileSystem.readAsStringAsync(
            payload.avatarLocalUri,
            { encoding: FileSystem.EncodingType.Base64 }
          );
          const avatarPath = `avatars/${user.id}/avatar_${Date.now()}.jpg`;
          const { error: uploadError } = await client.storage
            .from('shotdrop_photos')
            .upload(avatarPath, decode(base64), {
              contentType: 'image/jpeg',
              upsert: true,
            });
          if (uploadError) {
            throw new Error(
              `Không tải được ảnh đại diện: ${uploadError.message}`
            );
          }
          const { data: pubData } = client.storage
            .from('shotdrop_photos')
            .getPublicUrl(avatarPath);
          return pubData.publicUrl;
        };

        const rpcProfileTask = client.rpc('update_my_profile', {
          p_display_name: payload.displayName?.trim() || null,
          p_username: payload.username
            ? sanitizeUsername(payload.username)
            : null,
          p_studio_name: payload.studioName?.trim() ?? null,
          p_phone_or_zalo: payload.phoneOrZalo?.trim() ?? null,
        });

        const [uploadedAvatarUrl, profileRes] = await Promise.all([
          uploadAvatarTask(),
          rpcProfileTask,
        ]);

        const { data, error } = profileRes;
        if (error) {
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }

        if (uploadedAvatarUrl) {
          const { error: avatarRowErr } = await client
            .from('profiles')
            .update({ avatar_url: uploadedAvatarUrl })
            .eq('id', user.id);
          if (avatarRowErr) {
            notifyAuth('error', mapAuthErrorMessage(avatarRowErr));
            return false;
          }
          void client.auth
            .updateUser({ data: { avatar_url: uploadedAvatarUrl } })
            .catch(() => undefined);
        }

        const row = (Array.isArray(data) ? data[0] : data) as Record<
          string,
          unknown
        > | null;
        if (row || uploadedAvatarUrl) {
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: row
                    ? String(row.display_name || prev.displayName)
                    : prev.displayName,
                  username: row
                    ? (row.username as string | null) ?? prev.username
                    : prev.username,
                  studioName: row
                    ? (row.studio_name as string | null) ?? prev.studioName
                    : prev.studioName,
                  phoneOrZalo: row
                    ? (row.phone_or_zalo as string | null) ?? prev.phoneOrZalo
                    : prev.phoneOrZalo,
                  phone: row
                    ? (row.phone as string | null) ?? prev.phone
                    : prev.phone,
                  avatarUrl:
                    uploadedAvatarUrl ??
                    ((row?.avatar_url as string | null) ?? prev.avatarUrl),
                }
              : prev
          );
        }
        notifyAuth('success', 'Đã lưu hồ sơ Studio!');
        return true;
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
        dispatchLoadingRef.current?.({ type: 'HIDE' });
      }
    },
    [dispatchLoadingRef, notifyAuth, setAuthLoading, setUser, user]
  );

  return {
    signInWithIdentifier,
    signUpAccount,
    updateProfile,
  };
}
