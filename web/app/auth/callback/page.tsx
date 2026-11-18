'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { mapAuthErrorMessage } from '@/lib/authHelpers';

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState('Đang hoàn tất xác thực tài khoản...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function finalizeAuth() {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(
          window.location.hash.replace(/^#/, '')
        );

        const errDesc =
          searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error');

        if (errDesc) {
          if (mounted) setErrorMsg(mapAuthErrorMessage(errDesc));
          return;
        }

        const code = searchParams.get('code');
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            if (mounted) setErrorMsg(mapAuthErrorMessage(error));
            return;
          }
          if (mounted) {
            setMessage('Xác thực thành công! Đang chuyển về Studio...');
            router.replace('/');
          }
          return;
        }

        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) {
            if (mounted) setErrorMsg(mapAuthErrorMessage(error));
            return;
          }
          if (mounted) {
            setMessage('Xác thực thành công! Đang chuyển về Studio...');
            router.replace('/');
          }
          return;
        }

        const { data } = await supabase.auth.getSession();
        if (data.session) {
          router.replace('/');
          return;
        }

        if (mounted) {
          setErrorMsg('Không tìm thấy mã xác thực trong đường dẫn.');
        }
      } catch (err) {
        if (mounted) {
          setErrorMsg(mapAuthErrorMessage(err));
        }
      }
    }

    void finalizeAuth();
    return () => {
      mounted = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-stone-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-sm p-7 text-center space-y-4">
        <div className="flex justify-center">
          <Image
            src="/icon.png"
            alt="ShotDropVN"
            width={44}
            height={44}
            unoptimized
            className="rounded-xl"
          />
        </div>

        <h1 className="text-lg font-extrabold tracking-tight text-stone-900">
          {errorMsg ? 'Không thể hoàn tất đăng nhập' : 'ShotDropVN Studio Auth'}
        </h1>

        <p className="text-sm text-stone-600 leading-relaxed">
          {errorMsg || message}
        </p>

        {errorMsg && (
          <Link
            href="/"
            className="inline-flex items-center justify-center h-10 px-5 rounded-full bg-stone-900 hover:bg-black text-white text-xs font-bold transition"
          >
            Quay lại trang chủ
          </Link>
        )}
      </div>
    </div>
  );
}
