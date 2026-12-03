// «مدار»: مساعد ذكي لفريق الدعم (Workers AI المجاني فقط).
// يشتغل خلف الكواليس: يصنّف المحادثة، يقترح رد للمشرف، يلخّص المشكلة.
// ويجاوب الأسئلة البسيطة فوراً بس من دليل يكتبه المالك، وإذا ما متأكد أو خلصت الحصة يحوّل للإنسان بدون ما يخترع.
import { getSetting, setSetting, clip, now, baghdadDay } from './lib.js';

export const MADAR_MODEL = '@cf/google/gemma-4-26b-a4b-it';
// سقف يومي للاستدعاءات حتى نبقى داخل الحصة المجانية (10,000 Neurons). الاستدعاء الواحد تقريباً 20 Neuron
const DAILY_CAP = 350;

export const CATEGORIES = {
  technical: { label: 'مشكلة تقنية', rank: 0 },
  subscription: { label: 'اشتراك وتفعيل', rank: 1 },
  complaint: { label: 'طلب خاص أو شكوى', rank: 2 },
  general: { label: 'استفسار عام', rank: 3 }
};

export const MADAR_DEFAULT = {
  enabled: true,
  autoAnswer: true,
  guide: [
    { q: 'وين ألكى كود الدعوة؟', a: 'كود الدعوة يرسله لك المدرب بعد ما يتفعّل اشتراكك. إذا ما وصلك، اكتب لنا هنا ونوصله لك.' },
    { q: 'شلون أغيّر كلمة مرور المجتمع؟', a: 'من قسم المجتمع افتح ملفك، بعدها «تعديل الملف والخصوصية»، وتحت تلكى «كلمة المرور»: تكتب الحالية والجديدة وتضغط «تغيير كلمة المرور».' },
    { q: 'شلون أبدّل لون التطبيق أو الوضع الداكن؟', a: 'من الإعدادات، بعدها «المظهر»، وتختار الوضع (فاتح، داكن، حسب الجهاز) واللون اللي يعجبك.' },
    { q: 'شلون أسجّل وزني وقياساتي؟', a: 'من الإعدادات افتح «تقدّمي»، واضغط «سجّل وزنك وقياساتك».' },
    { q: 'وين أشوف رحلتي وإنجازاتي؟', a: 'من الرئيسية أو الإعدادات افتح «رحلتي مع عراق فيت»، وتلكى أيامك ويانا وأرقامك وكل إنجازاتك.' }
  ]
};

export async function madarConfig(env) {
  const cur = (await getSetting(env, 'madar', null)) || {};
  return { ...MADAR_DEFAULT, ...cur, guide: Array.isArray(cur.guide) ? cur.guide : MADAR_DEFAULT.guide };
}
export async function saveMadarConfig(env, b) {
  const cur = await madarConfig(env);
  const guide = Array.isArray(b.guide)
    ? b.guide.map((x) => ({ q: clip(x && x.q, 200), a: clip(x && x.a, 1200) })).filter((x) => x.q && x.a).slice(0, 60)
    : cur.guide;
  const next = {
    enabled: typeof b.enabled === 'boolean' ? b.enabled : cur.enabled,
    autoAnswer: typeof b.autoAnswer === 'boolean' ? b.autoAnswer : cur.autoAnswer,
    guide
  };
  await setSetting(env, 'madar', next);
  return next;
}

// عدّاد يومي بسيط بالإعدادات (يتصفّر كل يوم بتوقيت بغداد)
async function takeQuota(env) {
  const day = baghdadDay();
  const u = (await getSetting(env, 'madar_usage', null)) || {};
  const n = u.day === day ? u.n || 0 : 0;
  if (n >= DAILY_CAP) return false;
  await setSetting(env, 'madar_usage', { day, n: n + 1 });
  return true;
}
export async function madarUsage(env) {
  const u = (await getSetting(env, 'madar_usage', null)) || {};
  return { today: u.day === baghdadDay() ? u.n || 0 : 0, cap: DAILY_CAP };
}

