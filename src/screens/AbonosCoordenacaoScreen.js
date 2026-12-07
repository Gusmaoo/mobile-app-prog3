// Coordenação: analisar pedidos de abono de falta (com foto do comprovante).
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View
} from 'react-native';

import { api } from '../api';
import { notify } from '../components/Toast';
import { Sheet } from '../components/Pickers';
import { StatusBadge } from '../components/StatusBadge';
import {
  Button,
  Card,
  ErrorMessage,
  Field,
  Loading,
  PageTitle
} from '../components/UI';
import { COLORS } from '../styles/theme';
import { formatDateBR, formatPeriodo } from '../utils/format';

const FILTROS = [
  ['pendente', 'Pendentes'],
  ['aprovado', 'Aprovados'],
  ['recusado', 'Recusados'],
  ['', 'Todos']
];

export default function AbonosCoordenacaoScreen() {
  const [filtro, setFiltro] = useState('pendente');
  const [pedidos, setPedidos] = useState(null);
  const [erro, setErro] = useState('');
  const [detalhe, setDetalhe] = useState(null);
  const [resposta, setResposta] = useState('');
  const [fotoAberta, setFotoAberta] = useState(false);
  const [salvando, setSalvando] = useState(false);

  async function carregar(status = filtro) {
    try {
      setPedidos(null);
      setPedidos(await api(`/coordenacao/abonos${status ? `?status=${status}` : ''}`));
      setErro('');
    } catch (error) {
      setPedidos([]);
      setErro(error.message);
    }
  }

  useEffect(() => {
    carregar(filtro);
  }, [filtro]);

  async function abrir(id) {
    try {
      setResposta('');
      setDetalhe(await api(`/coordenacao/abonos/${id}`));
    } catch (error) {
      notify('Erro', error.message);
    }
  }

  async function avaliar(status) {
    if (status === 'recusado' && !resposta.trim()) {
      Alert.alert('Atenção', 'Escreva o motivo da recusa para o aluno.');
      return;
    }

    try {
      setSalvando(true);

      await api(`/coordenacao/abonos/${detalhe.id}/avaliar`, {
        method: 'POST',
        body: JSON.stringify({ status, resposta: resposta.trim() })
      });

      setDetalhe(null);
      notify(
        'Pronto',
        status === 'aprovado'
          ? 'Abono aprovado. A frequência do aluno já foi atualizada.'
          : 'Pedido recusado. O aluno verá o motivo informado.'
      );
      carregar();
    } catch (error) {
      Alert.alert('Erro', error.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View>
      <PageTitle
        title="Abono de faltas"
        subtitle="Analise os comprovantes enviados pelos alunos."
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtros}>
        {FILTROS.map(([key, label]) => (
          <Pressable
            key={label}
            onPress={() => setFiltro(key)}
            style={[styles.filtro, filtro === key && styles.filtroAtivo]}
          >
            <Text style={[styles.filtroText, filtro === key && styles.filtroTextAtivo]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ErrorMessage message={erro} />

      {pedidos === null ? <Loading /> : null}

      {pedidos && pedidos.length === 0 ? (
        <Card>
          <Text style={styles.empty}>Nenhuma solicitação aqui.</Text>
        </Card>
      ) : null}

      {(pedidos || []).map(p => (
        <Card key={p.id}>
          <View style={styles.headerLine}>
            <Text style={styles.aluno}>{p.aluno}</Text>
            <StatusBadge status={p.status} />
          </View>

          <Text style={styles.info}>
            {p.matricula}{p.turma ? ` · ${p.turma}` : ''}
          </Text>
          <Text style={styles.info}>
            {p.disciplina} · {formatPeriodo(p.data_falta, p.data_falta_fim)} · {p.quantidade} falta(s)
          </Text>
          <Text style={styles.info}>
            {p.tem_foto ? '📎 Com comprovante' : 'Sem comprovante'}
          </Text>

          <Text style={styles.link} onPress={() => abrir(p.id)}>
            {p.status === 'pendente' ? 'Analisar pedido ›' : 'Ver detalhes ›'}
          </Text>
        </Card>
      ))}

      <Sheet
        visible={!!detalhe}
        title="Pedido de abono"
        onClose={() => setDetalhe(null)}
        tall
      >
        {detalhe ? (
          <ScrollView keyboardShouldPersistTaps="handled">
            <View style={styles.headerLine}>
              <Text style={styles.aluno}>{detalhe.aluno}</Text>
              <StatusBadge status={detalhe.status} />
            </View>

            <Text style={styles.info}>
              {detalhe.matricula}{detalhe.turma ? ` · ${detalhe.turma}` : ''}
            </Text>

            <View style={styles.box}>
              <Linha rotulo="Disciplina" valor={detalhe.disciplina} />
              <Linha
                rotulo={detalhe.data_falta_fim !== detalhe.data_falta ? 'Período da falta' : 'Data da falta'}
                valor={formatPeriodo(detalhe.data_falta, detalhe.data_falta_fim)}
              />
              <Linha rotulo="Faltas a abonar" valor={String(detalhe.quantidade)} />
              {detalhe.frequencia ? (
                <Linha
                  rotulo="Frequência atual"
                  valor={`${detalhe.frequencia.percentual}% · ${detalhe.frequencia.faltas} falta(s), ${detalhe.frequencia.abonadas} abonada(s)`}
                />
              ) : null}
              <Linha rotulo="Enviado em" valor={formatDateBR(String(detalhe.criado_em).slice(0, 10))} />
              <Linha
                rotulo="Chamadas no período"
                valor={(detalhe.frequencia?.historico || [])
                  .filter(h => h.quantidade > 0 && h.data >= detalhe.data_falta && h.data <= detalhe.data_falta_fim)
                  .map(h => [
                    `${formatDateBR(h.data)}: ${h.quantidade} falta(s)`,
                    h.observacao_geral,
                    h.observacao
                  ].filter(Boolean).join(' · '))
                  .join('\n') || 'Nenhuma falta registrada nessas datas.'}
              />
            </View>

            <Text style={styles.sectionTitle}>Chamadas nos dias pedidos</Text>
            {detalhe.chamadas.length ? detalhe.chamadas.map(c => (
              <Text key={c.data} style={styles.info}>
                {formatDateBR(c.data)}{c.observacao_geral ? ` (${c.observacao_geral})` : ''}: {c.quantidade} falta(s)
                {c.observacao ? ` · ${c.observacao}` : ''}
              </Text>
            )) : (
              <Text style={styles.info}>Nenhuma chamada registrada para este aluno nesse período.</Text>
            )}

            <Text style={styles.sectionTitle}>Motivo</Text>
            <Text style={styles.motivo}>{detalhe.motivo}</Text>

            <Text style={styles.sectionTitle}>Comprovante</Text>
            {detalhe.foto ? (
              <Pressable onPress={() => setFotoAberta(true)}>
                <Image source={{ uri: detalhe.foto }} style={styles.foto} resizeMode="cover" />
                <Text style={styles.hint}>Toque na foto para ampliar</Text>
              </Pressable>
            ) : (
              <Text style={styles.info}>O aluno não anexou comprovante.</Text>
            )}

            {detalhe.status === 'pendente' ? (
              <View style={{ marginTop: 16 }}>
                <Field
                  label="Resposta ao aluno (obrigatória para recusar)"
                  value={resposta}
                  onChangeText={setResposta}
                  placeholder="Ex.: atestado aceito / documento ilegível"
                  multiline
                  maxLength={500}
                />

                <Button onPress={salvando ? undefined : () => avaliar('aprovado')}>
                  {salvando ? 'Salvando...' : '✓ Aprovar abono'}
                </Button>

                <Button secondary danger onPress={salvando ? undefined : () => avaliar('recusado')}>
                  ✕ Recusar
                </Button>
              </View>
            ) : detalhe.resposta ? (
              <>
                <Text style={styles.sectionTitle}>Resposta da coordenação</Text>
                <Text style={styles.motivo}>{detalhe.resposta}</Text>
              </>
            ) : null}
          </ScrollView>
        ) : null}
      </Sheet>

      <Modal
        visible={fotoAberta && !!detalhe?.foto}
        transparent
        animationType="fade"
        onRequestClose={() => setFotoAberta(false)}
      >
        <Pressable style={styles.fullscreen} onPress={() => setFotoAberta(false)}>
          {detalhe?.foto ? (
            <Image source={{ uri: detalhe.foto }} style={styles.fullImage} resizeMode="contain" />
          ) : null}
          <Text style={styles.fullHint}>Toque para fechar</Text>
        </Pressable>
      </Modal>
    </View>
  );
}

function Linha({ rotulo, valor }) {
  return (
    <View style={styles.linha}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <Text style={styles.valor}>{valor}</Text>
    </View>
  );
}

const styles = {
  filtros: {
    marginBottom: 14,
    flexGrow: 0
  },

  filtro: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginRight: 8,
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
    alignItems: 'center',
    gap: 8
  },

  aluno: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16,
    flex: 1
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

  box: {
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: 12,
    marginTop: 12
  },

  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    gap: 10
  },

  rotulo: {
    color: COLORS.muted
  },

  valor: {
    color: COLORS.text,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right'
  },

  sectionTitle: {
    color: COLORS.text,
    fontWeight: '800',
    marginTop: 16,
    marginBottom: 6
  },

  motivo: {
    color: COLORS.text,
    lineHeight: 20
  },

  foto: {
    width: '100%',
    height: 260,
    borderRadius: 10,
    backgroundColor: '#eef1f5'
  },

  hint: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6
  },

  fullscreen: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    alignItems: 'center',
    justifyContent: 'center'
  },

  fullImage: {
    width: '100%',
    height: '85%'
  },

  fullHint: {
    color: '#fff',
    marginTop: 10
  }
};
