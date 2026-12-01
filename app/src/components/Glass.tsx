// زجاج iOS 26 (Liquid Glass) إذا متوفر، وبالأجهزة الأقدم ضبابية، وبالباقي لون عادي
import React from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

let liquid = false;
try { liquid = Platform.OS === 'ios' && isLiquidGlassAvailable(); } catch { liquid = false; }
export const hasLiquidGlass = () => liquid;

export function Glass({ style, children, interactive, tint, fallback = 'card' }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode; interactive?: boolean; tint?: string; fallback?: 'card' | 'blur' }) {
  const { scheme } = useTheme();
  if (liquid) {
    return <GlassView glassEffectStyle="regular" isInteractive={interactive} tintColor={tint} colorScheme={scheme} style={[{ overflow: 'hidden' }, style]}>{children}</GlassView>;
  }
  if (Platform.OS === 'ios' && fallback === 'blur') {
    return <BlurView intensity={60} tint={scheme === 'dark' ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'} style={[{ overflow: 'hidden' }, style]}>{children}</BlurView>;
  }
  return <View style={[{ backgroundColor: colors.card }, style]}>{children}</View>;
}
