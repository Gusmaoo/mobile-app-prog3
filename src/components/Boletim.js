// Boletim por disciplina, com a nota de cada bimestre:
//   Matemática
//   Bimestre 1: 10
//   Bimestre 2: 5,5
//   Bimestre 3: —      (ainda não lançada)
//   Bimestre 4: 8
import React from 'react';
import { Text, View } from 'react-native';

import { COLORS } from '../styles/theme';
import { formatNota } from '../utils/format';

const BIMESTRES = [1, 2, 3, 4];

// "1º Bimestre" -> 1   (etapas fora do padrão retornam null)
function numeroBimestre(etapa) {
  const match = String(etapa || '').match(/^\s*([1-4])\s*º?\s*bimestre/i);
  return match ? Number(match[1]) : null;
}

export function agruparPorDisciplina(notas) {
  const grupos = {};

  notas.forEach(nota => {
    if (!grupos[nota.disciplina]) {
      grupos[nota.disciplina] = { disciplina: nota.disciplina, bimestres: {}, outras: [] };
    }
    const g = grupos[nota.disciplina];
    const numero = numeroBimestre(nota.etapa);

    if (numero) g.bimestres[numero] = Number(nota.nota);
    else g.outras.push({ etapa: nota.etapa, nota: Number(nota.nota) });
  });

  return Object.values(grupos)
    .map(g => {
      const valores = [...Object.values(g.bimestres), ...g.outras.map(o => o.nota)];
      const media = valores.length
        ? valores.reduce((a, b) => a + b, 0) / valores.length
        : null;
      return { ...g, media };
    })
    .sort((a, b) => a.disciplina.localeCompare(b.disciplina));
}

function corDaNota(valor) {
  if (valor === undefined || valor === null) return COLORS.muted;
  return valor < 6 ? COLORS.danger : COLORS.primary;
}

export function BoletimDisciplina({ grupo, compact = false }) {
  return (
    <View style={compact ? styles.compact : null}>
      <View style={styles.header}>
        <Text style={styles.disciplina}>{grupo.disciplina}</Text>
        <Text style={styles.media}>
          Média: <Text style={{ color: corDaNota(grupo.media) }}>{formatNota(grupo.media)}</Text>
        </Text>
      </View>

      {BIMESTRES.map(b => {
        const valor = grupo.bimestres[b];
        return (
          <View key={b} style={styles.line}>
            <Text style={styles.etapa}>Bimestre {b}:</Text>
            <Text style={[styles.nota, { color: corDaNota(valor) }]}>{formatNota(valor)}</Text>
          </View>
        );
      })}

      {grupo.outras.map(o => (
        <View key={o.etapa} style={styles.line}>
          <Text style={styles.etapa}>{o.etapa}:</Text>
          <Text style={[styles.nota, { color: corDaNota(o.nota) }]}>{formatNota(o.nota)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = {
  compact: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf0f4'
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },

  disciplina: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16
  },

  media: {
    color: COLORS.muted,
    fontWeight: '700'
  },

  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#f0f2f6'
  },

  etapa: {
    color: COLORS.muted
  },

  nota: {
    fontWeight: '900',
    fontSize: 16
  }
};
