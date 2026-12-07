// Aluno: solicitar abono de falta para a coordenação, com foto do atestado/comprovante.
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  Text,
  View
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { api } from '../api';
import { notify } from '../components/Toast';
import { DatePickerModal, PickerField } from '../components/Pickers';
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
import {
  diasNoPeriodo,
  diasUteisNoPeriodo,
  formatDateLong,
  formatPeriodo,
  todayISO
} from '../utils/format';

// Reduz a foto (largura máx. 1280px, JPEG 60%) antes de enviar:
// uma foto de celular de ~4 MB vira ~150-300 KB, o que mantém o banco
// (versionado no Git) leve e o envio rápido.
async function prepararFoto(uri) {
  const contexto = ImageManipulator.manipulate(uri, { maxWidth: 1280 });
  const imagem = await contexto.renderAsync();
  const resultado = await imagem.saveAsync({
    compress: 0.6,
    format: SaveFormat.JPEG,
    base64: true
  });

  return { uri: resultado.uri, base64: resultado.base64 };
}

export default function AbonoScreen() {
  const [frequencias, setFrequencias] = useState(null);
  const [pedidos, setPedidos] = useState([]);
  const [erro, setErro] = useState('');

  const [disciplina, setDisciplina] = useState('');
  const [dataFalta, setDataFalta] = useState('');     // primeiro dia
  const [dataFaltaFim, setDataFaltaFim] = useState(''); // último dia
  const [quantidade, setQuantidade] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [foto, setFoto] = useState(null); // { uri, base64 }
  const [calendario, setCalendario] = useState(false);
  const [processandoFoto, setProcessandoFoto] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function carregar() {
    try {
      const [freq, meus] = await Promise.all([api('/faltas'), api('/abonos')]);
      setFrequencias(freq);
      setPedidos(meus);
      setErro('');
    } catch (error) {
      setFrequencias([]);
      setErro(error.message);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  async function escolherFoto(origem) {
    try {
      let resultado;

      if (origem === 'camera') {
        const permissao = await ImagePicker.requestCameraPermissionsAsync();
        if (!permissao.granted) {
          notify('Permissão negada', 'Permita o acesso à câmera para fotografar o comprovante.');
          return;
        }
        resultado = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
      } else {
        resultado = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      }

      if (resultado.canceled || !resultado.assets?.length) return;

      setProcessandoFoto(true);
      setFoto(await prepararFoto(resultado.assets[0].uri));
    } catch (error) {
      notify('Erro', 'Não foi possível carregar a foto. Tente novamente.');
    } finally {
      setProcessandoFoto(false);
    }
  }

  function escolherPeriodo(inicio, fim) {
    setDataFalta(inicio);
    setDataFaltaFim(fim);
    // Sugere 1 falta por dia útil do período (o aluno pode ajustar).
    setQuantidade(String(Math.max(1, diasUteisNoPeriodo(inicio, fim))));
  }

  async function enviar() {
    if (!disciplina || !dataFalta || !motivo.trim()) {
      notify('Atenção', 'Escolha a disciplina, o(s) dia(s) da falta e descreva o motivo.');
      return;
    }

    const qtd = Number(quantidade);
    if (!Number.isInteger(qtd) || qtd < 1) {
      notify('Atenção', 'Informe quantas faltas deseja abonar (número inteiro).');
      return;
    }

    if (!foto) {
      const continuar = await new Promise(resolve =>
        Alert.alert(
          'Sem comprovante',
          'Pedidos sem foto do atestado ou comprovante têm menos chance de aprovação. Enviar assim mesmo?',
          [
            { text: 'Adicionar foto', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Enviar sem foto', onPress: () => resolve(true) }
          ]
        )
      );
      if (!continuar) return;
    }

    try {
      setEnviando(true);

      await api('/abonos', {
        method: 'POST',
        body: JSON.stringify({
          disciplina,
          data_falta: dataFalta,
          data_falta_fim: dataFaltaFim || dataFalta,
          quantidade: qtd,
          motivo: motivo.trim(),
          foto_base64: foto ? `data:image/jpeg;base64,${foto.base64}` : null
        })
      });

      setDisciplina('');
      setDataFalta('');
      setDataFaltaFim('');
      setQuantidade('1');
      setMotivo('');
      setFoto(null);

      notify('Solicitação enviada', 'A coordenação vai analisar seu pedido de abono.');
      carregar();
    } catch (error) {
      notify('Erro', error.message);
    } finally {
      setEnviando(false);
    }
  }

  if (frequencias === null) {
    return <Loading />;
  }

  const comFaltas = frequencias.filter(f => f.faltas - f.abonadas > 0);

  return (
    <View>
      <PageTitle
        title="Abono de faltas"
        subtitle="Envie o atestado ou outro comprovante para a coordenação analisar."
      />

      <ErrorMessage message={erro} />

      <Card>
        <Text style={styles.cardTitle}>Nova solicitação</Text>

        <Text style={styles.label}>Disciplina</Text>

        {comFaltas.length === 0 ? (
          <Text style={styles.muted}>Você não tem faltas para abonar.</Text>
        ) : (
          <View style={styles.chips}>
            {comFaltas.map(f => {
              const ativo = disciplina === f.disciplina;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setDisciplina(f.disciplina)}
                  style={[styles.chip, ativo && styles.chipActive]}
                >
                  <Text style={[styles.chipText, ativo && styles.chipTextActive]}>
                    {f.disciplina}
                  </Text>
                  <Text style={[styles.chipSub, ativo && styles.chipTextActive]}>
                    {f.faltas - f.abonadas} falta(s)
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <PickerField
          label="Dia(s) da falta"
          icon="📅"
          value={
            !dataFalta
              ? ''
              : dataFaltaFim && dataFaltaFim !== dataFalta
                ? formatPeriodo(dataFalta, dataFaltaFim)
                : formatDateLong(dataFalta)
          }
          placeholder="Toque para escolher um dia ou um período"
          onPress={() => setCalendario(true)}
        />

        <Text style={styles.dica}>
          Faltou mais de um dia? No calendário, toque no primeiro
          e depois no último dia.
        </Text>

        <Field
          label="Quantidade de faltas"
          value={quantidade}
          onChangeText={setQuantidade}
          keyboardType="number-pad"
        />

        {dataFalta && diasNoPeriodo(dataFalta, dataFaltaFim) > 1 ? (
          <Text style={styles.dica}>
            Sugerimos {diasUteisNoPeriodo(dataFalta, dataFaltaFim)} (dias de segunda a sexta do
            período). Ajuste se tiver mais de uma aula por dia na disciplina.
          </Text>
        ) : null}

        <Field
          label="Motivo"
          value={motivo}
          onChangeText={setMotivo}
          placeholder="Ex.: consulta médica, atestado de 2 dias"
          multiline
          maxLength={500}
        />

        <Text style={styles.label}>Comprovante (foto)</Text>

        {foto ? (
          <View>
            <Image source={{ uri: foto.uri }} style={styles.preview} resizeMode="cover" />
            <Button secondary danger onPress={() => setFoto(null)}>
              Remover foto
            </Button>
          </View>
        ) : (
          <View style={styles.photoRow}>
            <View style={{ flex: 1 }}>
              <Button secondary onPress={() => escolherFoto('camera')}>
                📷 Tirar foto
              </Button>
            </View>
            <View style={{ flex: 1 }}>
              <Button secondary onPress={() => escolherFoto('galeria')}>
                🖼️ Galeria
              </Button>
            </View>
          </View>
        )}

        {processandoFoto ? <Text style={styles.muted}>Preparando foto...</Text> : null}

        <View style={{ height: 6 }} />

        <Button onPress={enviando || processandoFoto ? undefined : enviar}>
          {enviando ? 'Enviando...' : 'Solicitar abono'}
        </Button>
      </Card>

      <PageTitle title="Minhas solicitações" />

      {pedidos.length === 0 ? (
        <Card>
          <Text style={styles.muted}>Nenhuma solicitação enviada.</Text>
        </Card>
      ) : null}

      {pedidos.map(p => (
        <Card key={p.id}>
          <View style={styles.headerLine}>
            <Text style={styles.disciplina}>{p.disciplina}</Text>
            <StatusBadge status={p.status} />
          </View>

          <Text style={styles.info}>
            {formatPeriodo(p.data_falta, p.data_falta_fim)} · {p.quantidade} falta(s)
          </Text>
          <Text style={styles.info}>Motivo: {p.motivo}</Text>
          <Text style={styles.info}>
            {p.tem_foto ? '📎 Comprovante anexado' : 'Sem comprovante'}
          </Text>

          {p.resposta ? (
            <Text style={styles.resposta}>Coordenação: {p.resposta}</Text>
          ) : null}
        </Card>
      ))}

      <DatePickerModal
        visible={calendario}
        title="Dia(s) da falta"
        range
        value={dataFalta}
        valueEnd={dataFaltaFim}
        maxDate={todayISO()}
        onSelect={escolherPeriodo}
        onClose={() => setCalendario(false)}
      />
    </View>
  );
}

const styles = {
  cardTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 12
  },

  label: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6
  },

  muted: {
    color: COLORS.muted,
    marginBottom: 12
  },

  dica: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: -8,
    marginBottom: 14
  },

  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14
  },

  chip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12
  },

  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary
  },

  chipText: {
    color: COLORS.text,
    fontWeight: '800'
  },

  chipSub: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 2
  },

  chipTextActive: {
    color: '#fff'
  },

  photoRow: {
    flexDirection: 'row',
    gap: 8
  },

  preview: {
    width: '100%',
    height: 220,
    borderRadius: 10,
    backgroundColor: '#eef1f5',
    marginBottom: 4
  },

  headerLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },

  disciplina: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16
  },

  info: {
    color: COLORS.muted,
    marginTop: 5
  },

  resposta: {
    color: COLORS.text,
    marginTop: 10,
    padding: 10,
    backgroundColor: COLORS.background,
    borderRadius: 8
  }
};
