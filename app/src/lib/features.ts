// الميزات اللي تتحكم بيها لوحة التحكم: مخفية عن الكل، أو موقوفة عن هذا الحساب (مع السبب والمدة)
import { useSession } from './session';
import { notice } from './confirm';
import { tr } from './i18n';
import { fmtDate } from './theme';
import type { FeatureKey, FeatureState, Features } from './api';

const ON: FeatureState = { on: true };

export function useFeatures(): (k: FeatureKey) => FeatureState {
  const { me, config } = useSession();
  const f: Features = (me && me.features) || (config && config.features) || {};
  return (k) => f[k] || ON;
}

// يظهر العنصر بالواجهة؟ (المخفية عن الكل ما تبين نهائياً، والموقوفة عن الحساب تبين وتوضح السبب لما ينضغط)
export const visible = (f: FeatureState) => f.on || !f.hidden;

export function featureMessage(f: FeatureState): string {
  if (f.on) return '';
  const parts = [f.blocked ? tr('هذه الميزة موقوفة عن حسابك.') : tr('هذه الميزة غير متاحة حالياً.')];
  if (f.reason) parts.push(tr('السبب: {0}', f.reason));
  if (f.until) parts.push(tr('تعود بتاريخ {0}', fmtDate(f.until, true)));
  return parts.join('\n');
}

// يرجع true إذا الميزة شغالة، وإلا يبين رسالة بالسبب
export function allow(f: FeatureState): boolean {
  if (f.on) return true;
  notice(tr('الميزة موقوفة'), featureMessage(f));
  return false;
}
