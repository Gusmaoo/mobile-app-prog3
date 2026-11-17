import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { api } from '../api';
import {
  Card,
  ErrorMessage,
  Loading,
  PageTitle
} from '../components/UI';
import { COLORS } from '../styles/theme';

export default function CoordenadorDashboardScreen({ user, onNavigate }) {
  const [data, setData] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    api('/dashboard')
      .then(setData)
      .catch(error => setErro(error.message));
  }, []);

  if (!data && !erro) {
    return <Loading />;
  }

  return (
    <View>
      <PageTitle
        title={`Olá, ${user.nome.split(' ')[0]}!`}
        subtitle="Acompanhe aulas, notas, presenças e pedidos de abono."
      />

      <ErrorMessage message={erro} />

      {data ? (
        <View style={styles.grid}>
          <Metric title="Alunos" value={data.alunos} />
          <Metric title="Professores" value={data.professores} />
          <Metric title="Aulas extras agendadas" value={data.aulas} />
          <Metric
            title="Abonos pendentes"
            value={data.abonosPendentes}
            destaque={data.abonosPendentes > 0}
          />
        </View>
      ) : null}

      {data?.abonosPendentes > 0 ? (
        <Card>
          <Text style={styles.cardTitle}>
            {data.abonosPendentes} pedido(s) de abono aguardando análise
          </Text>
          <Text style={styles.link} onPress={() => onNavigate('abonos')}>
            Analisar agora ›
          </Text>
        </Card>
      ) : null}
    </View>
  );
}

function Metric({ title, value, destaque = false }) {
  return (
    <Card style={styles.metric}>
      <Text style={styles.metricTitle}>{title}</Text>
      <Text style={[styles.metricValue, destaque && { color: COLORS.warning }]}>{value}</Text>
    </Card>
  );
}

const styles = {
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between'
  },

  metric: {
    width: '48%'
  },

  metricTitle: {
    color: COLORS.muted,
    fontSize: 12
  },

  metricValue: {
    color: COLORS.primary,
    fontSize: 25,
    fontWeight: '900',
    marginTop: 8
  },

  cardTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800'
  },

  link: {
    color: COLORS.primary,
    fontWeight: '800',
    marginTop: 10
  }
};
