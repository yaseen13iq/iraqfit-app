// بدء مكالمة من المدرب مع تأكيد (حتى ما يصير اتصال بالغلط)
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
