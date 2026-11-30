// تنظيف كود الدعوة: حروف كبيرة وأرقام إنجليزية فقط، ٦ خانات
const ALLOWED = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;
export function cleanCode(v: string) {
  return v.toUpperCase().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(ALLOWED, '').slice(0, 6);
}
