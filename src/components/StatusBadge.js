import React from 'react';
import { Text } from 'react-native';

import { COLORS } from '../styles/theme';

const STATUS = {
  pendente: { label: 'Em análise', color: COLORS.warning, background: COLORS.warningBackground },
  aprovado: { label: 'Aprovado', color: COLORS.success, background: COLORS.successBackground },
  recusado: { label: 'Recusado', color: COLORS.danger, background: COLORS.errorBackground }
};

export function StatusBadge({ status }) {
  const s = STATUS[status] || { label: status, color: COLORS.muted, background: '#eef1f5' };

  return (
    <Text
      style={{
        alignSelf: 'flex-start',
        color: s.color,
        backgroundColor: s.background,
        fontWeight: '800',
        fontSize: 12,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        overflow: 'hidden'
      }}
    >
      {s.label}
    </Text>
  );
}
