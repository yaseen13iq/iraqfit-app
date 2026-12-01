// عرض صورة الكاميرا على الموبايل
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { RTCView } from 'react-native-webrtc';

export function VideoStream({ stream, mirror, style, fit = 'cover' }: { stream: any; mirror?: boolean; muted?: boolean; style?: StyleProp<ViewStyle>; fit?: 'cover' | 'contain' }) {
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: '#000' }, style]}>
      {stream ? <RTCView streamURL={stream.toURL()} style={{ flex: 1 }} objectFit={fit} mirror={!!mirror} zOrder={mirror ? 1 : 0} /> : null}
    </View>
  );
}
