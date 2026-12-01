// نافذة منبثقة تتبع اتجاه اللغة (العربي/الكوردي من اليمين، الإنكليزي من اليسار)
import React from 'react';
import { Modal as RNModal, View, type ModalProps } from 'react-native';
import { isRTL } from '@/lib/i18n';
import { useTheme } from '@/lib/appearance';

export function Modal({ children, ...p }: ModalProps) {
  useTheme();
  return (
    <RNModal {...p}>
      <View style={{ flex: 1, direction: isRTL() ? 'rtl' : 'ltr' }}>{children}</View>
    </RNModal>
  );
}