function textOf(r) {
  const t = r && (r.response ?? r.choices?.[0]?.message?.content ?? r.result?.response);
  return String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}
function jsonOf(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

// استدعاء واحد مع مهلة. أي خطأ (ماكو ربط، خلصت الحصة، تأخّر) يرجّع null والنظام يكمل بدون مدار
async function ask(env, system, user, maxTokens = 400, timeoutMs = 9000) {
  if (!env.AI) return null;
  if (!(await takeQuota(env))) return null;
  try {
    const run = env.AI.run(MADAR_MODEL, {
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      max_completion_tokens: maxTokens,
      temperature: 0.2
    });
    const r = await Promise.race([run, new Promise((res) => setTimeout(() => res(null), timeoutMs))]);
    return r ? textOf(r) : null;
  } catch {
    return null;
  }
}

function transcript(messages, limit = 30) {
  return messages.slice(-limit).map((m) => {
    const who = m.from_staff ? (m.kind === 'madar' ? 'مدار' : m.kind === 'auto' || m.kind === 'join' ? 'النظام' : 'الدعم') : 'المستخدم';
    const body = m.kind === 'text' || m.kind === 'madar' || m.kind === 'auto' ? m.body : `[${m.kind}]`;
    return `${who}: ${clip(body, 700)}`;
  }).join('\n');
}
function guideText(guide) {
  return guide.map((g, i) => `${i + 1}. س: ${g.q}\nج: ${g.a}`).join('\n\n');
}

const LANG_RULE = 'اكتب بنفس لغة المستخدم: عربي (لهجة عراقية مهذبة أو فصحى بسيطة)، أو كردي، أو إنكليزي.';

// 1) التصنيف
export async function classify(env, messages) {
  const sys = 'أنت «مدار»، مساعد فريق دعم تطبيق تدريب رياضي اسمه عراق فيت. صنّف رسالة المستخدم. أرجع JSON فقط بهالشكل: {"category":"technical|subscription|complaint|general","urgent":true|false,"lang":"ar|ckb|en|other"}. technical = مشكلة تقنية (فيديو ما يشتغل، تسجيل دخول، خطأ). subscription = تفعيل كود، تمديد، باقة، دفع. complaint = طلب خاص أو شكوى (تغيير مدرب، ملاحظة على الخدمة). general = استفسار عن طريقة استخدام.';
  const out = jsonOf((await ask(env, sys, transcript(messages, 8), 80)) || '');
  if (!out || !CATEGORIES[out.category]) return null;
  return { category: out.category, urgent: !!out.urgent, lang: ['ar', 'ckb', 'en'].includes(out.lang) ? out.lang : 'other' };
}

// 2) اقتراح رد للمشرف (مسودة يراجعها قبل الإرسال)
export async function suggestReply(env, messages, guide) {
  const sys = `أنت «مدار»، تكتب مسودة رد لموظف دعم تطبيق عراق فيت (تطبيق متابعة بين مدرب رياضي ومشتركيه). الموظف راح يراجعها قبل الإرسال.
- اعتمد على دليل التطبيق إذا يغطي السؤال. لا تخترع معلومات أو أسعار أو مواعيد أو وعود.
- إذا الدليل ما يغطي، اكتب رد مهذب يطلب التفاصيل الناقصة أو يقول إن الفريق يتابع.
- رد قصير، محترم، بدون مقدمات طويلة، بدون توقيع.
- ${LANG_RULE}
- أرجع نص الرد فقط.

دليل التطبيق:
${guideText(guide) || '(فارغ)'}`;
  return ask(env, sys, transcript(messages), 350);
}

// 3) تلخيص بسطرين
export async function summarize(env, messages) {
  const sys = 'أنت «مدار». لخّص محادثة الدعم هذي لمشرف بسطرين بالعربي فقط، بهالشكل بالضبط:\nالمشكلة: ...\nاللي انجرّب: ...\nإذا ما انجرّب شي اكتب «ما انجرّب شي بعد». بدون أي كلام ثاني.';
  return ask(env, sys, transcript(messages, 60), 160);
}

// 4) الجواب الفوري: بس من الدليل، وإذا ما متأكد 100% يرجّع null
export async function autoAnswer(env, messages, guide) {
  if (!guide.length) return null;
  const sys = `أنت «مدار»، مساعد دعم تطبيق عراق فيت. مهمتك تجاوب سؤال المستخدم الأخير بس إذا جوابه موجود حرفياً بالدليل تحت.
قواعد صارمة:
- لا تجاوب من معلوماتك العامة أبداً، ولا تخترع خطوات أو أسعار أو وعود.
- إذا السؤال يحتاج اطّلاع على حساب المستخدم، أو فيه شكوى أو مشكلة تقنية أو دفع أو طلب خاص، أو الدليل ما يغطيه بالكامل: answer = null.
- إذا متأكد: جواب قصير مبني على الدليل. ${LANG_RULE}
أرجع JSON فقط: {"answer": "نص الجواب" أو null, "lang": "ar|ckb|en|other"}

الدليل:
${guideText(guide)}`;
  const out = jsonOf((await ask(env, sys, transcript(messages, 6), 300)) || '');
  if (!out || !out.answer || typeof out.answer !== 'string') return null;
  // الكردي والإنكليزي بالجواب الآلي بس إذا اللغة واضحة؛ غيرها نحوّل للإنسان
  if (!['ar', 'ckb', 'en'].includes(out.lang)) return null;
  return clip(out.answer, 1200);
}

// ---------- مدار للمدرب داخل التطبيق: محادثة المدرب ويه مشترك ----------
function chatTranscript(rows, memberName, limit = 40) {
  const label = { image: '[صورة]', video: '[فيديو]', file: '[ملف]', sticker: '[ملصق]', call: '[مكالمة]' };
  return rows.slice(-limit).map((m) => {
    const who = m.sender_id === 'coach' ? 'المدرب' : memberName || 'المشترك';
    let meta = {};
    try { meta = JSON.parse(m.media_meta || '{}'); } catch {}
    const body = m.kind === 'text' ? m.body : m.kind === 'audio' ? (meta.transcript ? `[بصمة] ${meta.transcript}` : '[بصمة]') : label[m.kind] || `[${m.kind}]`;
    return `${who}: ${clip(body, 600)}`;
  }).join('\n');
}
const COACH_RULES = `- المدرب يتابع مشتركيه بالتمرين والأكل ويرد عليهم بلهجة عراقية مهذبة وقريبة، قصيرة وواضحة.
- لا تعطي تشخيص طبي ولا جرعات أدوية أو مكملات، ولا تعد بنتائج أو أسعار أو مواعيد.
- إذا المشترك ذكر ألم أو إصابة أو حالة صحية، الرد ينصحه يراجع طبيب ويطمّنه إن المدرب يتابع.
- لا تخترع معلومات عن برنامجه أو قياساته إذا مو مكتوبة بالمحادثة.`;

export async function coachSuggest(env, rows, memberName) {
  const sys = `أنت «مدار»، تكتب مسودة رد للمدرب على آخر رسائل مشتركه. المدرب يراجعها ويعدّلها قبل الإرسال.
${COACH_RULES}
- أرجع نص الرد فقط، بدون مقدمات أو توقيع.`;
  return ask(env, sys, chatTranscript(rows, memberName, 30), 300);
}
export async function coachSummary(env, rows, memberName) {
  const sys = `أنت «مدار». لخّص للمدرب محادثته ويه المشترك بالعربي بثلاث أسطر بالضبط، بهالشكل:
آخر أخباره: ...
شنو يحتاج منك: ...
انتبه: ... (أو «ماكو شي» إذا ماكو شي مهم)
بدون أي كلام ثاني، ولا تخترع شي مو مكتوب بالمحادثة.`;
  return ask(env, sys, chatTranscript(rows, memberName, 80), 220);
}

export function categoryLabel(k) { return CATEGORIES[k] ? CATEGORIES[k].label : null; }
export { now };
