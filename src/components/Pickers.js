// Pop-ups de seleção: calendário, relógio e lista com busca.
// Feitos só com componentes do React Native, funcionam no Expo Go
// (Android e iPhone) sem bibliotecas nativas extras.
import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View
} from 'react-native';

import { COLORS } from '../styles/theme';
import {
  formatDateBR,
  formatDateLong,
  formatPeriodo,
  fromISODate,
  normalize,
  toISODate,
  todayISO
} from '../utils/format';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const pad = n => String(n).padStart(2, '0');

// ---------------------------------------------------------------------------
// Base: janela que sobe da parte de baixo da tela
// ---------------------------------------------------------------------------

export function Sheet({ visible, title, onClose, children, tall = false }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View style={[styles.sheet, tall && styles.sheetTall]}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={styles.close}>Fechar</Text>
            </Pressable>
          </View>

          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Campo que abre um pop-up (aparência igual à dos campos de texto)
// ---------------------------------------------------------------------------

export function PickerField({ label, value, placeholder, icon, onPress, disabled = false }) {
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <Pressable
        onPress={disabled ? undefined : onPress}
        style={({ pressed }) => [
          styles.pickerInput,
          disabled && styles.disabled,
          pressed && styles.pressed
        ]}
      >
        <Text style={value ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>
          {value || placeholder}
        </Text>
        {icon ? <Text style={styles.pickerIcon}>{icon}</Text> : null}
      </Pressable>
    </View>
  );
}

function ConfirmBar({ label = 'Confirmar', disabled, onPress }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.confirm,
        disabled && styles.confirmDisabled,
        pressed && styles.pressed
      ]}
    >
      <Text style={styles.confirmText}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Calendário
// value/valueEnd/minDate/maxDate no formato "AAAA-MM-DD"
//
// range = false -> escolhe um dia:          onSelect(dia)
// range = true  -> escolhe um período:      onSelect(primeiroDia, ultimoDia)
//   1º toque = primeiro dia, 2º toque = último dia (um toque só = um dia).
// ---------------------------------------------------------------------------

