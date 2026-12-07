import React, { useEffect, useState } from 'react';
import {
  Text,
  View
} from 'react-native';

import { api } from '../api';
import {
  Card,
  ErrorMessage,
  Loading,
  PageTitle
} from '../components/UI';
import { COLORS } from '../styles/theme';
import { formatDateBR } from '../utils/format';

export default function FrequenciaScreen() {
  const [faltas, setFaltas] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    api('/faltas')
      .then(setFaltas)
      .catch(error => {
        setFaltas([]);
        setErro(error.message);
      });
  }, []);

  if (faltas === null) {
    return <Loading />;
  }

  return (
    <View>
      <PageTitle
        title="Frequência escolar"
        subtitle="Consulte faltas e percentual de presença. Faltas abonadas pela coordenação não contam."
      />

      <ErrorMessage message={erro} />

      {!erro && faltas.length === 0 ? (
        <Card>
          <Text style={styles.empty}>Nenhuma frequência lançada.</Text>
        </Card>
      ) : null}

      {faltas.map(item => {
        const alerta = Number(item.percentual) < 75;

        return (
          <Card key={item.id}>
            <Text style={styles.disciplina}>
              {item.disciplina}
            </Text>

            <Text style={styles.info}>
              Aulas: {item.total_aulas} · Faltas: {item.faltas}
            </Text>

            {item.abonadas ? (
              <Text style={styles.abonadas}>
                {item.abonadas} falta(s) abonada(s) pela coordenação
              </Text>
            ) : null}

            {item.historico.map(h => (
              <Text key={h.data} style={styles.info}>
                {formatDateBR(h.data)}{h.observacao_geral ? ` (${h.observacao_geral})` : ''}: {h.quantidade} falta(s){h.observacao ? ` · ${h.observacao}` : ''}
              </Text>
            ))}

            <View style={styles.line}>
              <Text style={styles.percentual}>
                {item.percentual}%
              </Text>

              <Text
                style={[
                  styles.status,
                  alerta ? styles.alerta : styles.regular
                ]}
              >
                {alerta ? 'Atenção' : 'Regular'}
              </Text>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

const styles = {
  empty: {
    color: COLORS.muted,
    textAlign: 'center'
  },

  disciplina: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16
  },

  info: {
    color: COLORS.muted,
    marginTop: 6
  },

  abonadas: {
    color: COLORS.success,
    marginTop: 4,
    fontWeight: '700'
  },

  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 13
  },

  percentual: {
    color: COLORS.primary,
    fontWeight: '900',
    fontSize: 20
  },

  status: {
    padding: 6,
    borderRadius: 15,
    fontWeight: '800',
    overflow: 'hidden'
  },

  alerta: {
    color: COLORS.warning,
    backgroundColor: COLORS.warningBackground
  },

  regular: {
    color: COLORS.success,
    backgroundColor: COLORS.successBackground
  }
};
