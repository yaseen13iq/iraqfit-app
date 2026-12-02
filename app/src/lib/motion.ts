// حركات الدخول: إذا المستخدم مفعّل «تقليل الحركة» (أو الجهاز موقف الحركات) نعرض المحتوى مباشرة بدون حركة.
// سبب هذا: حركات الدخول المؤجلة كانت تخلي المحتوى مخفي تماماً عند إيقاف الحركات (اكتشفناه بالمحاكي).
import { useReducedMotion } from 'react-native-reanimated';

export function useEnter() {
  const reduced = useReducedMotion();
  return <T,>(anim: T): T | undefined => (reduced ? undefined : anim);
}
