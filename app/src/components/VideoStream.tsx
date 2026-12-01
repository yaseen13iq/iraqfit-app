// عرض صورة الكاميرا على الويب
import React, { useEffect, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export function VideoStream({ stream, mirror, muted, style, fit = 'cover' }: { stream: any; mirror?: boolean; muted?: boolean; style?: StyleProp<ViewStyle>; fit?: 'cover' | 'contain' }) {
  const ref = useRef<any>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream || null;
    if (stream) el.play?.().catch(() => {});
  }, [stream]);
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: '#000' }, style]}>
      {React.createElement('video', {
        ref, autoPlay: true, playsInline: true, muted: !!muted, 'data-testid': muted ? 'local-video' : 'remote-video',
        style: { width: '100%', height: '100%', objectFit: fit, transform: mirror ? 'scaleX(-1)' : undefined, background: '#000' }
      })}
    </View>
  );
}
