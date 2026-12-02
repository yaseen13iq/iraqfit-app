// حقول بيانات المشترك (للإضافة والتعديل)
import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, inputStyle } from './ui';
import { tagColors } from '@/lib/tags';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export type MemberFields = { name: string; instagram: string; phone: string; city: string; age: string; goal: string; startWeight: string; tags: string[] };
export const emptyMember: MemberFields = { name: '', instagram: '', phone: '', city: '', age: '', goal: '', startWeight: '', tags: [] };
const SUGGESTED = [tr('تنشيف'), tr('تضخيم'), tr('لياقة'), 'VIP'];
const toEn = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('.', '.');

export function fieldsToBody(f: MemberFields) {
  return {
    name: f.name.trim(), instagram: f.instagram.trim(), phone: toEn(f.phone.trim()), city: f.city.trim(),
    age: f.age ? Number(toEn(f.age)) : null, goal: f.goal.trim(), startWeight: f.startWeight ? Number(toEn(f.startWeight)) : null, tags: f.tags
  };
}

function Field({ label, value, onChange, placeholder, keyboard, ltr }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; keyboard?: any; ltr?: boolean }) {
  useTheme();
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <T w="semibold" size={13} color={colors.label}>{label}</T>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.faint} keyboardType={keyboard}
        autoCapitalize="none" autoCorrect={false}
        style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 50 }, ltr && value ? { writingDirection: 'ltr', textAlign: 'right' } : null]} />
    </View>
  );
}

export function MemberForm({ value, onChange }: { value: MemberFields; onChange: (v: MemberFields) => void }) {
  useTheme();
  const [custom, setCustom] = useState('');
  const set = (k: keyof MemberFields) => (v: any) => onChange({ ...value, [k]: v });
  const toggle = (t: string) => onChange({ ...value, tags: value.tags.includes(t) ? value.tags.filter((x) => x !== t) : [...value.tags, t].slice(0, 8) });
  const allTags = [...new Set([...SUGGESTED, ...value.tags])];
  return (
    <View style={{ gap: 12 }}>
      <Field label={tr('الاسم *')} value={value.name} onChange={set('name')} placeholder={tr('مثال: علي حسين')} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field label={tr('إنستغرام')} value={value.instagram} onChange={set('instagram')} placeholder="username" ltr />
        <Field label={tr('رقم الهاتف')} value={value.phone} onChange={set('phone')} placeholder="07xx" keyboard="phone-pad" ltr />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field label={tr('المدينة')} value={value.city} onChange={set('city')} placeholder={tr('بغداد')} />
        <Field label={tr('العمر')} value={value.age} onChange={set('age')} keyboard="number-pad" />
        <Field label={tr('الوزن (كغم)')} value={value.startWeight} onChange={set('startWeight')} keyboard="decimal-pad" />
      </View>
      <Field label={tr('الهدف')} value={value.goal} onChange={set('goal')} placeholder={tr('مثال: خسارة 10 كغم قبل الصيف')} />
      <View style={{ gap: 8 }}>
        <T w="semibold" size={13} color={colors.label}>{tr('التصنيف')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {allTags.map((t) => {
            const on = value.tags.includes(t);
            const [fg, bg] = tagColors(t);
            return (
              <Pressable key={t} onPress={() => toggle(t)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? bg : colors.card, borderWidth: 1.5, borderColor: on ? fg : 'transparent' }}>
                <T w="semibold" size={14} color={on ? fg : colors.text2}>{t}</T>
              </Pressable>
            );
          })}
          <View style={{ flexDirection: 'row', alignItems: 'center', height: 36, borderRadius: 999, backgroundColor: colors.card, paddingStart: 12, paddingEnd: 4 }}>
            <TextInput value={custom} onChangeText={setCustom} placeholder={tr('تصنيف جديد')} placeholderTextColor={colors.faint} maxLength={20}
              onSubmitEditing={() => { if (custom.trim()) { toggle(custom.trim()); setCustom(''); } }}
              style={[inputStyle, { fontSize: 14, width: 96, paddingVertical: 0 }]} />
            <Pressable onPress={() => { if (custom.trim()) { toggle(custom.trim()); setCustom(''); } }} hitSlop={8} accessibilityLabel={tr('إضافة تصنيف')}>
              <Ionicons name="add-circle" size={24} color={colors.accent} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}
