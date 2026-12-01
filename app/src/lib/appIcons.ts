// الويب ما يدعم تغيير أيقونة التطبيق
export function appIcons() {
  return { supported: false, set: async (_name: string | null) => false };
}
