// نسخة من إعدادات الخادم للتشغيل المحلي والفحص: بدون ذكاء Cloudflare (يحتاج تسجيل دخول لحساب Cloudflare)
// الخادم الحقيقي يستخدم wrangler.jsonc كما هو.
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
const out = src.split('\n').filter((l) => !/^\s*"ai"\s*:/.test(l)).join('\n');
writeFileSync(new URL('./wrangler.local.jsonc', import.meta.url), out);
console.log('wrangler.local.jsonc ready');
