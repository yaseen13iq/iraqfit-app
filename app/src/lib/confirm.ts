// رسالة تأكيد تشتغل على الموبايل والويب
import { Alert, Platform } from 'react-native';

export function confirm(title: string, message: string, ok = 'تأكيد', danger = false): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm ? globalThis.confirm(`${title}\n\n${message}`) : true);
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'إلغاء', style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: danger ? 'destructive' : 'default', onPress: () => resolve(true) }
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

export function notice(title: string, message?: string) {
  if (Platform.OS === 'web') { globalThis.alert?.(message ? `${title}\n\n${message}` : title); return; }
  Alert.alert(title, message);
}
