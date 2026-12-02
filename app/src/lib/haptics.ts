// لغة اهتزاز موحّدة بكل التطبيق (قرار ياسين، الرقم 8 بالخطة):
// الإرسال والضغط = نقرة خفيفة · النجاح = نبضتين · الخطأ = اهتزاز قصير · الاختيار = تكّة · الضغط المطوّل = نقرة متوسطة
import * as Haptics from 'expo-haptics';

const safe = (p: Promise<unknown>) => { p.catch(() => {}); };

export const haptic = {
  tap: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  send: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  select: () => safe(Haptics.selectionAsync()),
  press: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium))
};
