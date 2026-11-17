import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  Text,
  View
} from 'react-native';

import { api } from '../api';
import { PickerField, SearchPickerModal } from '../components/Pickers';
import {
  Button,
  Card,
  Field,
  Loading,
  PageTitle
} from '../components/UI';
import { COLORS } from '../styles/theme';

const ETAPAS = ['1º Bimestre', '2º Bimestre', '3º Bimestre', '4º Bimestre'];

export default function LancamentosScreen({ user }) {
  const [alunos, setAlunos] = useState(null);
  const [aluno, setAluno] = useState(null);
  const [buscando, setBuscando] = useState(false);
  const [etapa, setEtapa] = useState(ETAPAS[0]);
  const [nota, setNota] = useState('');
  const [totalAulas, setTotalAulas] = useState('');
  const [faltas, setFaltas] = useState('');

  useEffect(() => {
    api('/alunos')
      .then(setAlunos)
      .catch(error => {
        setAlunos([]);
        Alert.alert('Erro', error.message);
      });
  }, []);

  function exigirAluno() {
    if (!aluno) {
      Alert.alert('Atenção', 'Selecione o aluno primeiro.');
      setBuscando(true);
      return false;
    }
    return true;
  }

  async function salvarNota() {
    if (!exigirAluno()) return;

    // Aceita "7,5" ou "7.5"
    const valor = Number(String(nota).replace(',', '.'));
    if (nota === '' || !Number.isFinite(valor) || valor < 0 || valor > 10) {
      Alert.alert('Atenção', 'Informe uma nota entre 0 e 10.');
      return;
    }

    try {
      await api('/professor/notas', {
        method: 'POST',
        body: JSON.stringify({
          aluno_id: aluno.id,
          disciplina: user.disciplina,
          etapa,
          nota: valor
        })
      });

      setNota('');
      Alert.alert('Sucesso', `Nota de ${aluno.nome} salva (${etapa}).`);
    } catch (error) {
      Alert.alert('Erro', error.message);
    }
  }

  async function salvarFrequencia() {
    if (!exigirAluno()) return;

    try {
      await api('/professor/frequencia', {
        method: 'POST',
        body: JSON.stringify({
          aluno_id: aluno.id,
          disciplina: user.disciplina,
          total_aulas: Number(totalAulas),
          faltas: Number(faltas)
        })
      });

      setTotalAulas('');
      setFaltas('');
      Alert.alert('Sucesso', `Frequência de ${aluno.nome} salva.`);
    } catch (error) {
      Alert.alert('Erro', error.message);
    }
  }

  if (alunos === null) {
    return <Loading />;
  }

  return (
    <View>
      <PageTitle
        title="Notas e frequência"
        subtitle={`Disciplina: ${user.disciplina}`}
      />

      <Card>
        <PickerField
          label="Aluno"
          icon="🔍"
          value={aluno ? `${aluno.nome}${aluno.matricula ? ` · ${aluno.matricula}` : ''}` : ''}
          placeholder={alunos.length ? 'Toque para pesquisar o aluno' : 'Nenhum aluno cadastrado'}
          disabled={!alunos.length}
          onPress={() => setBuscando(true)}
        />

        <Text style={styles.label}>Etapa</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {ETAPAS.map(item => (
            <Text
              key={item}
              onPress={() => setEtapa(item)}
              style={[
                styles.etapa,
                etapa === item && styles.etapaAtiva
              ]}
            >
              {item}
            </Text>
          ))}
        </ScrollView>

        <View style={{ height: 12 }} />

        <Field
          label="Nota"
          value={nota}
          onChangeText={setNota}
          placeholder="0 a 10 (ex.: 7,5)"
          keyboardType="decimal-pad"
        />

        <Button onPress={salvarNota}>
          Salvar nota
        </Button>
      </Card>

      <Card>
        <Text style={styles.title}>Frequência</Text>

        {aluno ? (
          <Text style={styles.selecionado}>Aluno: {aluno.nome}</Text>
        ) : null}

        <Field
          label="Total de aulas"
          value={totalAulas}
          onChangeText={setTotalAulas}
          keyboardType="number-pad"
        />

        <Field
          label="Faltas"
          value={faltas}
          onChangeText={setFaltas}
          keyboardType="number-pad"
        />

        <Button onPress={salvarFrequencia}>
          Salvar frequência
        </Button>
      </Card>

      <SearchPickerModal
        visible={buscando}
        title="Selecionar aluno"
        items={alunos}
        selectedId={aluno?.id}
        onSelect={setAluno}
        onClose={() => setBuscando(false)}
      />
    </View>
  );
}

const styles = {
  title: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 10
  },

  selecionado: {
    color: COLORS.muted,
    marginBottom: 12
  },

  label: {
    color: COLORS.text,
    fontWeight: '800',
    marginBottom: 7,
    marginTop: 2
  },

  etapa: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    padding: 9,
    marginRight: 8,
    color: COLORS.muted,
    overflow: 'hidden'
  },

  etapaAtiva: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
    color: '#fff'
  }
};
