import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';

import { api } from '../api';
import { notify } from '../components/Toast';
import {
  Button,
  Card,
  Field
} from '../components/UI';
import { COLORS } from '../styles/theme';

export default function CadastroProfessorScreen({ onBack }) {
  const [form, setForm] = useState({
    nome: '',
    matricula: '',
    email: '',
    telefone: '',
    disciplina: '',
    total_aulas: '',
    senha: '',
    confirmarSenha: ''
  });

  function update(key, value) {
    setForm(current => ({
      ...current,
      [key]: value
    }));
  }

  async function cadastrar() {
    try {
      await api('/auth/cadastro-professor', {
        method: 'POST',
        body: JSON.stringify(form)
      });

      notify('Conta criada', 'Agora entre usando seu e-mail e sua senha.');
      onBack();
    } catch (error) {
      notify('Não foi possível criar a conta', error.message);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Card>
        <Text style={styles.title}>Cadastrar professor</Text>
        <Text style={styles.subtitle}>
          Crie um acesso exclusivo para o professor.
        </Text>

        <Field
          label="Nome completo"
          value={form.nome}
          onChangeText={value => update('nome', value)}
        />

        <Field
          label="Matrícula funcional"
          value={form.matricula}
          onChangeText={value => update('matricula', value)}
        />

        <Field
          label="E-mail institucional"
          value={form.email}
          onChangeText={value => update('email', value)}
          keyboardType="email-address"
        />

        <Field
          label="Telefone"
          value={form.telefone}
          onChangeText={value => update('telefone', value)}
          keyboardType="phone-pad"
        />

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Disciplina"
              value={form.disciplina}
              onChangeText={value => update('disciplina', value)}
              placeholder="Ex.: Matemática"
            />
          </View>

          <View style={{ flex: 1 }}>
            <Field
              label="Aulas totais no ano"
              value={form.total_aulas}
              onChangeText={value => update('total_aulas', value)}
              placeholder="Ex.: 80"
              keyboardType="number-pad"
            />
          </View>
        </View>

        <Field
          label="Senha"
          value={form.senha}
          onChangeText={value => update('senha', value)}
          secureTextEntry
        />

        <Field
          label="Confirmar senha"
          value={form.confirmarSenha}
          onChangeText={value => update('confirmarSenha', value)}
          secureTextEntry
        />

        <Button onPress={cadastrar}>
          Cadastrar professor
        </Button>

        <Button secondary onPress={onBack}>
          Voltar
        </Button>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    padding: 20
  },

  title: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '800'
  },

  subtitle: {
    color: COLORS.muted,
    marginTop: 5,
    marginBottom: 20
  }
});