// التنزيل التلقائي للصور والفيديو: على الواي فاي نعم، وعلى بيانات الهاتف حسب اختيار المستخدم (مطفأ افتراضياً)
import { useState } from 'react';
import { Platform } from 'react-native';
import { useNetworkState, NetworkStateType } from 'expo-network';
import { useTheme } from './appearance';

const loaded = new Set<string>();

export function useAutoDownload(id: string) {
  const { device } = useTheme();
  const net = useNetworkState();
  const [manual, setManual] = useState(() => loaded.has(id));
  const cellular = Platform.OS !== 'web' && net.type === NetworkStateType.CELLULAR;
  const auto = cellular ? !!device.autoCellular : device.autoWifi !== false;
  return { show: auto || manual, load: () => { loaded.add(id); setManual(true); } };
}
