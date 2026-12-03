// ملفات المحادثة: البرامج (PDF) وصور التقدّم والفيديوهات
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { Modal } from '@/components/Modal';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import * as WebBrowser from 'expo-web-browser';
import { T, Card, Chip, Empty, Tag } from './ui';
import { api, type Message } from '@/lib/api';
import { colors, radius, fmtDate, fmtSize, arNum, dir } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { SkeletonList } from '@/components/Skeleton';
import { cacheGet, cacheSet } from '@/lib/cache';

export function FilesView({ path, top = 0, header, initialTab = 'all' }: { path: string; top?: number; header?: React.ReactNode; initialTab?: 'all' | 'file' | 'image' | 'video' | 'link' }) {
  useTheme();
  const [data, setData] = useState<{ pinnedId: string | null; items: Message[]; links?: { url: string; messageId: string; fromCoach: boolean; createdAt: number }[] } | null>(() => cacheGet<any>('files:' + path) || null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'file' | 'image' | 'video' | 'link'>(initialTab);
  const [viewer, setViewer] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { width } = useWindowDimensions();

  const load = useCallback(async () => {
    try { const d = await api<any>(path); cacheSet('files:' + path, d); setData(d); setError(null); } catch (e: any) { setError(e.message); }
  }, [path]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const items = data?.items || [];
  const files = items.filter((m) => m.kind === 'file');
  const images = items.filter((m) => m.kind === 'image');
  const videos = items.filter((m) => m.kind === 'video');
  const links = data?.links || [];
  const pinned = data?.pinnedId ? items.find((m) => m.id === data.pinnedId) : null;
  const tile = Math.floor((Math.min(width, 600) - 36 - 16) / 3);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: top, paddingHorizontal: 18, paddingBottom: 30, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      {header}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label={tr('الكل')} count={arNum(items.length)} active={tab === 'all'} onPress={() => setTab('all')} />
        <Chip label={tr('البرامج')} count={arNum(files.length)} active={tab === 'file'} onPress={() => setTab('file')} />
        <Chip label={tr('الصور')} count={arNum(images.length)} active={tab === 'image'} onPress={() => setTab('image')} />
        <Chip label={tr('الفيديو')} count={arNum(videos.length)} active={tab === 'video'} onPress={() => setTab('video')} />
        <Chip label={tr('الروابط')} count={arNum(links.length)} active={tab === 'link'} onPress={() => setTab('link')} />
      </ScrollView>

      {!data && !error ? <SkeletonList /> : null}
      {error && !data ? <Empty title={tr('تعذّر تحميل الملفات')} body={error} /> : null}
      {tab === 'link' && links.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {links.map((l, i) => {
            let host = l.url;
            try { host = new URL(l.url).hostname.replace(/^www\./, ''); } catch {}
            return (
              <Pressable key={l.messageId + i} onPress={() => WebBrowser.openBrowserAsync(l.url).catch(() => {})} accessibilityRole="link"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === links.length - 1 ? 0 : 1, borderBottomColor: colors.line }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="link" size={19} color={colors.accent} /></View>
                <View style={{ flex: 1 }}>
                  <T w="semibold" size={15} numberOfLines={1}>{host}</T>
                  <T size={12} color={colors.muted} numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'auto' }}>{l.url}</T>
                  <T size={11} color={colors.faint}>{fmtDate(l.createdAt, true)} · {l.fromCoach ? tr('من المدرب') : tr('منك')}</T>
                </View>
              </Pressable>
            );
          })}
        </Card>
      ) : null}
      {tab === 'link' && data && !links.length ? <Empty title={tr('ماكو روابط بعد')} body={tr('أي رابط ينرسل بالمحادثة يتجمّع هنا.')} /> : null}
      {data && !items.length && tab !== 'link' ? <Empty title={tr('لا توجد ملفات بعد')} body={tr('تُجمع هنا تلقائياً البرامج والصور المُرسلة في المحادثة.')} /> : null}

      {pinned && pinned.kind === 'file' && (tab === 'all' || tab === 'file') ? (
        <Pressable onPress={() => pinned.mediaUrl && WebBrowser.openBrowserAsync(pinned.mediaUrl)}>
          <Card dark style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 }}>
            <View style={{ width: 48, height: 58, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={12} color="#fff">PDF</T></View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ alignSelf: 'flex-start' }}><Tag label={tr('البرنامج الحالي')} tone="accent" /></View>
              <T w="semibold" size={17} color="#fff" numberOfLines={2}>{pinned.body || pinned.media?.name}</T>
              <T size={13} color={colors.heroMuted}>{fmtDate(pinned.createdAt)} · {fmtSize(pinned.media?.size)}</T>
            </View>
          </Card>
        </Pressable>
      ) : null}

      {(tab === 'all' || tab === 'image') && images.length ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <T w="semibold" size={18}>{tr('صور التقدّم')}</T>
            <T size={12} color={colors.muted}>{tr('لك وللمدرب فقط')}</T>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(tab === 'all' ? images.slice(0, 9) : images).map((m) => (
              <Pressable key={m.id} onPress={() => m.mediaUrl && setViewer(m.mediaUrl)} accessibilityLabel={tr('صورة {0}', fmtDate(m.createdAt))}>
                <Image source={{ uri: m.mediaUrl }} style={{ width: tile, height: tile * 1.25, borderRadius: 14, backgroundColor: colors.avatarBg }} contentFit="cover" transition={120} />
                <View style={{ position: 'absolute', bottom: 6, ...dir.start(6), backgroundColor: 'rgba(17,17,20,0.6)', borderRadius: 8, paddingHorizontal: 6 }}>
                  <T w="medium" size={11} color="#fff">{fmtDate(m.createdAt)}</T>
                </View>
              </Pressable>
            ))}
          </View>
          {tab === 'all' && images.length > 9 ? <Pressable onPress={() => setTab('image')}><T w="semibold" size={14} color={colors.accent}>{tr('عرض كل الصور ({0})', arNum(images.length))}</T></Pressable> : null}
        </View>
      ) : null}

      {(tab === 'all' || tab === 'file') && files.filter((f) => f.id !== pinned?.id).length ? (
        <View style={{ gap: 10 }}>
          <T w="semibold" size={18}>{tr('البرامج والملفات')}</T>
          <Card style={{ paddingVertical: 4 }}>
            {files.filter((f) => f.id !== pinned?.id).map((m, i, arr) => (
              <Pressable key={m.id} onPress={() => m.mediaUrl && WebBrowser.openBrowserAsync(m.mediaUrl)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderBottomColor: colors.line }}>
                <View style={{ width: 40, height: 46, borderRadius: 10, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={11} color={colors.accent}>PDF</T></View>
                <View style={{ flex: 1 }}>
                  <T w="semibold" size={15} numberOfLines={1}>{m.body || m.media?.name || tr('ملف')}</T>
                  <T size={12} color={colors.muted}>{fmtDate(m.createdAt, true)} · {m.fromCoach ? tr('من المدرب') : tr('منك')} {m.media?.size ? '· ' + fmtSize(m.media.size) : ''}</T>
                </View>
                <Ionicons name="download-outline" size={20} color={colors.faint} />
              </Pressable>
            ))}
          </Card>
        </View>
      ) : null}

      {(tab === 'all' || tab === 'video') && videos.length ? (
        <View style={{ gap: 10 }}>
          <T w="semibold" size={18}>{tr('الفيديوهات')}</T>
          <Card style={{ paddingVertical: 4 }}>
            {videos.map((m, i) => (
              <Pressable key={m.id} onPress={() => m.mediaUrl && WebBrowser.openBrowserAsync(m.mediaUrl)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === videos.length - 1 ? 0 : 1, borderBottomColor: colors.line }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play" size={18} color="#fff" /></View>
                <View style={{ flex: 1 }}>
                  <T w="semibold" size={15}>{tr('فيديو {0}', m.fromCoach ? tr('من المدرب') : tr('منك'))}</T>
                  <T size={12} color={colors.muted}>{fmtDate(m.createdAt, true)}</T>
                </View>
              </Pressable>
            ))}
          </Card>
        </View>
      ) : null}

      <Modal visible={!!viewer} animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          {viewer ? <Image source={{ uri: viewer }} style={{ flex: 1 }} contentFit="contain" /> : null}
          <Pressable onPress={() => setViewer(null)} accessibilityLabel={tr('إغلاق')} style={{ position: 'absolute', top: 54, ...dir.end(16), width: 44, height: 44, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
        </View>
      </Modal>
    </ScrollView>
  );
}
