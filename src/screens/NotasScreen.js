import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { api } from '../api';
import { agruparPorDisciplina, BoletimDisciplina } from '../components/Boletim';
import {
  Card,
  ErrorMessage,
  Loading,
  PageTitle
} from '../components/UI';
import { COLORS } from '../styles/theme';

export default function NotasScreen() {
  const [notas, setNotas] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    api('/notas')
      .then(setNotas)
      .catch(error => {
        setNotas([]);
        setErro(error.message);
      });
  }, []);

  const disciplinas = useMemo(() => agruparPorDisciplina(notas || []), [notas]);

  if (notas === null) {
    return <Loading />;
  }

  return (
    <View>
      <PageTitle
        title="Boletim acadêmico"
        subtitle="Notas de cada bimestre lançadas pelos professores."
      />

      <ErrorMessage message={erro} />

      {!erro && disciplinas.length === 0 ? (
        <Card>
          <Text style={styles.empty}>Nenhuma nota lançada ainda.</Text>
        </Card>
      ) : null}

      {disciplinas.map(grupo => (
        <Card key={grupo.disciplina}>
          <BoletimDisciplina grupo={grupo} />
        </Card>
      ))}
    </View>
  );
}

const styles = {
  empty: {
    color: COLORS.muted,
    textAlign: 'center'
  }
};
