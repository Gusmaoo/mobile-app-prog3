// Lista de alunos com busca + resumo (boletim por bimestre e frequência).
// Usada por professores e pela coordenação.
import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  Text,
  TextInput,
  View
} from 'react-native';

import { api } from '../api';
import { notify } from '../components/Toast';
import { agruparPorDisciplina, BoletimDisciplina } from '../components/Boletim';
import { Sheet } from '../components/Pickers';
import {
  Card,
  Loading,
  PageTitle
} from '../components/UI';
import { COLORS } from '../styles/theme';
import { formatDateBR, normalize } from '../utils/format';

export function FrequenciaLinha({ item }) {
  const alerta = Number(item.percentual) < 75;
  return (
    <View style={styles.freqLine}>
      <View style={{ flex: 1 }}>
        <Text style={styles.freqDisciplina}>{item.disciplina}</Text>
        <Text style={styles.freqInfo}>
          Aulas: {item.total_aulas} · Faltas: {item.faltas}
          {item.abonadas ? ` · Abonadas: ${item.abonadas}` : ''}
        </Text>
        {item.historico.map(h => (
          <Text key={h.data} style={styles.freqInfo}>
            {formatDateBR(h.data)}{h.observacao_geral ? ` (${h.observacao_geral})` : ''}: {h.quantidade} falta(s)
            {h.observacao ? ` · ${h.observacao}` : ''}
          </Text>
        ))}
      </View>
      <Text style={[styles.value, alerta && { color: COLORS.danger }]}>
        {item.percentual}%
      </Text>
    </View>
  );
}

export default function AlunosScreen({ titulo = 'Alunos' }) {
  const [alunos, setAlunos] = useState(null);
  const [busca, setBusca] = useState('');
  const [resumo, setResumo] = useState(null);

  useEffect(() => {
    api('/alunos')
      .then(setAlunos)
      .catch(error => {
        setAlunos([]);
        notify('Erro', error.message);
      });
  }, []);

  const filtrados = useMemo(() => {
    const q = normalize(busca);
    if (!alunos || !q) return alunos || [];
    return alunos.filter(
      a => normalize(a.nome).includes(q) || normalize(a.matricula).includes(q)
    );
  }, [alunos, busca]);

  const boletim = useMemo(
    () => agruparPorDisciplina(resumo?.notas || []),
    [resumo]
  );

  async function abrirResumo(id) {
    try {
      setResumo(await api(`/alunos/${id}/resumo`));
    } catch (error) {
      notify('Erro', error.message);
    }
  }

  if (alunos === null) {
    return <Loading />;
  }

  return (
    <View>
      <PageTitle
        title={titulo}
        subtitle="Consulte boletim e frequência."
      />

      <TextInput
        value={busca}
        onChangeText={setBusca}
        placeholder="🔍  Pesquisar por nome ou matrícula"
        placeholderTextColor="#9aa4b2"
        style={styles.search}
        autoCorrect={false}
      />

      {filtrados.length === 0 ? (
        <Card>
          <Text style={styles.empty}>Nenhum aluno encontrado.</Text>
        </Card>
      ) : null}

      {filtrados.map(aluno => (
        <Card key={aluno.id}>
          <Text style={styles.nome}>{aluno.nome}</Text>
          <Text style={styles.info}>
            {aluno.matricula} · {aluno.turma || 'Sem turma'}
          </Text>
          <Text style={styles.info}>{aluno.email}</Text>

          <Text
            style={styles.link}
            onPress={() => abrirResumo(aluno.id)}
          >
            Ver boletim e frequência
          </Text>
        </Card>
      ))}

      <Sheet
        visible={!!resumo}
        title={resumo?.aluno.nome || ''}
        onClose={() => setResumo(null)}
        tall
      >
        {resumo ? (
          <ScrollView>
            <Text style={styles.info}>
              {resumo.aluno.matricula} · {resumo.aluno.turma || 'Sem turma'}
            </Text>

            <Text style={styles.subtitle}>Notas</Text>

            {boletim.length === 0 ? (
              <Text style={styles.info}>Nenhuma nota lançada.</Text>
            ) : (
              boletim.map(grupo => (
                <BoletimDisciplina key={grupo.disciplina} grupo={grupo} compact />
              ))
            )}

            <Text style={styles.subtitle}>Frequência</Text>

            {resumo.faltas.length === 0 ? (
              <Text style={styles.info}>Nenhuma frequência lançada.</Text>
            ) : (
              resumo.faltas.map(item => <FrequenciaLinha key={item.id} item={item} />)
            )}
          </ScrollView>
        ) : null}
      </Sheet>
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
    marginBottom: 14
  },

  empty: {
    color: COLORS.muted,
    textAlign: 'center'
  },

  nome: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800'
  },

  info: {
    color: COLORS.muted,
    marginTop: 5
  },

  link: {
    color: COLORS.primary,
    fontWeight: '800',
    marginTop: 12
  },

  subtitle: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16,
    marginTop: 18,
    marginBottom: 4
  },

  freqLine: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf0f4'
  },

  freqDisciplina: {
    color: COLORS.text,
    fontWeight: '700'
  },

  freqInfo: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 3
  },

  value: {
    color: COLORS.primary,
    fontWeight: '900',
    fontSize: 16
  }
};
