// زر يتفاعل مع اللمس: ينضغط شوية بنعومة (نابض) مع اهتزاز خفيف اختياري، مثل التطبيقات العالمية
import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptic as feel } from '@/lib/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const SPRING = { damping: 18, stiffness: 420, mass: 0.6 };

export type PressProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scale?: number; haptic?: 'light' | 'medium' | 'select' | false };

export function Press({ style, scale = 0.96, haptic = 'light', onPressIn, onPressOut, onPress, children, ...rest }: PressProps) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => { s.set(withSpring(scale, SPRING)); onPressIn?.(e); }}
      onPressOut={(e) => { s.set(withSpring(1, SPRING)); onPressOut?.(e); }}
      onPress={(e) => {
        if (haptic === 'light') feel.tap();
        else if (haptic === 'medium') feel.press();
        else if (haptic === 'select') feel.select();
        onPress?.(e);
      }}
      style={[style, a]}
    >
      {children as any}
    </AnimatedPressable>
  );
}
