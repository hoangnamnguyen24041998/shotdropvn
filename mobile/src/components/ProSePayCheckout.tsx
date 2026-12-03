import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import { CheckIcon } from './Icons';
import { getSupabaseClient, isSupabaseReady } from '../lib/supabase';
import { colors, radii, spacing } from '../theme/tokens';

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

const FLEX_ONE_STYLE = { flex: 1 } as const;
const PRO_MONTHLY_PRICE_VND = 100000;
const DURATION_OPTIONS = [
  { months: 1, label: '1 tháng' },
  { months: 3, label: '3 tháng' },
  { months: 12, label: '12 tháng' },
] as const;

interface DurationOptionButtonProps {
  months: number;
  label: string;
  active: boolean;
  styles: ReturnType<typeof createStyles>;
  onSelect: (months: number) => void;
}

const DurationOptionButton = memo(function DurationOptionButton({
  months,
  label,
  active,
  styles,
  onSelect,
}: DurationOptionButtonProps) {
  const handlePress = useCallback(() => {
    onSelect(months);
  }, [months, onSelect]);

  return (
    <Pressable
      onPress={handlePress}
      style={[styles.durationBtn, active && styles.durationBtnActive]}
    >
      <Text style={[styles.durationLabel, active && styles.durationLabelActive]}>
        {label}
      </Text>
      <Text style={[styles.durationPrice, active && styles.durationPriceActive]}>
        {formatVnd(PRO_MONTHLY_PRICE_VND * months)}
      </Text>
    </Pressable>
  );
});

function formatVnd(amount: number): string {
  return `${amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

function buildSePayQrUrl(order: ProPaymentOrder): string {
  return (
    `https://qr.sepay.vn/img?acc=${encodeURIComponent(order.account_number)}` +
    `&bank=${encodeURIComponent(order.bank_code)}` +
    `&amount=${encodeURIComponent(String(order.amount_vnd))}` +
    `&des=${encodeURIComponent(order.order_code)}` +
    `&template=compact`
  );
}

interface ProSePayCheckoutProps {
  userId: string;
  isPro: boolean;
  themeVersion?: number;
  onUpgraded?: () => Promise<void>;
}

