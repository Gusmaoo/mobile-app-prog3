import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

import {
  api,
  clearSession,
  getCurrentUser,
  setUnauthorizedHandler
} from './src/api';

import LoginScreen from './src/screens/LoginScreen';
import CadastroAlunoScreen from './src/screens/CadastroAlunoScreen';
import CadastroProfessorScreen from './src/screens/CadastroProfessorScreen';
import AlunoDashboardScreen from './src/screens/AlunoDashboardScreen';
import NotasScreen from './src/screens/NotasScreen';
import FrequenciaScreen from './src/screens/FrequenciaScreen';
import EstudosScreen from './src/screens/EstudosScreen';
import AgendamentoScreen from './src/screens/AgendamentoScreen';
import ProfessorDashboardScreen from './src/screens/ProfessorDashboardScreen';
import AlunosScreen from './src/screens/AlunosScreen';
import LancamentosScreen from './src/screens/LancamentosScreen';
import HorariosScreen from './src/screens/HorariosScreen';
import AgendamentosScreen from './src/screens/AgendamentosScreen';
import AbonoScreen from './src/screens/AbonoScreen';
import CadastroCoordenadorScreen from './src/screens/CadastroCoordenadorScreen';
import CoordenadorDashboardScreen from './src/screens/CoordenadorDashboardScreen';
import AulasCoordenacaoScreen from './src/screens/AulasCoordenacaoScreen';
import AbonosCoordenacaoScreen from './src/screens/AbonosCoordenacaoScreen';

import ChamadasScreen from './src/screens/ChamadasScreen';
import ChamadaScreen from './src/screens/ChamadaScreen';
import ContaScreen from './src/screens/ContaScreen';
import NotificacoesScreen from './src/screens/NotificacoesScreen';
import { notify, ToastHost } from './src/components/Toast';

import { COLORS } from './src/styles/theme';

const alunoMenu = [
  ['dashboard', 'Visão geral'],
  ['notas', 'Notas'],
  ['frequencia', 'Frequência'],
  ['abono', 'Abono de faltas'],
  ['estudos', 'Plano de estudos'],
  ['agendamento', 'Aulas extras']
];

const professorMenu = [
  ['dashboard', 'Visão geral'],
  ['alunos', 'Alunos'],
  ['chamada', 'Chamada'],
  ['historico', 'Chamadas feitas'],
  ['lancamentos', 'Notas'],
  ['horarios', 'Disponibilidades'],
  ['agendamentos', 'Aulas extras']
];

const coordenadorMenu = [
  ['dashboard', 'Visão geral'],
  ['aulas', 'Aulas'],
  ['alunos', 'Notas e presenças'],
  ['historico', 'Chamadas feitas'],
  ['abonos', 'Abonos']
];

const MENUS = {
  aluno: alunoMenu,
  professor: professorMenu,
  coordenador: coordenadorMenu
};

const OVERLINE = {
  aluno: 'PORTAL ACADÊMICO',
  professor: 'ÁREA DOCENTE',
  coordenador: 'COORDENAÇÃO'
};

const CADASTROS = {
  aluno: CadastroAlunoScreen,
  professor: CadastroProfessorScreen,
  coordenador: CadastroCoordenadorScreen
};

export default function App() {
  return (
    <View style={{ flex: 1 }}>
      <Telas />
      <ToastHost />
    </View>
  );
}

function Telas() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [registration, setRegistration] = useState(null);

  useEffect(() => {
    async function restore() {
      try {
        // Usuário vem do banco (via API); o celular guarda apenas o token.
        setUser(await getCurrentUser());
      } catch {
        // Sem conexão com a API ou sessão inválida: volta para o login.
        setUser(null);
      } finally {
        setReady(true);
      }
    }

    restore();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
  }, []);

  if (!ready) {
    return <Text>Carregando...</Text>;
  }

  if (!user) {
    const Cadastro = CADASTROS[registration];

    if (Cadastro) {
      return <Cadastro onBack={() => setRegistration(null)} />;
    }

    return (
      <LoginScreen
        onLogin={setUser}
        onRegister={setRegistration}
      />
    );
  }

  return (
    <Portal
      user={user}
      setUser={setUser}
    />
  );
}

