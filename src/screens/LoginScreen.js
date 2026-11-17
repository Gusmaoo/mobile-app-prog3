import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';

import { api, saveToken } from '../api';
import {
  Button,
  Card,
  ErrorMessage,
  Field
} from '../components/UI';
import { COLORS } from '../styles/theme';

const PERFIS = {
  aluno: { aba: 'Aluno', titulo: 'aluno', demo: 'aluno@escola.com' },
  professor: { aba: 'Professor', titulo: 'professor', demo: 'professor@escola.com' },
  coordenador: { aba: 'Coordenação', titulo: 'coordenador', demo: 'coordenador@escola.com' }
};

export default function LoginScreen({
  onLogin,
  onRegister
}) {
  const [tipo, setTipo] = useState('aluno');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function entrar() {
    setErro('');

    if (!email || !senha) {
      setErro('Informe o e-mail e a senha.');
      return;
    }

    try {
      setCarregando(true);

      const data = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          senha,
          tipo
        })
      });

      await saveToken(data.token);
      onLogin(data.usuario);
    } catch (error) {
      setErro(error.message);
    } finally {
      setCarregando(false);
    }
  }

  const perfil = PERFIS[tipo];

  function preencherDemo() {
    setEmail(perfil.demo);
    setSenha('123456');
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>PE</Text>
        </View>

        <Text style={styles.brand}>Portal Escolar</Text>
        <Text style={styles.subtitle}>Área acadêmica</Text>

        <Card>
          <View style={styles.tabs}>
            {Object.entries(PERFIS).map(([key, p]) => (
              <Pressable
                key={key}
                onPress={() => {
                  setTipo(key);
                  setErro('');
                }}
                style={[styles.tab, tipo === key && styles.tabActive]}
              >
                <Text style={[styles.tabText, tipo === key && styles.tabTextActive]}>
                  {p.aba}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.title}>
            Acesso do {perfil.titulo}
          </Text>

          <ErrorMessage message={erro} />

          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            placeholder={perfil.demo}
            keyboardType="email-address"
          />

          <Field
            label="Senha"
            value={senha}
            onChangeText={setSenha}
            placeholder="Digite sua senha"
            secureTextEntry
          />

          <Button onPress={entrar}>
            {carregando ? 'Entrando...' : 'Entrar no portal'}
          </Button>

          <Button
            secondary
            onPress={preencherDemo}
          >
            Preencher acesso de demonstração
          </Button>

          <Button
            secondary
            onPress={() => onRegister(tipo)}
          >
            Cadastrar novo {perfil.titulo}
          </Button>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.dark
  },

  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 22
  },

  logo: {
    width: 58,
    height: 58,
    borderRadius: 15,
    backgroundColor: COLORS.primary,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12
  },

  logoText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 20
  },

  brand: {
    color: '#fff',
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '800'
  },

  subtitle: {
    color: '#b7c4d7',
    textAlign: 'center',
    marginBottom: 24
  },

  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: 4,
    marginBottom: 15
  },

  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center'
  },

  tabActive: {
    backgroundColor: COLORS.primary
  },

  tabText: {
    color: COLORS.muted,
    fontWeight: '800',
    fontSize: 13
  },

  tabTextActive: {
    color: '#fff'
  },

  title: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '800',
    marginBottom: 16
  }
});