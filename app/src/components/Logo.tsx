// شعار التطبيق: خط نبض بلون التطبيق
import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

export function LogoMark({ size = 36 }: { size?: number }) {
  useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M2 12h4l2.5-6 4 12 3-8 1.5 2H22" />
      </Svg>
    </View>
  );
}
