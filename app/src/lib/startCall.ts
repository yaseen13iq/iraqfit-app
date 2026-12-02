// بدء المكالمات مع تأكيد (حتى ما يصير اتصال بالغلط)
import { router } from 'expo-router';
import { api, type Call } from './api';
import { confirm, notice } from './confirm';
import { tr } from './i18n';

export async function startCall(memberId: string, name: string, kind: 'audio' | 'video') {
  const ok = await confirm(kind === 'video' ? tr('مكالمة فيديو') : tr('مكالمة صوتية'), tr('الاتصال بـ{0}؟', name), tr('اتصال'));
  if (!ok) return;
  try {
    const c = await api<Call>(`/coach/members/${memberId}/calls`, { method: 'POST', body: { kind } });
    router.push({ pathname: '/call/[id]', params: { id: c.id, kind, name } });
  } catch (e: any) {
    notice(tr('تعذّر الاتصال'), e.message);
  }
}

// المشترك يتصل بالمدرب مباشرة
export async function memberCall(kind: 'audio' | 'video') {
  try {
    const c = await api<Call>('/calls', { method: 'POST', body: { kind } });
    router.push({ pathname: '/call/[id]', params: { id: c.id, kind } });
  } catch (e: any) {
    notice(tr('تعذّر الاتصال'), e.message);
  }
}

// معاودة الاتصال من سجل المكالمة (مع تأكيد)
export async function memberCallConfirm(kind: 'audio' | 'video', coachName: string) {
  if (!(await confirm(kind === 'video' ? tr('مكالمة فيديو') : tr('مكالمة صوتية'), tr('الاتصال بـ{0}؟', coachName), tr('اتصال')))) return;
  await memberCall(kind);
}
