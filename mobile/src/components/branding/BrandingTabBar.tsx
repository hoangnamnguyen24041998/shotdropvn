import React, { memo, useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { SessionBrandingStyles } from './sessionBrandingStyles';

export type BrandingTabKey = 'branding' | 'frame_led' | 'pin' | 'analytics';

const TABS: Array<{ key: BrandingTabKey; label: string }> = [
  { key: 'branding', label: 'Thương hiệu' },
  { key: 'frame_led', label: 'Khung & LED' },
  { key: 'pin', label: 'Mã PIN' },
  { key: 'analytics', label: 'Thống kê' },
];

interface TabButtonProps {
  tabKey: BrandingTabKey;
  label: string;
  active: boolean;
  modalStyles: SessionBrandingStyles;
  onSelect: (tab: BrandingTabKey) => void;
}

const TabButton = memo<TabButtonProps>(
  ({ tabKey, label, active, modalStyles, onSelect }) => {
    const handlePress = useCallback(() => onSelect(tabKey), [onSelect, tabKey]);
    return (
      <Pressable
        onPress={handlePress}
        style={[modalStyles.tabItem, active && modalStyles.tabItemActive]}
      >
        <Text
          style={[modalStyles.tabLabel, active && modalStyles.tabLabelActive]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
);

interface BrandingTabBarProps {
  activeTab: BrandingTabKey;
  modalStyles: SessionBrandingStyles;
  onSelectTab: (tab: BrandingTabKey) => void;
}

export const BrandingTabBar: React.FC<BrandingTabBarProps> = ({
  activeTab,
  modalStyles,
  onSelectTab,
}) => (
  <View style={modalStyles.tabBar}>
    {TABS.map((item) => (
      <TabButton
        key={item.key}
        tabKey={item.key}
        label={item.label}
        active={activeTab === item.key}
        modalStyles={modalStyles}
        onSelect={onSelectTab}
      />
    ))}
  </View>
);
