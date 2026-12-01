// بدء المكالمات مع تأكيد (حتى ما يصير اتصال بالغلط)
import { router } from 'expo-router';
import { api, type Call } from './api';
import { confirm, notice } from './confirm';

export async function startCall(memberId: string, name: string, kind: 'audio' | 'video') {
  const ok = await confirm(kind === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية', `تتصل بـ ${name}؟`, 'اتصال');
  if (!ok) return;
  try {
    const c = await api<Call>(`/coach/members/${memberId}/calls`, { method: 'POST', body: { kind } });
    router.push({ pathname: '/call/[id]', params: { id: c.id, kind, name } });
  } catch (e: any) {
    notice('ما صار الاتصال', e.message);
  }
}

// المشترك يتصل بالمدرب مباشرة
export async function memberCall(kind: 'audio' | 'video') {
  try {
    const c = await api<Call>('/calls', { method: 'POST', body: { kind } });
    router.push({ pathname: '/call/[id]', params: { id: c.id, kind } });
  } catch (e: any) {
    notice('ما صار الاتصال', e.message);
  }
}

// معاودة الاتصال من سجل المكالمة (مع تأكيد)
export async function memberCallConfirm(kind: 'audio' | 'video', coachName: string) {
  if (!(await confirm(kind === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية', `تتصل بـ${coachName}؟`, 'اتصال'))) return;
  await memberCall(kind);
}
