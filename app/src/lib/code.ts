// تنظيف كود الدعوة: حروف كبيرة وأرقام إنجليزية فقط، 6 خانات
const ALLOWED = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;
export function cleanCode(v: string) {
  return v.toUpperCase().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(ALLOWED, '').slice(0, 6);
}

// استخراج الكود من أي نص منسوخ (مثلاً رسالة الدعوة كاملة أو رابط)
export function extractCode(text: string) {
  const t = text.toUpperCase().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const m = t.match(/(?:^|[^A-Z0-9])([ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6})(?![A-Z0-9])/);
  if (m) return m[1];
  return cleanCode(t);
}
