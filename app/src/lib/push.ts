// تسجيل الجهاز لاستلام الإشعارات (الرسائل والمكالمات)
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from './api';
import { tr } from './i18n';

let lastToken: string | null = null;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    // والتطبيق مفتوح: الرسائل توصل لحظياً بالمحادثة، فنعرض بانر للمكالمات فقط
    handleNotification: async (n) => {
      const call = (n.request.content.data as any)?.type === 'call';
      return { shouldPlaySound: call, shouldSetBadge: false, shouldShowBanner: call, shouldShowList: true };
    }
  });
}

export async function registerPush() {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  if (Platform.OS === 'android') {
    // eslint-disable-next-line import/namespace
    await Notifications.setNotificationChannelAsync('messages', { name: tr('الرسائل'), importance: Notifications.AndroidImportance.HIGH, sound: 'default', vibrationPattern: [0, 200, 120, 200] });
    // eslint-disable-next-line import/namespace
    await Notifications.setNotificationChannelAsync('calls', { name: tr('المكالمات'), importance: Notifications.AndroidImportance.MAX, sound: 'default', vibrationPattern: [0, 600, 400, 600, 400, 600], lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC });
  }
  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (existing !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;
  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? (Constants as any)?.easConfig?.projectId;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  lastToken = token;
  await api('/push-token', { method: 'POST', body: { token, platform: Platform.OS } });
  return token;
}

export async function unregisterPush() {
  return lastToken;
}

// رمز الإشعارات بدون حساب (للزائر اللي يكلم الدعم قبل الدخول)
export async function visitorPushToken(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? (Constants as any)?.easConfig?.projectId;
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch { return null; }
}
