// شريط التبويبات السفلي بنفس شكل التصميم المعتمد
import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { T } from './ui';
import { colors, dir } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { Glass, hasLiquidGlass } from './Glass';

export const ICONS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  files: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
  members: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c1-3.5 3.8-5 7-5s6 1.5 7 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.4 2.2 4 5',
  broadcast: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 9a3 3 0 0 1 0 6M18 6a7 7 0 0 1 0 12',
  stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  calendar: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4',
  progress: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  followup: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
  library: 'M4 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM14 5.5l4-1.2 3.3 13.7-4 1.2zM10 8h0',
  more: 'M5 12h.01M12 12h.01M19 12h.01M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
  community: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c.8-3.2 3.2-5 6-5s5.2 1.8 6 5M14.5 15.3c.5-.2 1-.3 1.5-.3 2.8 0 5.2 1.8 6 5'
};
const FILLABLE = new Set(['home', 'chat', 'files', 'account']);
// التبويبات اللي محتواها يمر تحت الشريط الزجاجي (حتى يبين الزجاج فعلاً)، والباقي (المحادثة والمجتمع) الشريط تحتها
const OVERLAY = new Set(['index', 'schedule', 'progress', 'account', 'members', 'followup', 'more']);
const barPad = (bottom: number) => Math.max(bottom - 6, 8);

// المسافة اللي تحتاجها الشاشة أسفل المحتوى حتى ما يختفي آخره تحت الشريط العائم
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return hasLiquidGlass() ? 64 + barPad(insets.bottom) + 16 : 0;
}

export function TabBar({ state, descriptors, navigation, emitter, navigateToTab, badges = {} }: any) {
  useTheme();
  const insets = useSafeAreaInsets();
  const floating = hasLiquidGlass();
  // iOS 26: شريط زجاجي عائم بشكل كبسولة (Liquid Glass) مثل تطبيقات آبل وتيليجرام
  const items = state.routes.map((route: any, i: number) => {
        const { options } = descriptors[route.key];
        if (options.href === null) return null;
        const focused = state.index === i;
        const icon = options.tabBarIconName as string;
        const color = focused ? colors.text : colors.faint;
        const badge = badges[route.name];
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={options.title}
            onPress={() => {
              // expo-router الجديد يعطي emitter و navigateToTab بدل navigation
              const ev = (emitter ?? navigation)?.emit?.({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (focused || ev?.defaultPrevented) return;
              if (navigateToTab) navigateToTab(route.key);
              else navigation?.navigate(route.name, route.params);
            }}
            style={{ flex: 1, alignItems: 'center', gap: 2, ...(floating ? { borderRadius: 24, paddingVertical: 3, backgroundColor: focused ? colors.text + '14' : 'transparent' } : null) }}>
            <View>
              <Svg width={26} height={26} viewBox="0 0 24 24" fill={focused && FILLABLE.has(icon) ? color : 'none'} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                <Path d={ICONS[icon]} />
              </Svg>
              {badge ? (
                <View style={{ position: 'absolute', top: -4, ...dir.end(-10), minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                  <T w="bold" size={11} color="#fff" style={{ lineHeight: 16 }}>{badge}</T>
                </View>
              ) : null}
            </View>
            <T w={focused ? 'semibold' : 'medium'} size={11} color={color} style={{ lineHeight: 16 }}>{options.title}</T>
          </Pressable>
        );
      });
  const overlay = floating && OVERLAY.has(state.routes[state.index]?.name);
  return floating ? (
    <View pointerEvents="box-none" style={overlay
      ? { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingBottom: barPad(insets.bottom) }
      : { backgroundColor: colors.bg, paddingHorizontal: 14, paddingTop: 6, paddingBottom: barPad(insets.bottom) }}>
      <Glass interactive style={{ flexDirection: 'row', borderRadius: 32, paddingVertical: 7, paddingHorizontal: 4, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>{items}</Glass>
    </View>
  ) : (
    <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10) }}>{items}</View>
  );
}
