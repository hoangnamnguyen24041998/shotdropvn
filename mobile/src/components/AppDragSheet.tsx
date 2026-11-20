import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  StyleProp,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import DragSheet, { type DragSheetRef } from 'react-native-drag-sheet';
import { colors, radii } from '../theme/tokens';

const DEFAULT_SNAP_POINTS = [0.78];

interface AppDragSheetProps {
  visible: boolean;
  onClose: () => void;
  snapPoints?: number[];
  initialSnapIndex?: number;
  preventDismiss?: boolean;
  zIndex?: number;
  contentContainerStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Reusable declarative wrapper around `react-native-drag-sheet`
 * syncing `visible`/`onClose`, Android back button, theme colors,
 * and visible snap height for scrollable sheet bodies + sticky footers.
 */
export const AppDragSheet: React.FC<AppDragSheetProps> = ({
  visible,
  onClose,
  snapPoints = DEFAULT_SNAP_POINTS,
  initialSnapIndex = 0,
  preventDismiss = false,
  zIndex = 5000,
  contentContainerStyle,
  children,
}) => {
  const sheetRef = useRef<DragSheetRef>(null);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const { height: windowHeight } = useWindowDimensions();

  const snapPointsKey = snapPoints.join(',');
  const sortedPoints = useMemo(() => {
    const parsed = snapPointsKey
      ? snapPointsKey
          .split(',')
          .map(Number)
          .filter((n) => Number.isFinite(n) && n > 0)
      : DEFAULT_SNAP_POINTS;
    const src = parsed.length ? parsed : DEFAULT_SNAP_POINTS;
    return [...src].sort((a, b) => b - a);
  }, [snapPointsKey]);

  const safeInitialIndex = Math.max(
    0,
    Math.min(initialSnapIndex, sortedPoints.length - 1)
  );
  const [snapIndex, setSnapIndex] = useState<number>(safeInitialIndex);

  useEffect(() => {
    if (visible) {
      setSnapIndex(safeInitialIndex);
      sheetRef.current?.open(safeInitialIndex);
    } else if (sheetRef.current?.isOpen()) {
      sheetRef.current.close();
    }
  }, [safeInitialIndex, visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!preventDismiss) {
        onCloseRef.current();
      }
      return true;
    });
    return () => sub.remove();
  }, [preventDismiss, visible]);

  const containerStyle = useMemo(
    () => ({ zIndex, elevation: 24 }),
    [zIndex]
  );

  const handleSnapIndexChange = useCallback((idx: number) => {
    if (idx >= 0) {
      setSnapIndex(idx);
    }
  }, []);

  const handleOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen && visibleRef.current) {
      onCloseRef.current();
    }
  }, []);

  const activeFraction =
    sortedPoints[snapIndex] ?? sortedPoints[safeInitialIndex] ?? 0.78;
  // DragSheet handle area is 28px tall; size body cleanly to visible snap height
  const bodyHeight = Math.max(240, Math.floor(windowHeight * activeFraction) - 28);
  const bodyStyle = useMemo(
    () => [{ height: bodyHeight }, contentContainerStyle],
    [bodyHeight, contentContainerStyle]
  );

  return (
    <DragSheet
      ref={sheetRef}
      snapPoints={sortedPoints}
      initialSnapIndex={null}
      allowDragToClose={!preventDismiss}
      closeOnBackdropPress={!preventDismiss}
      allowDragDown={!preventDismiss}
      backgroundColor={colors.surface}
      borderRadius={radii.xl}
      showHandle
      handleColor={colors.borderStrong}
      backdropColor="rgba(17, 17, 16, 0.52)"
      speed="fast"
      containerStyle={containerStyle}
      onSnapIndexChange={handleSnapIndexChange}
      onOpenChange={handleOpenChange}
    >
      <View style={bodyStyle}>
        {children}
      </View>
    </DragSheet>
  );
};