export function DatePickerModal({
  visible,
  value,
  valueEnd,
  range = false,
  minDate,
  maxDate,
  title = 'Escolha a data',
  onSelect,
  onClose
}) {
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(value || null);
  const [selectedEnd, setSelectedEnd] = useState(null);

  // Ao abrir, mostra o mês da data escolhida (ou de hoje / da data mínima).
  useEffect(() => {
    if (!visible) return;
    const base = fromISODate(value) || fromISODate(minDate) || new Date();
    setCursor(new Date(base.getFullYear(), base.getMonth(), 1));
    setSelected(value || null);
    setSelectedEnd(range && value ? valueEnd || value : null);
  }, [visible]);

  function tocarDia(iso) {
    if (!range) {
      setSelected(iso);
      return;
    }

    // Começa um novo período se ainda não há início ou se o anterior já está completo.
    if (!selected || selectedEnd) {
      setSelected(iso);
      setSelectedEnd(null);
    } else if (iso < selected) {
      setSelected(iso);
    } else {
      setSelectedEnd(iso);
    }
  }

  function textoPreview() {
    if (!selected) {
      return range ? 'Toque no primeiro dia da falta' : 'Toque em um dia do calendário';
    }
    if (!range) return formatDateLong(selected);
    if (!selectedEnd) {
      return `Primeiro dia: ${formatDateBR(selected)}\nToque no último dia, ou confirme só este dia`;
    }
    return formatPeriodo(selected, selectedEnd);
  }

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const hoje = todayISO();

  const isDisabled = iso => (minDate && iso < minDate) || (maxDate && iso > maxDate);

  const weeks = useMemo(() => {
    const first = new Date(year, month, 1).getDay();
    const total = new Date(year, month + 1, 0).getDate();
    const cells = [
      ...Array(first).fill(null),
      ...Array.from({ length: total }, (_, i) => i + 1)
    ];
    while (cells.length % 7) cells.push(null);

    const rows = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return rows;
  }, [year, month]);

  const firstOfMonth = toISODate(new Date(year, month, 1));
  const lastOfMonth = toISODate(new Date(year, month + 1, 0));
  const canPrev = !minDate || firstOfMonth > minDate;
  const canNext = !maxDate || lastOfMonth < maxDate;

  const move = delta => setCursor(new Date(year, month + delta, 1));

  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <View style={styles.monthBar}>
        <Pressable
          onPress={canPrev ? () => move(-1) : undefined}
          style={[styles.monthButton, !canPrev && styles.disabled]}
          hitSlop={8}
        >
          <Text style={styles.monthArrow}>‹</Text>
        </Pressable>

        <Text style={styles.monthTitle}>{MESES[month]} {year}</Text>

        <Pressable
          onPress={canNext ? () => move(1) : undefined}
          style={[styles.monthButton, !canNext && styles.disabled]}
          hitSlop={8}
        >
          <Text style={styles.monthArrow}>›</Text>
        </Pressable>
      </View>

      <View style={styles.weekRow}>
        {SEMANA.map((d, i) => (
          <Text key={i} style={styles.weekDay}>{d}</Text>
        ))}
      </View>

      {weeks.map((week, wi) => (
        <View key={wi} style={styles.weekRow}>
          {week.map((day, di) => {
            if (!day) return <View key={di} style={styles.dayCell} />;

            const iso = toISODate(new Date(year, month, day));
            const disabled = isDisabled(iso);
            const isSelected = iso === selected || (range && iso === selectedEnd);
            const inRange = range && selected && selectedEnd && iso > selected && iso < selectedEnd;
            const isToday = iso === hoje;

            return (
              <Pressable
                key={di}
                onPress={disabled ? undefined : () => tocarDia(iso)}
                style={[styles.dayCell, inRange && styles.dayInRange]}
              >
                <View
                  style={[
                    styles.dayInner,
                    isToday && styles.dayToday,
                    isSelected && styles.daySelected
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      disabled && styles.dayTextDisabled,
                      isSelected && styles.dayTextSelected
                    ]}
                  >
                    {day}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}

      <Text style={styles.preview}>{textoPreview()}</Text>

      <ConfirmBar
        disabled={!selected}
        onPress={() => {
          if (range) onSelect(selected, selectedEnd || selected);
          else onSelect(selected);
          onClose();
        }}
      />
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Relógio (hora + minuto)
// value/minTime no formato "HH:MM". Com minTime, só aceita horários DEPOIS dele.
// ---------------------------------------------------------------------------

export function TimePickerModal({
  visible,
  value,
  minTime,
  title = 'Escolha o horário',
  startHour = 6,
  endHour = 22,
  minuteStep = 5,
  onSelect,
  onClose
}) {
  const [hour, setHour] = useState(null);
  const [minute, setMinute] = useState(null);

  useEffect(() => {
    if (!visible) return;
    const [h, m] = String(value || '').split(':').map(Number);
    setHour(Number.isInteger(h) ? h : null);
    setMinute(Number.isInteger(m) ? m : null);
  }, [visible]);

  const hours = [];
  for (let h = startHour; h <= endHour; h++) hours.push(h);

  const minutes = [];
  for (let m = 0; m < 60; m += minuteStep) minutes.push(m);

  const [minH, minM] = minTime ? minTime.split(':').map(Number) : [null, null];

  const hourDisabled = h => minTime && (h < minH || (h === minH && minM >= 60 - minuteStep));
  const minuteDisabled = m => minTime && hour === minH && m <= minM;

  const valid =
    hour !== null &&
    minute !== null &&
    !hourDisabled(hour) &&
    !minuteDisabled(minute);

  function pickHour(h) {
    setHour(h);
    // Se o minuto escolhido ficou inválido para a nova hora, limpa.
    if (minTime && h === minH && minute !== null && minute <= minM) setMinute(null);
  }

  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <Text style={styles.clockPreview}>
        {hour === null ? '--' : pad(hour)}:{minute === null ? '--' : pad(minute)}
      </Text>

      {minTime ? (
        <Text style={styles.hint}>Precisa ser depois de {minTime}</Text>
      ) : null}

      <Text style={styles.sectionLabel}>Hora</Text>
      <View style={styles.chips}>
        {hours.map(h => {
          const disabled = hourDisabled(h);
          const active = hour === h;
          return (
            <Pressable
              key={h}
              onPress={disabled ? undefined : () => pickHour(h)}
              style={[styles.chip, active && styles.chipActive, disabled && styles.disabled]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{pad(h)}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>Minuto</Text>
      <View style={styles.chips}>
        {minutes.map(m => {
          const disabled = minuteDisabled(m);
          const active = minute === m;
          return (
            <Pressable
              key={m}
              onPress={disabled ? undefined : () => setMinute(m)}
              style={[styles.chip, active && styles.chipActive, disabled && styles.disabled]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{pad(m)}</Text>
            </Pressable>
          );
        })}
      </View>

      <ConfirmBar
        disabled={!valid}
        onPress={() => {
          onSelect(`${pad(hour)}:${pad(minute)}`);
          onClose();
        }}
      />
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Lista com busca por nome (ou matrícula)
// items: [{ id, nome, matricula?, turma? }]
// ---------------------------------------------------------------------------

export function SearchPickerModal({
  visible,
  title = 'Selecionar aluno',
  placeholder = 'Pesquisar por nome ou matrícula',
  emptyText = 'Nenhum aluno encontrado.',
  items,
  selectedId,
  onSelect,
  onClose
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    if (!q) return items;
    return items.filter(
      item => normalize(item.nome).includes(q) || normalize(item.matricula).includes(q)
    );
  }, [items, query]);

  return (
    <Sheet visible={visible} title={title} onClose={onClose} tall>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={placeholder}
        placeholderTextColor="#9aa4b2"
        style={styles.search}
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="while-editing"
      />

      <Text style={styles.count}>
        {filtered.length} de {items.length}
      </Text>

      <FlatList
        data={filtered}
        keyExtractor={item => String(item.id)}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.empty}>{emptyText}</Text>}
        renderItem={({ item }) => {
          const active = item.id === selectedId;
          return (
            <Pressable
              onPress={() => {
                onSelect(item);
                onClose();
              }}
              style={({ pressed }) => [
                styles.row,
                active && styles.rowActive,
                pressed && styles.pressed
              ]}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{item.nome?.charAt(0)?.toUpperCase()}</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{item.nome}</Text>
                <Text style={styles.rowSub}>
                  {[item.matricula, item.turma].filter(Boolean).join(' · ')}
                </Text>
              </View>

              {active ? <Text style={styles.check}>✓</Text> : null}
            </Pressable>
          );
        }}
      />
    </Sheet>
  );
}

const styles = {
  overlay: {
    flex: 1,
    justifyContent: 'flex-end'
  },

  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(16, 27, 45, 0.45)'
  },

  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 28,
    maxHeight: '92%'
  },

  sheetTall: {
    height: '85%'
  },

  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14
  },

  sheetTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800'
  },

  close: {
    color: COLORS.primary,
    fontWeight: '700'
  },

  field: {
    marginBottom: 14
  },

  label: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6
  },

  pickerInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 12,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },

  pickerValue: {
    color: COLORS.text,
    flex: 1
  },

  pickerPlaceholder: {
    color: '#9aa4b2',
    flex: 1
  },

  pickerIcon: {
    fontSize: 16,
    marginLeft: 8
  },

  disabled: {
    opacity: 0.35
  },

  pressed: {
    opacity: 0.7
  },

  confirm: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14
  },

  confirmDisabled: {
    backgroundColor: '#a9b6c9'
  },

  confirmText: {
    color: '#fff',
    fontWeight: '800'
  },

  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10
  },

  monthButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center'
  },

  monthArrow: {
    color: COLORS.primary,
    fontSize: 24,
    fontWeight: '700',
    marginTop: -3
  },

  monthTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800'
  },

  weekRow: {
    flexDirection: 'row'
  },

  weekDay: {
    flex: 1,
    textAlign: 'center',
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 12,
    paddingVertical: 6
  },

  dayCell: {
    flex: 1,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center'
  },

  dayInRange: {
    backgroundColor: '#e6eef9'
  },

  dayInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center'
  },

  dayToday: {
    borderWidth: 1,
    borderColor: COLORS.primary
  },

  daySelected: {
    backgroundColor: COLORS.primary
  },

  dayText: {
    color: COLORS.text,
    fontWeight: '600'
  },

  dayTextDisabled: {
    color: '#c3cad4'
  },

  dayTextSelected: {
    color: '#fff',
    fontWeight: '800'
  },

  preview: {
    textAlign: 'center',
    color: COLORS.muted,
    marginTop: 10,
    lineHeight: 20
  },

  clockPreview: {
    textAlign: 'center',
    color: COLORS.primary,
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: 2
  },

  hint: {
    textAlign: 'center',
    color: COLORS.muted,
    marginTop: 2
  },

  sectionLabel: {
    color: COLORS.text,
    fontWeight: '800',
    marginTop: 14,
    marginBottom: 8
  },

  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },

  chip: {
    width: 52,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center'
  },

  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary
  },

  chipText: {
    color: COLORS.text,
    fontWeight: '700'
  },

  chipTextActive: {
    color: '#fff'
  },

  search: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: COLORS.text,
    backgroundColor: COLORS.background
  },

  count: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 8,
    marginBottom: 6
  },

  empty: {
    textAlign: 'center',
    color: COLORS.muted,
    padding: 24
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf0f4'
  },

  rowActive: {
    backgroundColor: '#e6eef9'
  },

  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e6eef9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12
  },

  avatarText: {
    color: COLORS.primary,
    fontWeight: '900'
  },

  rowTitle: {
    color: COLORS.text,
    fontWeight: '800'
  },

  rowSub: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 2
  },

  check: {
    color: COLORS.primary,
    fontSize: 18,
    fontWeight: '900'
  }
};
