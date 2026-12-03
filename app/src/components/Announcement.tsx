// الإعلان من لوحة التحكم: نافذة تطلع مرة وحدة، أو شريط أعلى الرئيسية ينسكّر. كل إعلان جديد يطلع حتى للي سكّر السابق
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Image } from 'expo-image';
import { Modal } from '@/components/Modal';
import { Ionicons } from '@/components/Icon';
import { T, Button } from './ui';
import { colors, radius } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { cacheGet, cacheSet } from '@/lib/cache';
import type { Announcement } from '@/lib/api';

const KEY = 'ann:seen';
const seenIds = () => cacheGet<string[]>(KEY) || [];
function markSeen(id: string) { cacheSet(KEY, [id, ...seenIds().filter((x) => x !== id)].slice(0, 20)); }

function go(url: string) {
  if (url.startsWith('/')) router.push(url as any);
  else WebBrowser.openBrowserAsync(url).catch(() => {});
}

export function AnnouncementWindow({ a }: { a: Announcement | null | undefined }) {
  useTheme();
  const [closed, setClosed] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 1200); return () => clearTimeout(t); }, []);
  if (!ready || !a || a.style !== 'window' || closed === a.id || seenIds().includes(a.id)) return null;
  const close = () => { markSeen(a.id); setClosed(a.id); };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 26 }}>
        <View style={{ backgroundColor: colors.card, borderRadius: radius.xl, overflow: 'hidden' }}>
          {a.imageUrl ? <Image source={{ uri: a.imageUrl }} style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.field }} contentFit="cover" /> : null}
          <View style={{ padding: 22, gap: 10 }}>
            <T w="bold" size={21} style={{ lineHeight: 30 }}>{a.title}</T>
            {a.body ? <T size={15} color={colors.text2} style={{ lineHeight: 24 }}>{a.body}</T> : null}
            <View style={{ gap: 8, marginTop: 8 }}>
              {a.button ? <Button title={a.button.label} kind="accent" onPress={() => { haptic.tap(); close(); go(a.button!.url); }} /> : null}
              <Button title={a.button ? tr('لاحقاً') : tr('تمام')} kind={a.button ? 'light' : 'accent'} onPress={close} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function AnnouncementBanner({ a }: { a: Announcement | null | undefined }) {
  useTheme();
  const [closed, setClosed] = useState<string | null>(null);
  if (!a || a.style !== 'banner' || closed === a.id || seenIds().includes(a.id)) return null;
  const close = () => { haptic.select(); markSeen(a.id); setClosed(a.id); };
  return (
    <Pressable disabled={!a.button} onPress={() => a.button && go(a.button.url)} accessibilityRole={a.button ? 'button' : undefined}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.accentSoft, borderRadius: radius.lg, padding: 14 }}>
      {a.imageUrl ? <Image source={{ uri: a.imageUrl }} style={{ width: 44, height: 44, borderRadius: 12 }} contentFit="cover" />
        : <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="megaphone" size={19} color="#fff" /></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <T w="bold" size={15}>{a.title}</T>
        {a.body ? <T size={13} color={colors.text2} numberOfLines={3}>{a.body}</T> : null}
        {a.button ? <T w="semibold" size={13} color={colors.accent} style={{ marginTop: 2 }}>{a.button.label}</T> : null}
      </View>
      <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('إغلاق')}><Ionicons name="close" size={18} color={colors.muted} /></Pressable>
    </Pressable>
  );
}
