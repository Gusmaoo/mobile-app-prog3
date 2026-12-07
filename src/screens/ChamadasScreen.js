// Chamadas feitas: o professor vê as suas, a coordenação vê todas.
import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput } from 'react-native';

import { api } from '../api';
import { Card, ErrorMessage, Loading, PageTitle } from '../components/UI';
import { COLORS } from '../styles/theme';
import { formatDateBR, normalize } from '../utils/format';

export default function ChamadasScreen() {
  const [chamadas, setChamadas] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [aberta, setAberta] = useState('');

  useEffect(() => {
    api('/chamadas')
      .then(setChamadas)
      .catch(error => {
        setChamadas([]);
        setErro(error.message);
      });
  }, []);

  if (chamadas === null) return <Loading />;

  const q = normalize(busca);
  const lista = chamadas.filter(c =>
    normalize([formatDateBR(c.data), c.disciplina, c.turma, c.professor, c.observacao, ...c.faltas.map(f => f.aluno)].join(' ')).includes(q)
  );

  return (
    <>
      <PageTitle title="Chamadas feitas" subtitle="Toque numa chamada para ver quem faltou." />
      <ErrorMessage message={erro} />

      <TextInput
        value={busca}
        onChangeText={setBusca}
        placeholder="Data, turma, professor, aluno ou observação"
        placeholderTextColor="#9aa4b2"
        accessibilityLabel="Pesquisar chamadas"
        style={{
          borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, backgroundColor: '#fff',
          paddingHorizontal: 13, paddingVertical: 11, marginBottom: 14, color: COLORS.text
        }}
      />

      {!erro && !lista.length ? <Text style={{ color: COLORS.muted }}>Nenhuma chamada encontrada.</Text> : null}

      {lista.map(c => (
        <Pressable key={[c.data, c.disciplina, c.turma].join('|')} accessibilityRole="button" onPress={() => setAberta(aberta === [c.data, c.disciplina, c.turma].join('|') ? '' : [c.data, c.disciplina, c.turma].join('|'))}>
          <Card>
            <Text style={{ color: COLORS.text, fontWeight: '800' }}>
              {formatDateBR(c.data)} · {c.disciplina} · {c.turma}
            </Text>
            {c.observacao ? (
              <Text style={{ color: COLORS.warning, fontWeight: '800', marginTop: 4 }}>{c.observacao}</Text>
            ) : null}
            <Text style={{ color: COLORS.muted, marginTop: 4 }}>
              {c.faltas.length} com falta · {c.professor}
            </Text>

            {aberta === [c.data, c.disciplina, c.turma].join('|') ? c.faltas.map(f => (
              <Text key={f.aluno_id} style={{ color: COLORS.danger, marginTop: 8 }}>
                {f.aluno}: {f.quantidade} falta(s){f.observacao ? ` · ${f.observacao}` : ''}
              </Text>
            )) : null}
          </Card>
        </Pressable>
      ))}
    </>
  );
}
