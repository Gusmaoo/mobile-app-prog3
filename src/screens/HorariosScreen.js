import React, { useEffect, useState } from 'react';
import {
  Text,
  View
} from 'react-native';

import { api } from '../api';
import { notify } from '../components/Toast';
import {
  DatePickerModal,
  PickerField,
  TimePickerModal
} from '../components/Pickers';
import {
  Button,
  Card,
  Field,
  Loading,
  PageTitle
} from '../components/UI';
import { COLORS } from '../styles/theme';
import { formatDateBR, formatDateLong, todayISO } from '../utils/format';

// "14:30" + 60 min -> "15:30" (limitado a 23:55)
function somarMinutos(hora, minutos) {
  const [h, m] = hora.split(':').map(Number);
  const total = Math.min(h * 60 + m + minutos, 23 * 60 + 55);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export default function HorariosScreen() {
  const [horarios, setHorarios] = useState(null);
  const [data, setData] = useState('');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [local, setLocal] = useState('Sala de Atendimento');
  const [popup, setPopup] = useState(null); // 'data' | 'inicio' | 'fim'
  const [salvando, setSalvando] = useState(false);

  async function carregar() {
    try {
      setHorarios(await api('/professor/meus-horarios'));
    } catch (error) {
      setHorarios([]);
      notify('Erro', error.message);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  function escolherInicio(hora) {
    setInicio(hora);
    // Sugere 1 hora de duração quando o término está vazio ou ficou antes do início.
    if (!fim || fim <= hora) setFim(somarMinutos(hora, 60));
  }

  async function salvar() {
    if (!data || !inicio || !fim) {
      notify('Atenção', 'Escolha a data e os horários de início e término.');
      return;
    }

    try {
      setSalvando(true);

      await api('/professor/disponibilidades', {
        method: 'POST',
        body: JSON.stringify({
          data,
          hora_inicio: inicio,
          hora_fim: fim,
          local
        })
      });

      setData('');
      setInicio('');
      setFim('');

      notify('Sucesso', 'Horário disponibilizado.');
      carregar();
    } catch (error) {
      notify('Erro', error.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View>
      <PageTitle
        title="Horários de atendimento"
        subtitle="Disponibilize horários para aulas extras."
      />

      <Card>
        <PickerField
          label="Data"
          icon="📅"
          value={data ? formatDateLong(data) : ''}
          placeholder="Toque para abrir o calendário"
          onPress={() => setPopup('data')}
        />

        <View style={styles.row}>
          <View style={styles.col}>
            <PickerField
              label="Início"
              icon="🕒"
              value={inicio}
              placeholder="--:--"
              onPress={() => setPopup('inicio')}
            />
          </View>

          <View style={styles.col}>
            <PickerField
              label="Término"
              icon="🕒"
              value={fim}
              placeholder="--:--"
              onPress={() => setPopup('fim')}
            />
          </View>
        </View>

        <Field
          label="Local"
          value={local}
          onChangeText={setLocal}
        />

        <Button onPress={salvando ? undefined : salvar}>
          {salvando ? 'Salvando...' : 'Disponibilizar horário'}
        </Button>
      </Card>

      {horarios === null ? <Loading /> : null}

      {horarios && horarios.length === 0 ? (
        <Card>
          <Text style={styles.empty}>Nenhum horário disponibilizado ainda.</Text>
        </Card>
      ) : null}

      {(horarios || []).map(horario => (
        <Card key={horario.id}>
          <Text style={styles.date}>
            {formatDateBR(horario.data)}
          </Text>

          <Text style={styles.info}>
            {horario.hora_inicio} às {horario.hora_fim}
          </Text>

          <Text style={styles.info}>{horario.local}</Text>

          <Text style={styles.status}>
            {horario.situacao}
          </Text>
        </Card>
      ))}

      <DatePickerModal
        visible={popup === 'data'}
        title="Data do atendimento"
        value={data}
        minDate={todayISO()}
        onSelect={setData}
        onClose={() => setPopup(null)}
      />

      <TimePickerModal
        visible={popup === 'inicio'}
        title="Horário de início"
        value={inicio}
        onSelect={escolherInicio}
        onClose={() => setPopup(null)}
      />

      <TimePickerModal
        visible={popup === 'fim'}
        title="Horário de término"
        value={fim}
        minTime={inicio || undefined}
        onSelect={setFim}
        onClose={() => setPopup(null)}
      />
    </View>
  );
}

const styles = {
  row: {
    flexDirection: 'row',
    gap: 10
  },

  col: {
    flex: 1
  },

  date: {
    color: COLORS.text,
    fontWeight: '800'
  },

  info: {
    color: COLORS.muted,
    marginTop: 5
  },

  status: {
    color: COLORS.primary,
    fontWeight: '800',
    marginTop: 8
  },

  empty: {
    color: COLORS.muted,
    textAlign: 'center'
  }
};
