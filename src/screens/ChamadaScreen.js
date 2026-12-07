import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { api } from '../api';
import { DatePickerModal, PickerField } from '../components/Pickers';
import { notify } from '../components/Toast';
import { Button, Card, Loading, PageTitle } from '../components/UI';
import { COLORS } from '../styles/theme';
import { formatDateLong, todayISO } from '../utils/format';

export default function ChamadaScreen({ user }) {
  const [data, setData] = useState(todayISO());
  const [calendario, setCalendario] = useState(false);
  const [alunos, setAlunos] = useState(null);
  const [turma, setTurma] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let atual = true; // ignora a resposta de uma data que já foi trocada
    setAlunos(null);
    api(`/professor/chamada?data=${data}`)
      .then(lista => atual && setAlunos(lista))
      .catch(error => {
        if (!atual) return;
        setAlunos([]);
        notify('Erro', error.message);
      });
    return () => { atual = false; };
  }, [data]);

  const alterar = (id, campos) =>
    setAlunos(lista => lista.map(a => (a.id === id ? { ...a, ...campos } : a)));

  async function salvar(daTurma) {
    try {
      setSalvando(true);
      await api('/professor/chamada', {
        method: 'POST',
        body: JSON.stringify({
          data,
          turma,
          observacao_geral: daTurma[0].observacao_geral,
          registros: daTurma.map(a => ({ aluno_id: a.id, quantidade: a.quantidade, observacao: a.observacao }))
        })
      });
      notify('Sucesso', `Chamada da turma ${turma} salva.`);
    } catch (error) {
      notify('Erro', error.message);
    } finally {
      setSalvando(false);
    }
  }

  const turmas = [...new Set((alunos || []).map(a => a.turma))].sort();
  const daTurma = (alunos || []).filter(a => a.turma === turma);

  return (
    <View>
      <PageTitle title="Chamada" subtitle={`Disciplina: ${user.disciplina}`} />

      <PickerField label="Data" icon="📅" value={formatDateLong(data)} onPress={() => setCalendario(true)} />

      {alunos === null ? <Loading /> : (
        <>
          <Text style={styles.label}>Turma</Text>
          <View style={styles.turmas}>
            {turmas.map(t => (
              <Pressable key={t} onPress={() => setTurma(t)} style={[styles.turma, t === turma && styles.turmaAtiva]}>
                <Text style={[styles.turmaTexto, t === turma && { color: '#fff' }]}>{t}</Text>
              </Pressable>
            ))}
          </View>

          {daTurma.length ? (
            <TextInput
              value={daTurma[0].observacao_geral}
              onChangeText={observacao_geral =>
                setAlunos(lista => lista.map(a => (a.turma === turma ? { ...a, observacao_geral } : a)))
              }
              placeholder="Observação geral da aula (ex.: Dia de prova)"
              placeholderTextColor="#9aa4b2"
              accessibilityLabel="Observação geral da aula"
              maxLength={300}
              style={[styles.input, { marginTop: 0, marginBottom: 14, backgroundColor: '#fff' }]}
            />
          ) : null}

          {daTurma.map(a => (
            <Card key={a.id}>
              <View style={styles.linha}>
                <Text style={styles.nome}>{a.nome}</Text>

                <Pressable
                  accessibilityLabel={`Remover falta de ${a.nome}`}
                  onPress={() => alterar(a.id, { quantidade: Math.max(0, a.quantidade - 1) })}
                  style={styles.botao}
                >
                  <Text style={styles.sinal}>−</Text>
                </Pressable>
                <Text style={[styles.quantidade, a.quantidade > 0 && { color: COLORS.danger }]}>{a.quantidade}</Text>
                <Pressable
                  accessibilityLabel={`Adicionar falta para ${a.nome}`}
                  onPress={() => alterar(a.id, { quantidade: Math.min(10, a.quantidade + 1) })}
                  style={styles.botao}
                >
                  <Text style={styles.sinal}>+</Text>
                </Pressable>
              </View>

              <TextInput
                value={a.observacao}
                onChangeText={observacao => alterar(a.id, { observacao })}
                placeholder="Observação (opcional)"
                placeholderTextColor="#9aa4b2"
                maxLength={300}
                style={styles.input}
              />
            </Card>
          ))}

          {daTurma.length ? (
            <Button onPress={salvando ? undefined : () => salvar(daTurma)}>
              {salvando ? 'Salvando...' : 'Salvar chamada'}
            </Button>
          ) : (
            <Text style={{ color: COLORS.muted }}>
              {turmas.length ? 'Selecione a turma para fazer a chamada.' : 'Nenhum aluno cadastrado.'}
            </Text>
          )}
        </>
      )}

      <DatePickerModal
        visible={calendario}
        value={data}
        maxDate={todayISO()}
        onSelect={setData}
        onClose={() => setCalendario(false)}
      />
    </View>
  );
}

const styles = {
  label: { color: COLORS.text, fontWeight: '800', marginBottom: 7 },
  turmas: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  turma: {
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, backgroundColor: '#fff',
    paddingHorizontal: 18, paddingVertical: 11, marginRight: 8, marginBottom: 8
  },
  turmaAtiva: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  turmaTexto: { color: COLORS.muted, fontWeight: '800' },
  linha: { flexDirection: 'row', alignItems: 'center' },
  nome: { flex: 1, color: COLORS.text, fontWeight: '800', marginRight: 8 },
  botao: {
    width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border,
    alignItems: 'center', justifyContent: 'center'
  },
  sinal: { color: COLORS.primary, fontSize: 24, fontWeight: '800' },
  quantidade: { width: 34, textAlign: 'center', fontSize: 18, fontWeight: '900', color: COLORS.muted },
  input: {
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, paddingHorizontal: 12,
    paddingVertical: 8, marginTop: 10, color: COLORS.text
  }
};
