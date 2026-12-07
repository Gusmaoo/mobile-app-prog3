import React from 'react';
import { Text } from 'react-native';

import { Card, PageTitle } from '../components/UI';
import { COLORS } from '../styles/theme';

// O banco grava em UTC ("AAAA-MM-DD HH:MM:SS").
const quando = valor => new Date(`${valor.replace(' ', 'T')}Z`).toLocaleString('pt-BR');

export default function NotificacoesScreen({ itens }) {
  return (
    <>
      <PageTitle title="Notificações" subtitle="Tudo o que aconteceu na sua conta." />

      {!itens.length && <Text style={{ color: COLORS.muted }}>Nenhuma notificação ainda.</Text>}

      {itens.map(n => (
        <Card key={n.id} style={!n.lida && { borderColor: COLORS.primary }}>
          <Text style={{ color: COLORS.text, fontWeight: '800' }}>{n.titulo}</Text>
          <Text style={{ color: COLORS.text, marginTop: 4 }}>{n.mensagem}</Text>
          <Text style={{ color: COLORS.muted, marginTop: 6, fontSize: 12 }}>{quando(n.criado_em)}</Text>
        </Card>
      ))}
    </>
  );
}