export const ProSePayCheckout: React.FC<ProSePayCheckoutProps> = ({
  userId,
  isPro,
  themeVersion = 0,
  onUpgraded,
}) => {
  const styles = useMemo(() => createStyles(), [themeVersion]);
  const [selectedMonths, setSelectedMonths] = useState<number>(1);
  const [order, setOrder] = useState<ProPaymentOrder | null>(null);
  const [creating, setCreating] = useState(false);
  const [savingQr, setSavingQr] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justPaid, setJustPaid] = useState(false);
  const onUpgradedRef = useRef(onUpgraded);
  onUpgradedRef.current = onUpgraded;

  const handleCreateOrder = useCallback(async (months: number) => {
    if (!isSupabaseReady()) {
      setErrorMsg('Chưa kết nối máy chủ Supabase.');
      return;
    }
    setCreating(true);
    setErrorMsg(null);
    setJustPaid(false);
    try {
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('create_pro_payment_order', {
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
      const msg = err instanceof Error ? err.message.trim() : '';
      setErrorMsg(msg || 'Lỗi tạo đơn thanh toán.');
    } finally {
      setCreating(false);
    }
  }, []);

  const orderId = order?.id ?? null;
  const orderStatus = order?.status ?? null;

  // Listen in real time + poll every 5s until SePay webhook confirms payment
  useEffect(() => {
    if (!orderId || orderStatus === 'paid' || !isSupabaseReady()) return;

    let active = true;
    let handled = false;
    const client = getSupabaseClient();
    const markPaid = () => {
      if (!active || handled) return;
      handled = true;
      setOrder((prev) => (prev ? { ...prev, status: 'paid' } : prev));
      setJustPaid(true);
      void onUpgradedRef.current?.();
    };

    const channel = client
      .channel(`mobile_pro_order_${orderId}`)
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

    const poll = setInterval(() => {
      void client
        .from('pro_payment_orders')
        .select('status')
        .eq('id', orderId)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.status === 'paid') {
            markPaid();
          }
        });
    }, 5000);

    return () => {
      active = false;
      clearInterval(poll);
      void client.removeChannel(channel);
    };
  }, [orderId, orderStatus]);

  const handleSaveQrToGallery = useCallback(async () => {
    if (!order || savingQr) return;
    setSavingQr(true);
    try {
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Cần quyền thư viện ảnh',
          'Vui lòng cấp quyền lưu ảnh để tải mã VietQR về máy.'
        );
        return;
      }
      const url = buildSePayQrUrl(order);
      const localPath = `${FileSystem.cacheDirectory}vietqr_${order.order_code}.png`;
      const dl = await FileSystem.downloadAsync(url, localPath);
      await MediaLibrary.saveToLibraryAsync(dl.uri);
      Alert.alert(
        'Đã lưu mã VietQR',
        'Mở app Ngân hàng của bạn và chọn "Quét QR từ thư viện ảnh" để thanh toán nhanh.'
      );
    } catch (err) {
      Alert.alert(
        'Không lưu được QR',
        err instanceof Error ? err.message : 'Vui lòng thử chụp màn hình hoặc sao chép thông tin chuyển khoản.'
      );
    } finally {
      setSavingQr(false);
    }
  }, [order, savingQr]);

  const handleShareTransferInfo = useCallback(async () => {
    if (!order) return;
    await Share.share({
      message:
        `Thanh toán ShotDropVN Pro (${order.months} tháng)\n` +
        `Ngân hàng: ${order.bank_code}\n` +
        `STK: ${order.account_number}\n` +
        (order.account_holder ? `Chủ TK: ${order.account_holder}\n` : '') +
        `Số tiền: ${order.amount_vnd}\n` +
        `Nội dung CK: ${order.order_code}`,
    });
  }, [order]);

  const totalAmount = PRO_MONTHLY_PRICE_VND * selectedMonths;

  const handleSelectMonths = useCallback((months: number) => {
    setSelectedMonths(months);
    setOrder(null);
    setJustPaid(false);
    setErrorMsg(null);
  }, []);

  const handlePressCreateOrder = useCallback(() => {
    void handleCreateOrder(selectedMonths);
  }, [handleCreateOrder, selectedMonths]);

  const handlePressSaveQr = useCallback(() => {
    void handleSaveQrToGallery();
  }, [handleSaveQrToGallery]);

  const handlePressShareTransfer = useCallback(() => {
    void handleShareTransferInfo();
  }, [handleShareTransferInfo]);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={FLEX_ONE_STYLE}>
          <Text style={styles.title}>
            {isPro ? 'Gia hạn gói Pro' : 'Thanh toán VietQR (SePay)'}
          </Text>
          <Text style={styles.subtitle}>
            Tự động nâng cấp Pro ngay sau khi chuyển khoản thành công
          </Text>
        </View>
        <View style={styles.priceBadge}>
          <Text style={styles.priceText}>100k/tháng</Text>
        </View>
      </View>

      <View style={styles.durationRow}>
        {DURATION_OPTIONS.map((opt) => (
          <DurationOptionButton
            key={opt.months}
            months={opt.months}
            label={opt.label}
            active={selectedMonths === opt.months}
            styles={styles}
            onSelect={handleSelectMonths}
          />
        ))}
      </View>

      {errorMsg ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : null}

      {justPaid || order?.status === 'paid' ? (
        <View style={styles.successBox}>
          <View style={styles.successIcon}>
            <CheckIcon size={18} color="#FFFFFF" />
          </View>
          <Text style={styles.successTitle}>
            Thanh toán thành công! Đã lên gói PRO
          </Text>
          <Text style={styles.successSub}>
            Tài khoản đã mở khoá 20 phiên QR, hẹn giờ tự kết thúc, không giới hạn ảnh và Sync Desktop.
          </Text>
        </View>
      ) : !order ? (
        <Pressable
          onPress={handlePressCreateOrder}
          disabled={creating}
          style={({ pressed }) => [
            styles.payBtn,
            creating && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          {creating ? (
            <ActivityIndicator size="small" color={colors.textInverse} />
          ) : (
            <Text style={styles.payBtnText}>
              Tạo mã VietQR — {formatVnd(totalAmount)}
            </Text>
          )}
        </Pressable>
      ) : (
        <View style={styles.qrSection}>
          <View style={styles.qrFrame}>
            <Image
              source={{ uri: buildSePayQrUrl(order) }}
              style={styles.qrImage}
              resizeMode="contain"
            />
          </View>

          <View style={styles.waitingPill}>
            <View style={styles.waitingDot} />
            <Text style={styles.waitingText}>
              Đang chờ SePay xác nhận chuyển khoản...
            </Text>
          </View>

          <View style={styles.infoBox}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Ngân hàng</Text>
              <Text style={styles.infoValue} selectable>
                {order.bank_code}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Số tài khoản</Text>
              <Text style={styles.infoValue} selectable>
                {order.account_number}
              </Text>
            </View>
            {order.account_holder ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Chủ tài khoản</Text>
                <Text style={styles.infoValue} selectable>
                  {order.account_holder}
                </Text>
              </View>
            ) : null}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Số tiền</Text>
              <Text style={styles.infoValue} selectable>
                {formatVnd(order.amount_vnd)}
              </Text>
            </View>
            <View style={[styles.infoRow, styles.memoRow]}>
              <Text style={styles.memoLabel}>Nội dung CK</Text>
              <Text style={styles.memoValue} selectable>
                {order.order_code}
              </Text>
            </View>
          </View>

          <View style={styles.qrActionRow}>
            <Pressable
              onPress={handlePressSaveQr}
              disabled={savingQr}
              style={({ pressed }) => [
                styles.secondaryActionBtn,
                savingQr && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryActionText}>
                {savingQr ? 'Đang lưu...' : 'Lưu ảnh QR'}
              </Text>
            </Pressable>
            <Pressable
              onPress={handlePressShareTransfer}
              style={({ pressed }) => [
                styles.secondaryActionBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryActionText}>Chia sẻ / Chép mã</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
};

function createStyles() {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    title: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
      lineHeight: 17,
    },
    priceBadge: {
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
      borderRadius: radii.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    priceText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: colors.liveDark,
    },
    durationRow: {
      flexDirection: 'row',
      gap: 8,
    },
    durationBtn: {
      flex: 1,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.subtle,
      paddingVertical: 9,
      paddingHorizontal: 8,
      alignItems: 'center',
      gap: 2,
    },
    durationBtnActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    durationLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    durationLabelActive: {
      color: colors.textInverse,
    },
    durationPrice: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    durationPriceActive: {
      color: colors.textInverse,
      opacity: 0.88,
    },
    errorBox: {
      backgroundColor: colors.errorSoft,
      borderWidth: 1,
      borderColor: colors.errorBorder,
      borderRadius: radii.md,
      padding: 10,
    },
    errorText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.error,
      lineHeight: 18,
    },
    successBox: {
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
      borderRadius: radii.md,
      padding: 16,
      alignItems: 'center',
      gap: 6,
    },
    successIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.live,
      alignItems: 'center',
      justifyContent: 'center',
    },
    successTitle: {
      fontSize: 14.5,
      fontWeight: '800',
      color: colors.liveDark,
      textAlign: 'center',
    },
    successSub: {
      fontSize: 12,
      color: colors.liveDark,
      textAlign: 'center',
      lineHeight: 17,
    },
    payBtn: {
      height: 46,
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    payBtnText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textInverse,
    },
    qrSection: {
      alignItems: 'center',
      gap: 12,
    },
    qrFrame: {
      backgroundColor: '#FFFFFF',
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
    },
    qrImage: {
      width: 210,
      height: 210,
    },
    waitingPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radii.pill,
      backgroundColor: colors.warningSoft,
    },
    waitingDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.warning,
    },
    waitingText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.warning,
    },
    infoBox: {
      width: '100%',
      backgroundColor: colors.subtle,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 8,
    },
    infoRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    infoLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    infoValue: {
      fontSize: 13,
      color: colors.textPrimary,
      fontWeight: '800',
    },
    memoRow: {
      marginTop: 4,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    memoLabel: {
      fontSize: 12,
      color: colors.liveDark,
      fontWeight: '700',
    },
    memoValue: {
      fontSize: 14,
      color: colors.liveDark,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
    qrActionRow: {
      width: '100%',
      flexDirection: 'row',
      gap: 8,
    },
    secondaryActionBtn: {
      flex: 1,
      height: 40,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryActionText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    disabled: {
      opacity: 0.5,
    },
    pressed: {
      opacity: 0.82,
    },
  });
}
