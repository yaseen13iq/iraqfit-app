// ومضات بملء الشاشة (من الإشعارات أو الملف الشخصي)
import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ReelsFeed } from '@/components/forum/ReelsFeed';

export default function ReelsScreen() {
  const { start } = useLocalSearchParams<{ start?: string }>();
  return <View style={{ flex: 1, backgroundColor: '#000' }}><ReelsFeed startId={start} /></View>;
}