function Portal({ user, setUser }) {
  const [page, setPage] = useState('dashboard');

  const [avisos, setAvisos] = useState([]);
  const ultimoAviso = useRef(0);

  // shortcut: consulta a cada 15s com o app aberto; para avisar com o app fechado, usar push (expo-notifications).
  useEffect(() => {
    let ativo = true;

    async function buscar() {
      try {
        const lista = await api('/notificacoes');
        if (!ativo) return;
        setAvisos(lista);

        const novas = lista.filter(n => !n.lida && n.id > ultimoAviso.current);
        if (!novas.length) return;
        ultimoAviso.current = novas[0].id;
        notify(
          novas[0].titulo,
          novas.length > 1 ? `${novas[0].mensagem} (+${novas.length - 1} em Notificações)` : novas[0].mensagem
        );
      } catch {} // sem conexão: tenta de novo no próximo ciclo
    }

    buscar();
    const timer = setInterval(buscar, 15000);
    return () => {
      ativo = false;
      clearInterval(timer);
    };
  }, [page]);

  const naoLidas = avisos.filter(n => !n.lida).length;
  const menu = [
    ...(MENUS[user.tipo] || alunoMenu),
    ['notificacoes', 'Notificações'],
    ['conta', 'Minha conta']
  ];

  // Marca como lidas ao sair da tela, para o destaque continuar visível enquanto se lê.
  function irPara(destino) {
    if (page === 'notificacoes' && destino !== page && avisos.length) {
      const ate = avisos[0].id;
      setAvisos(lista => lista.map(n => (n.id <= ate ? { ...n, lida: 1 } : n)));
      api('/notificacoes/lidas', { method: 'POST', body: JSON.stringify({ ate }) }).catch(() => {});
    }
    setPage(destino);
  }

  async function logout() {
    try {
      await api('/auth/logout', {
        method: 'POST'
      });
    } catch {}

    await clearSession();
    setUser(null);
  }

  function renderPage() {
    if (page === 'notificacoes') return <NotificacoesScreen itens={avisos} />;
    if (page === 'historico') return <ChamadasScreen />;
    if (page === 'conta') return <ContaScreen user={user} onUpdate={setUser} />;

    if (user.tipo === 'aluno') {
      if (page === 'notas') return <NotasScreen />;
      if (page === 'frequencia') return <FrequenciaScreen />;
      if (page === 'estudos') return <EstudosScreen />;
      if (page === 'agendamento') return <AgendamentoScreen />;
      if (page === 'abono') return <AbonoScreen />;
      return <AlunoDashboardScreen user={user} />;
    }

    if (user.tipo === 'coordenador') {
      if (page === 'aulas') return <AulasCoordenacaoScreen />;
      if (page === 'alunos') return <AlunosScreen titulo="Notas e presenças" />;
      if (page === 'abonos') return <AbonosCoordenacaoScreen />;
      return <CoordenadorDashboardScreen user={user} onNavigate={setPage} />;
    }

    if (page === 'alunos') return <AlunosScreen />;
    if (page === 'lancamentos') {
      return <LancamentosScreen user={user} />;
    }
    if (page === 'chamada') return <ChamadaScreen user={user} />;
    if (page === 'horarios') return <HorariosScreen />;
    if (page === 'agendamentos') return <AgendamentosScreen />;

    return <ProfessorDashboardScreen user={user} />;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <View>
          <Text style={styles.overline}>
            {OVERLINE[user.tipo] || OVERLINE.aluno}
          </Text>

          <Text style={styles.headerTitle}>
            {menu.find(item => item[0] === page)?.[1]}
          </Text>
        </View>

        <Pressable onPress={() => irPara('conta')} accessibilityLabel="Minha conta" style={styles.avatar}>
          {user.foto ? (
            <Image source={{ uri: user.foto }} style={styles.avatar} />
          ) : (
            <Text style={styles.avatarText}>
              {user.nome?.charAt(0)?.toUpperCase()}
            </Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.menu}
      >
        {menu.map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => irPara(key)}
            style={[
              styles.menuButton,
              page === key && styles.menuButtonActive
            ]}
          >
            <Text
              style={[
                styles.menuText,
                page === key && styles.menuTextActive
              ]}
            >
              {key === 'notificacoes' && naoLidas ? `${label} (${naoLidas})` : label}
            </Text>
          </Pressable>
        ))}

        <Pressable
          onPress={logout}
          style={styles.logoutButton}
        >
          <Text style={styles.logoutText}>Sair</Text>
        </Pressable>
      </ScrollView>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
      >
        {renderPage()}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background
  },

  header: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 18,
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },

  overline: {
    color: '#8290a4',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1
  },

  headerTitle: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 4
  },

  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e6eef9',
    alignItems: 'center',
    justifyContent: 'center'
  },

  avatarText: {
    color: COLORS.primary,
    fontWeight: '900',
    fontSize: 17
  },

  menu: {
    backgroundColor: '#fff',
    padding: 10,
    maxHeight: 62
  },

  menuButton: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginRight: 8
  },

  menuButtonActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary
  },

  menuText: {
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 12
  },

  menuTextActive: {
    color: '#fff'
  },

  logoutButton: {
    borderWidth: 1,
    borderColor: '#e8c8ca',
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 9
  },

  logoutText: {
    color: COLORS.danger,
    fontWeight: '700',
    fontSize: 12
  },

  content: {
    flex: 1
  },

  contentContainer: {
    padding: 16,
    paddingBottom: 40
  }
});