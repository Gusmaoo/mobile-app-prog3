// Coordenação: todas as aulas/atendimentos de todos os professores.
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  Text,
  TextInput,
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
import { formatDateBR, normalize, todayISO } from '../utils/format';

const FILTROS = [
  ['proximas', 'Próximas'],
  ['reservadas', 'Reservadas'],
  ['todas', 'Todas']
];

export default function AulasCoordenacaoScreen() {
  const [aulas, setAulas] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('proximas');

  useEffect(() => {
    api('/coordenacao/aulas')
      .then(setAulas)
      .catch(error => {
        setAulas([]);
        setErro(error.message);
      });
  }, []);

  const lista = useMemo(() => {
    const hoje = todayISO();
    const q = normalize(busca);

    return (aulas || [])
      .filter(a => filtro !== 'proximas' || a.data >= hoje)
      .filter(a => filtro !== 'reservadas' || a.aluno)
      .filter(a =>
        !q ||
        normalize(a.professor).includes(q) ||
        normalize(a.disciplina).includes(q) ||
        normalize(a.aluno).includes(q)
      );
  }, [aulas, busca, filtro]);

  if (aulas === null) {
    return <Loading />;
  }

  return (
    <View>
      <PageTitle
        title="Aulas dos professores"
        subtitle="Horários de atendimento e aulas extras de todos os professores."
      />

      <ErrorMessage message={erro} />

      <TextInput
        value={busca}
        onChangeText={setBusca}
        placeholder="🔍  Professor, disciplina ou aluno"
        placeholderTextColor="#9aa4b2"
        style={styles.search}
        autoCorrect={false}
      />

      <View style={styles.filtros}>
        {FILTROS.map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => setFiltro(key)}
            style={[styles.filtro, filtro === key && styles.filtroAtivo]}
          >
            <Text style={[styles.filtroText, filtro === key && styles.filtroTextAtivo]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {lista.length === 0 ? (
        <Card>
          <Text style={styles.empty}>Nenhuma aula encontrada.</Text>
        </Card>
      ) : null}

      {lista.map(aula => (
        <Card key={aula.id}>
          <View style={styles.headerLine}>
            <Text style={styles.professor}>{aula.professor}</Text>
            <Text style={[styles.badge, aula.aluno ? styles.badgeReservada : styles.badgeLivre]}>
              {aula.situacao}
            </Text>
          </View>

          <Text style={styles.info}>{aula.disciplina || 'Sem disciplina'}</Text>
          <Text style={styles.info}>
            {formatDateBR(aula.data)} · {aula.hora_inicio} às {aula.hora_fim} · {aula.local}
          </Text>

          {aula.aluno ? (
            <Text style={styles.reserva}>
              Aluno: {aula.aluno} ({aula.matricula}){'\n'}Assunto: {aula.assunto}
            </Text>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

const styles = {
  search: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: COLORS.text,
    backgroundColor: '#fff',
    marginBottom: 10
  },

  filtros: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14
  },

  filtro: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 8,
    backgroundColor: '#fff'
  },

  filtroAtivo: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary
  },

  filtroText: {
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 12
  },

  filtroTextAtivo: {
    color: '#fff'
  },

  empty: {
    color: COLORS.muted,
    textAlign: 'center'
  },

  headerLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },

  professor: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16,
    flex: 1
  },

  badge: {
    fontWeight: '800',
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    overflow: 'hidden'
  },

  badgeReservada: {
    color: COLORS.primary,
    backgroundColor: '#e6eef9'
  },

  badgeLivre: {
    color: COLORS.success,
    backgroundColor: COLORS.successBackground
  },

  info: {
    color: COLORS.muted,
    marginTop: 5
  },

  reserva: {
    color: COLORS.text,
    marginTop: 10,
    padding: 10,
    backgroundColor: COLORS.background,
    borderRadius: 8,
    lineHeight: 20
  }
};
