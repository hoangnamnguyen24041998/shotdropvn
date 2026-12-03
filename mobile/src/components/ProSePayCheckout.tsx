import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Share,
  Text,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import { CheckIcon } from './Icons';
import { getSupabaseClient, isSupabaseReady } from '../lib/supabase';
import { colors } from '../theme/tokens';
import {
  createProSePayStyles,
  type ProSePayStyles,
} from './checkout/proSePayStyles';
import {
  buildSePayQrUrl,
  buildShareTransferMessage,
  DURATION_OPTIONS,
  formatVnd,
  PRO_MONTHLY_PRICE_VND,
  type ProPaymentOrder,
} from './checkout/sepayOrderHelpers';

export type { ProPaymentOrder } from './checkout/sepayOrderHelpers';

const FLEX_ONE_STYLE = { flex: 1 } as const;

interface DurationOptionButtonProps {
  months: number;
  label: string;
  active: boolean;
  styles: ProSePayStyles;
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
  const styles = useMemo(() => createProSePayStyles(), [themeVersion]);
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
      message: buildShareTransferMessage(order),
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
