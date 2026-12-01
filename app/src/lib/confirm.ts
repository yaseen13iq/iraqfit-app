// رسالة تأكيد تشتغل على الموبايل والويب
import { Alert, Platform } from 'react-native';
import { tr } from './i18n';

export function confirm(title: string, message: string, ok = tr('تأكيد'), danger = false): Promise<boolean> {
  if (Platform.OS === 'web') {
    // نافذة مخصصة إذا الصفحة توفرها (نسخة المعاينة)، وإلا نافذة المتصفح
    const custom = (globalThis as any).__iqConfirm;
    if (custom) return custom(title, message, ok, danger);
    return Promise.resolve(globalThis.confirm ? globalThis.confirm(`${title}\n\n${message}`) : true);
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: tr('إلغاء'), style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: danger ? 'destructive' : 'default', onPress: () => resolve(true) }
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

export function notice(title: string, message?: string) {
  if (Platform.OS === 'web') {
    const custom = (globalThis as any).__iqNotice;
    if (custom) { custom(title, message || ''); return; }
    globalThis.alert?.(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}
