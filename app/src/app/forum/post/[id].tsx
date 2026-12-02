// صفحة المنشور مع التعليقات
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { FHeader } from '@/components/forum/Header';
import { PostCard } from '@/components/forum/PostCard';
import { CommentsList } from '@/components/forum/Comments';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, type FPost } from '@/lib/forum';
import { notice } from '@/lib/confirm';

export default function PostScreen() {
  useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [post, setPost] = useState<FPost | null>(null);
  useEffect(() => { fapi<FPost>(`/posts/${id}`).then(setPost).catch((e) => { notice(tr('المنشور غير موجود'), e.message); router.back(); }); }, [id]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <FHeader title={tr('المنشور')} />
      {!post ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
        <CommentsList type="posts" id={post.id} onCount={(n) => setPost((p) => (p ? { ...p, comments: n } : p))}
          header={<View style={{ borderBottomWidth: 0.5, borderBottomColor: colors.line }}><PostCard post={post} full onChange={setPost} onRemoved={() => router.back()} /></View>} />
      )}
    </View>
  );
}
