const os = require('node:os');
const express = require('express');
const cors = require('cors');

const { db, sessionsDb, DB_FILE } = require('./db');
const { verifyPassword, hashPassword, newToken } = require('./auth');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.use(cors());
// Limite maior por causa da foto do comprovante de abono (enviada em base64).
app.use(express.json({ limit: '8mb' }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const fail = (status, message) => {
  throw new HttpError(status, message);
};

function publicUser(u) {
  if (!u) return null;
  const { senha_hash, ...rest } = u;
  return rest;
}

function percentual(total, faltas) {
  if (!total) return 100;
  return Math.max(0, Math.round(((total - faltas) / total) * 100));
}

// Frequência por disciplina, descontando as faltas com abono APROVADO pela coordenação.
//   faltas    -> faltas lançadas pelo professor
//   abonadas  -> faltas abonadas (nunca maior que as lançadas)
//   percentual-> presença considerando o abono
function frequenciasDoAluno(alunoId) {
  return db.prepare(`
    SELECT f.id, f.disciplina, f.total_aulas, f.faltas,
           COALESCE((
             SELECT SUM(a.quantidade) FROM abonos a
             WHERE a.aluno_id = f.aluno_id AND a.disciplina = f.disciplina AND a.status = 'aprovado'
           ), 0) AS abonadas
    FROM frequencias f
    WHERE f.aluno_id = ?
    ORDER BY f.disciplina
  `).all(alunoId).map(r => {
    const abonadas = Math.min(r.abonadas, r.faltas);
    const { turma } = db.prepare('SELECT turma FROM usuarios WHERE id = ?').get(alunoId);
    const historico = db.prepare(`
      SELECT c.data, c.quantidade, c.observacao, g.observacao AS observacao_geral
      FROM chamadas c
      LEFT JOIN chamada_observacoes g ON g.disciplina = c.disciplina AND g.data = c.data AND g.turma = ?
      WHERE c.aluno_id = ? AND c.disciplina = ? ORDER BY c.data DESC
    `).all(nomeTurma(turma), alunoId, r.disciplina);
    return { ...r, abonadas, historico, percentual: percentual(r.total_aulas, r.faltas - abonadas) };
  });
}

const ROTULO_TIPO = { aluno: 'alunos', professor: 'professores', coordenador: 'a coordenação' };

function notificar(usuarioId, titulo, mensagem) {
  db.prepare('INSERT INTO notificacoes (usuario_id, titulo, mensagem) VALUES (?, ?, ?)')
    .run(usuarioId, titulo, mensagem);
}

function notificarTodos(tipo, titulo, mensagem) {
  db.prepare('INSERT INTO notificacoes (usuario_id, titulo, mensagem) SELECT id, ?, ? FROM usuarios WHERE tipo = ?')
    .run(titulo, mensagem, tipo);
}

const dataBR = iso => iso.split('-').reverse().join('/');

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function auth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) fail(401, 'Sessão expirada. Entre novamente.');

  const sessao = sessionsDb.prepare('SELECT usuario_id FROM sessoes WHERE token = ?').get(token);
  const user = sessao
    ? db.prepare('SELECT * FROM usuarios WHERE id = ?').get(sessao.usuario_id)
    : null;

  if (!user) fail(401, 'Sessão expirada. Entre novamente.');

  req.user = user;
  req.token = token;
  next();
}

const only = (...tipos) => (req, _res, next) => {
  if (!tipos.includes(req.user.tipo)) {
    fail(403, `Acesso permitido apenas para ${tipos.map(t => ROTULO_TIPO[t]).join(' e ')}.`);
  }
  next();
};

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

function dataValida(valor) {
  return DATA_RE.test(valor) && !Number.isNaN(Date.parse(valor));
}

function hojeLocal() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/auth/login', (req, res) => {
  const email = text(req.body.email);
  const senha = String(req.body.senha || '');
  const tipo = req.body.tipo;

  if (!email || !senha) fail(400, 'Informe o e-mail e a senha.');

  const user = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);

  if (!user || !verifyPassword(senha, user.senha_hash)) {
    fail(401, 'E-mail ou senha inválidos.');
  }

  if (tipo && user.tipo !== tipo) {
    fail(403, `Este acesso é de ${user.tipo}. Selecione a aba correta.`);
  }

  const token = newToken();
  sessionsDb.prepare('INSERT INTO sessoes (token, usuario_id) VALUES (?, ?)').run(token, user.id);

  res.json({ token, usuario: publicUser(user) });
});

// Usuário logado, sempre lido do banco (o celular guarda apenas o token).
app.get('/api/auth/me', auth, (req, res) => {
  res.json({ usuario: publicUser(req.user) });
});

app.post('/api/auth/logout', auth, (req, res) => {
  sessionsDb.prepare('DELETE FROM sessoes WHERE token = ?').run(req.token);
  res.json({ ok: true });
});

function lerTotalAulas(valor) {
  const total = Number(valor);
  if (!Number.isInteger(total) || total < 1 || total > 2000) fail(400, 'Informe a quantidade de aulas totais no ano.');
  return total;
}

function cadastrar(tipo, body) {
  const nome = text(body.nome);
  const matricula = text(body.matricula);
  const email = text(body.email).toLowerCase();
  const senha = String(body.senha || '');

  if (!nome || !matricula || !email || !senha) {
    fail(400, 'Preencha nome, matrícula, e-mail e senha.');
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, 'Informe um e-mail válido.');
  if (senha.length < 6) fail(400, 'A senha deve ter pelo menos 6 caracteres.');
  if (senha !== String(body.confirmarSenha || '')) fail(400, 'As senhas não conferem.');

  const disciplina = tipo === 'professor' ? text(body.disciplina) : null;
  if (tipo === 'professor' && !disciplina) fail(400, 'Informe a disciplina.');
  const totalAulas = tipo === 'professor' ? lerTotalAulas(body.total_aulas) : null;

  const existe = db.prepare('SELECT email, matricula FROM usuarios WHERE email = ? OR matricula = ?').get(email, matricula);
  if (existe) {
    fail(409, existe.email === email ? 'E-mail já cadastrado.' : 'Matrícula já cadastrada.');
  }

  const info = db.prepare(`
    INSERT INTO usuarios (tipo, nome, email, senha_hash, matricula, curso, turma, telefone, disciplina, total_aulas)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    tipo,
    nome,
    email,
    hashPassword(senha),
    matricula,
    tipo === 'aluno' ? text(body.curso) || null : null,
    tipo === 'aluno' ? text(body.turma) || null : null,
    tipo !== 'aluno' ? text(body.telefone) || null : null,
    disciplina,
    totalAulas
  );

  notificarTodos('coordenador', 'Nova conta criada', `${nome} (${tipo}) se cadastrou no portal.`);
  notificar(info.lastInsertRowid, 'Conta criada', `Boas-vindas ao Portal Escolar, ${nome}!`);

  return publicUser(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(info.lastInsertRowid));
}

app.post('/api/auth/cadastro-aluno', (req, res) => {
  res.status(201).json({ usuario: cadastrar('aluno', req.body) });
});

app.post('/api/auth/cadastro-professor', (req, res) => {
  res.status(201).json({ usuario: cadastrar('professor', req.body) });
});

app.post('/api/auth/cadastro-coordenador', (req, res) => {
  res.status(201).json({ usuario: cadastrar('coordenador', req.body) });
});

// ---------------------------------------------------------------------------
// Configurações da conta (só altera os campos enviados)
// ---------------------------------------------------------------------------

app.post('/api/conta', auth, (req, res) => {
  const u = req.user;
  const body = req.body;
  const novo = {};

  if (body.nome !== undefined) {
    novo.nome = text(body.nome);
    if (!novo.nome) fail(400, 'Informe o nome.');
  }
  if (body.telefone !== undefined) novo.telefone = text(body.telefone) || null;

  if (body.foto !== undefined) {
    novo.foto = String(body.foto);
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(novo.foto)) fail(400, 'Foto inválida.');
    if (novo.foto.length > 500000) fail(413, 'A foto é muito grande.');
  }

  if (body.senha !== undefined) {
    if (!verifyPassword(String(body.senhaAtual || ''), u.senha_hash)) fail(400, 'A senha atual está incorreta.');
    if (String(body.senha).length < 6) fail(400, 'A senha deve ter pelo menos 6 caracteres.');
    if (body.senha !== body.confirmarSenha) fail(400, 'As senhas não conferem.');
    novo.senha_hash = hashPassword(String(body.senha));
  }

  if (body.total_aulas !== undefined) {
    if (u.tipo !== 'professor') fail(403, 'Apenas professores informam o total de aulas.');
    novo.total_aulas = lerTotalAulas(body.total_aulas);
    const { maior } = db.prepare('SELECT MAX(faltas) AS maior FROM frequencias WHERE disciplina = ?').get(u.disciplina);
    if (novo.total_aulas < maior) fail(400, `Há aluno com ${maior} faltas; o total não pode ser menor.`);
  }

  const campos = Object.keys(novo); // nomes fixos definidos acima, nunca vindos do cliente
  if (campos.length) {
    db.prepare(`UPDATE usuarios SET ${campos.map(c => `${c} = ?`).join(', ')} WHERE id = ?`)
      .run(...Object.values(novo), u.id);
  }
  if (novo.total_aulas) {
    db.prepare('UPDATE frequencias SET total_aulas = ? WHERE disciplina = ?').run(novo.total_aulas, u.disciplina);
  }
  if (novo.senha_hash) {
    sessionsDb.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND token <> ?').run(u.id, req.token);
  }

  res.json({ usuario: publicUser(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(u.id)) });
});

// ---------------------------------------------------------------------------
// Notificações (cada usuário só enxerga as próprias)
// ---------------------------------------------------------------------------

app.get('/api/notificacoes', auth, (req, res) => {
  res.json(db.prepare(`
    SELECT id, titulo, mensagem, lida, criado_em FROM notificacoes
    WHERE usuario_id = ? ORDER BY id DESC LIMIT 50
  `).all(req.user.id));
});

// "ate" evita marcar como lida uma notificação que o app ainda não recebeu.
app.post('/api/notificacoes/lidas', auth, (req, res) => {
  db.prepare('UPDATE notificacoes SET lida = 1 WHERE usuario_id = ? AND id <= ?')
    .run(req.user.id, Number(req.body.ate) || 0);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Dashboard (aluno, professor e coordenação)
// ---------------------------------------------------------------------------

app.get('/api/dashboard', auth, (req, res) => {
  const u = req.user;

  if (u.tipo === 'aluno') {
    const { media } = db.prepare('SELECT AVG(nota) AS media FROM notas WHERE aluno_id = ?').get(u.id);
    const freq = frequenciasDoAluno(u.id).reduce(
      (acc, f) => ({
        total: acc.total + f.total_aulas,
        faltas: acc.faltas + (f.faltas - f.abonadas)
      }),
      { total: 0, faltas: 0 }
    );
    const { agendamentos } = db.prepare(`
      SELECT COUNT(*) AS agendamentos FROM agendamentos WHERE aluno_id = ? AND status = 'agendado'
    `).get(u.id);

    return res.json({
      media: media == null ? '-' : Number(media).toFixed(1),
      frequencia: percentual(freq.total, freq.faltas),
      faltas: freq.faltas,
      agendamentos
    });
  }

  if (u.tipo === 'coordenador') {
    const conta = sql => db.prepare(sql).get().total;
    return res.json({
      alunos: conta("SELECT COUNT(*) AS total FROM usuarios WHERE tipo = 'aluno'"),
      professores: conta("SELECT COUNT(*) AS total FROM usuarios WHERE tipo = 'professor'"),
      aulas: conta("SELECT COUNT(*) AS total FROM agendamentos WHERE status = 'agendado'"),
      abonosPendentes: conta("SELECT COUNT(*) AS total FROM abonos WHERE status = 'pendente'")
    });
  }

  const { alunos } = db.prepare("SELECT COUNT(*) AS alunos FROM usuarios WHERE tipo = 'aluno'").get();
  const { atendimentos } = db.prepare(`
    SELECT COUNT(*) AS atendimentos FROM agendamentos a
    JOIN disponibilidades d ON d.id = a.disponibilidade_id
    WHERE d.professor_id = ? AND a.status = 'agendado'
  `).get(u.id);
  const { horarios } = db.prepare('SELECT COUNT(*) AS horarios FROM disponibilidades WHERE professor_id = ?').get(u.id);

  res.json({ alunos, atendimentos, horarios });
});

// ---------------------------------------------------------------------------
// Aluno
// ---------------------------------------------------------------------------

app.get('/api/notas', auth, only('aluno'), (req, res) => {
  res.json(db.prepare(`
    SELECT id, disciplina, etapa, nota FROM notas WHERE aluno_id = ? ORDER BY disciplina, etapa
  `).all(req.user.id));
});

app.get('/api/faltas', auth, only('aluno'), (req, res) => {
  res.json(frequenciasDoAluno(req.user.id));
});

app.get('/api/agendamento/disponibilidades', auth, only('aluno'), (_req, res) => {
  res.json(db.prepare(`
    SELECT d.id, d.data, d.hora_inicio, d.hora_fim, d.local,
           p.nome AS professor, p.disciplina
    FROM disponibilidades d
    JOIN usuarios p ON p.id = d.professor_id
    WHERE d.data >= date('now', 'localtime')
      AND NOT EXISTS (
        SELECT 1 FROM agendamentos a WHERE a.disponibilidade_id = d.id AND a.status = 'agendado'
      )
    ORDER BY d.data, d.hora_inicio
  `).all());
});

app.get('/api/agendamento/meus', auth, only('aluno'), (req, res) => {
  res.json(db.prepare(`
    SELECT a.id, a.assunto, a.observacao, a.status,
           d.data, d.hora_inicio, d.hora_fim, d.local,
           p.nome AS professor, p.disciplina
    FROM agendamentos a
    JOIN disponibilidades d ON d.id = a.disponibilidade_id
    JOIN usuarios p ON p.id = d.professor_id
    WHERE a.aluno_id = ?
    ORDER BY d.data DESC, d.hora_inicio DESC
  `).all(req.user.id));
});

app.post('/api/agendamento', auth, only('aluno'), (req, res) => {
  const disponibilidadeId = Number(req.body.disponibilidade_id);
  const assunto = text(req.body.assunto);
  const observacao = text(req.body.observacao) || null;

  if (!disponibilidadeId || !assunto) fail(400, 'Escolha um horário e informe o assunto.');

  const slot = db.prepare('SELECT * FROM disponibilidades WHERE id = ?').get(disponibilidadeId);
  if (!slot) fail(404, 'Horário não encontrado.');

  const ocupado = db.prepare(`
    SELECT 1 FROM agendamentos WHERE disponibilidade_id = ? AND status = 'agendado'
  `).get(disponibilidadeId);
  if (ocupado) fail(409, 'Este horário já foi reservado.');

  const info = db.prepare(`
    INSERT INTO agendamentos (disponibilidade_id, aluno_id, assunto, observacao) VALUES (?, ?, ?, ?)
  `).run(disponibilidadeId, req.user.id, assunto, observacao);

  const quando = `${dataBR(slot.data)} às ${slot.hora_inicio}`;
  notificar(slot.professor_id, 'Aula extra agendada', `${req.user.nome} reservou ${quando}: ${assunto}.`);
  notificar(req.user.id, 'Aula extra agendada', `Sua aula de ${quando} está confirmada.`);
  notificarTodos('coordenador', 'Aula extra agendada', `${req.user.nome} reservou ${quando}.`);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.delete('/api/agendamento/:id', auth, only('aluno'), (req, res) => {
  const info = db.prepare(`
    UPDATE agendamentos SET status = 'cancelado'
    WHERE id = ? AND aluno_id = ? AND status = 'agendado'
  `).run(Number(req.params.id), req.user.id);

  if (!info.changes) fail(404, 'Agendamento não encontrado.');

  const slot = db.prepare(`
    SELECT d.professor_id, d.data, d.hora_inicio FROM agendamentos a
    JOIN disponibilidades d ON d.id = a.disponibilidade_id WHERE a.id = ?
  `).get(Number(req.params.id));
  notificar(slot.professor_id, 'Aula extra cancelada',
    `${req.user.nome} cancelou a aula de ${dataBR(slot.data)} às ${slot.hora_inicio}.`);
  res.json({ ok: true });
});

// --- Abono de faltas (aluno) ------------------------------------------------

const ABONO_CAMPOS = `
  a.id, a.disciplina, a.data_falta, COALESCE(a.data_falta_fim, a.data_falta) AS data_falta_fim,
  a.quantidade, a.motivo, a.status, a.resposta,
  a.criado_em, a.avaliado_em, (a.foto IS NOT NULL) AS tem_foto
`;

const FOTO_TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
const FOTO_MAX_BYTES = 5 * 1024 * 1024;

// Aceita "data:image/jpeg;base64,AAAA..." ou só o base64 + foto_tipo.
function lerFoto(body) {
  const bruto = typeof body.foto_base64 === 'string' ? body.foto_base64.trim() : '';
  if (!bruto) return { foto: null, tipo: null };

  const dataUri = bruto.match(/^data:([\w/+.-]+);base64,(.*)$/s);
  const tipo = (dataUri ? dataUri[1] : text(body.foto_tipo) || 'image/jpeg').toLowerCase();
  const base64 = dataUri ? dataUri[2] : bruto;

  if (!FOTO_TIPOS.includes(tipo)) fail(400, 'Envie a foto em JPG, PNG ou WEBP.');

  const foto = Buffer.from(base64, 'base64');
  if (!foto.length) fail(400, 'Não foi possível ler a foto enviada.');
  if (foto.length > FOTO_MAX_BYTES) fail(413, 'A foto é muito grande (máximo 5 MB).');

  return { foto, tipo };
}

// Faltas que ainda podem ser abonadas numa disciplina (lançadas - aprovadas - pendentes).
function faltasDisponiveisParaAbono(alunoId, disciplina) {
  const freq = db.prepare(
    'SELECT faltas FROM frequencias WHERE aluno_id = ? AND disciplina = ?'
  ).get(alunoId, disciplina);
  if (!freq) return null;

  const { usadas } = db.prepare(`
    SELECT COALESCE(SUM(quantidade), 0) AS usadas FROM abonos
    WHERE aluno_id = ? AND disciplina = ? AND status IN ('pendente', 'aprovado')
  `).get(alunoId, disciplina);

  return Math.max(0, freq.faltas - usadas);
}

app.get('/api/abonos', auth, only('aluno'), (req, res) => {
  res.json(db.prepare(`
    SELECT ${ABONO_CAMPOS} FROM abonos a WHERE a.aluno_id = ? ORDER BY a.criado_em DESC, a.id DESC
  `).all(req.user.id));
});

app.post('/api/abonos', auth, only('aluno'), (req, res) => {
  const disciplina = text(req.body.disciplina);
  const dataFalta = text(req.body.data_falta);
  // Período: data_falta = primeiro dia, data_falta_fim = último dia (opcional).
  const dataFim = text(req.body.data_falta_fim) || dataFalta;
  const quantidade = Number(req.body.quantidade ?? 1);
  const motivo = text(req.body.motivo);

  if (!disciplina) fail(400, 'Escolha a disciplina.');
  if (!dataValida(dataFalta)) fail(400, 'Informe a data da falta.');
  if (!dataValida(dataFim)) fail(400, 'Informe o último dia da falta.');
  if (dataFim < dataFalta) fail(400, 'O último dia não pode ser antes do primeiro.');
  if (dataFim > hojeLocal()) fail(400, 'A data da falta não pode ser no futuro.');

  const dias = Math.round((Date.parse(dataFim) - Date.parse(dataFalta)) / 86400000) + 1;
  if (dias > 60) fail(400, 'O período máximo de um pedido é de 60 dias.');
  if (!Number.isInteger(quantidade) || quantidade < 1) fail(400, 'Informe quantas faltas deseja abonar.');
  if (!motivo) fail(400, 'Descreva o motivo da falta.');

  const disponiveis = faltasDisponiveisParaAbono(req.user.id, disciplina);
  if (disponiveis === null) fail(400, 'Não há frequência lançada nesta disciplina.');
  if (quantidade > disponiveis) {
    fail(400, disponiveis === 0
      ? 'Todas as faltas desta disciplina já foram abonadas ou estão em análise.'
      : `Você pode solicitar no máximo ${disponiveis} falta(s) nesta disciplina.`);
  }

  const { foto, tipo } = lerFoto(req.body);

  const info = db.prepare(`
    INSERT INTO abonos (aluno_id, disciplina, data_falta, data_falta_fim, quantidade, motivo, foto, foto_tipo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id, disciplina, dataFalta,
    dataFim === dataFalta ? null : dataFim,
    quantidade, motivo, foto, tipo
  );

  notificarTodos('coordenador', 'Novo pedido de abono', `${req.user.nome} pediu abono em ${disciplina}.`);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

// ---------------------------------------------------------------------------
// Alunos (consulta por professores e coordenação)
// ---------------------------------------------------------------------------

app.get('/api/alunos', auth, only('professor', 'coordenador'), (_req, res) => {
  res.json(db.prepare(`
    SELECT id, nome, matricula, email, curso, turma FROM usuarios WHERE tipo = 'aluno' ORDER BY nome
  `).all());
});

app.get('/api/alunos/:id/resumo', auth, only('professor', 'coordenador'), (req, res) => {
  const id = Number(req.params.id);
  const aluno = db.prepare(`
    SELECT id, nome, matricula, email, curso, turma FROM usuarios WHERE id = ? AND tipo = 'aluno'
  `).get(id);
  if (!aluno) fail(404, 'Aluno não encontrado.');

  const notas = db.prepare(`
    SELECT id, disciplina, etapa, nota FROM notas WHERE aluno_id = ? ORDER BY disciplina, etapa
  `).all(id);

  res.json({ aluno, notas, faltas: frequenciasDoAluno(id) });
});

// ---------------------------------------------------------------------------
// Professor
// ---------------------------------------------------------------------------

function alunoExiste(id) {
  const aluno = db.prepare("SELECT id FROM usuarios WHERE id = ? AND tipo = 'aluno'").get(id);
  if (!aluno) fail(404, 'Aluno não encontrado.');
}

app.post('/api/professor/notas', auth, only('professor'), (req, res) => {
  const alunoId = Number(req.body.aluno_id);
  const disciplina = req.user.disciplina || text(req.body.disciplina);
  const etapa = text(req.body.etapa);
  const nota = Number(req.body.nota);

  if (!alunoId || !disciplina || !etapa) fail(400, 'Informe aluno, disciplina e etapa.');
  if (req.body.nota === '' || !Number.isFinite(nota) || nota < 0 || nota > 10) {
    fail(400, 'A nota deve estar entre 0 e 10.');
  }
  alunoExiste(alunoId);

  db.prepare(`
    INSERT INTO notas (aluno_id, professor_id, disciplina, etapa, nota) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (aluno_id, disciplina, etapa)
    DO UPDATE SET nota = excluded.nota, professor_id = excluded.professor_id, atualizado_em = datetime('now')
  `).run(alunoId, req.user.id, disciplina, etapa, nota);

  notificar(alunoId, 'Nota publicada', `${disciplina}, ${etapa}: ${String(nota).replace('.', ',')}.`);

  res.json({ ok: true });
});

// "3º b", "3 B" e "3B" são a mesma turma.
const nomeTurma = turma => String(turma || '').toUpperCase().replace(/[\sº°ª.-]/g, '') || 'SEM TURMA';

// Professor vê as próprias chamadas; a coordenação vê todas.
app.get('/api/chamadas', auth, only('professor', 'coordenador'), (req, res) => {
  const dono = req.user.tipo === 'professor' ? req.user.id : null;
  const chamadas = db.prepare(`
    SELECT g.disciplina, g.turma, g.data, g.observacao, p.nome AS professor
    FROM chamada_observacoes g
    LEFT JOIN usuarios p ON p.id = g.professor_id
    WHERE (? IS NULL OR g.professor_id = ?)
    ORDER BY g.data DESC, g.turma, g.disciplina
  `).all(dono, dono);

  const faltas = db.prepare(`
    SELECT c.aluno_id, c.quantidade, c.observacao, u.nome AS aluno, u.turma
    FROM chamadas c JOIN usuarios u ON u.id = c.aluno_id
    WHERE c.disciplina = ? AND c.data = ? AND c.quantidade > 0
    ORDER BY u.nome
  `);

  res.json(chamadas.map(c => ({
    ...c,
    faltas: faltas.all(c.disciplina, c.data).filter(f => nomeTurma(f.turma) === c.turma)
  })));
});

// Chamadas salvas antes de existir o histórico ganham a sua linha.
for (const c of db.prepare(`
  SELECT c.disciplina, c.data, c.professor_id, u.turma FROM chamadas c JOIN usuarios u ON u.id = c.aluno_id
`).all()) {
  db.prepare(`
    INSERT INTO chamada_observacoes (disciplina, turma, data, observacao, professor_id) VALUES (?, ?, ?, '', ?)
    ON CONFLICT (disciplina, turma, data) DO UPDATE SET professor_id = COALESCE(professor_id, excluded.professor_id)
  `).run(c.disciplina, nomeTurma(c.turma), c.data, c.professor_id);
}

app.get('/api/professor/chamada', auth, only('professor'), (req, res) => {
  const data = text(req.query.data);
  if (!dataValida(data)) fail(400, 'Escolha a data da chamada.');

  res.json(db.prepare(`
    SELECT u.id, u.nome, u.turma, COALESCE(c.quantidade, 0) AS quantidade, COALESCE(c.observacao, '') AS observacao
    FROM usuarios u
    LEFT JOIN chamadas c ON c.aluno_id = u.id AND c.disciplina = ? AND c.data = ?
    WHERE u.tipo = 'aluno'
    ORDER BY u.nome
  `).all(req.user.disciplina, data).map(a => {
    const turma = nomeTurma(a.turma);
    const geral = db.prepare('SELECT observacao FROM chamada_observacoes WHERE disciplina = ? AND turma = ? AND data = ?')
      .get(req.user.disciplina, turma, data);
    return { ...a, turma, observacao_geral: geral?.observacao || '' };
  }));
});

// Salvar de novo a mesma data corrige a chamada: só a diferença entra no acumulado.
app.post('/api/professor/chamada', auth, only('professor'), (req, res) => {
  const { disciplina, total_aulas: total, id: professorId } = req.user;
  const data = text(req.body.data);
  const registros = req.body.registros;

  if (!total) fail(400, 'Informe o total de aulas em Minha conta.');
  if (!dataValida(data) || data > hojeLocal()) fail(400, 'Escolha uma data válida (não futura).');
  if (!Array.isArray(registros) || !registros.length) fail(400, 'Nenhum aluno na chamada.');

  const turma = nomeTurma(req.body.turma);
  const geral = text(req.body.observacao_geral).slice(0, 300);

  db.exec('BEGIN');
  try {
    // Gravada mesmo sem faltas, para a chamada aparecer no histórico.
    db.prepare(`
      INSERT INTO chamada_observacoes (disciplina, turma, data, observacao, professor_id) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (disciplina, turma, data)
      DO UPDATE SET observacao = excluded.observacao, professor_id = excluded.professor_id
    `).run(disciplina, turma, data, geral, professorId);

    for (const r of registros) {
      const alunoId = Number(r.aluno_id);
      const quantidade = Number(r.quantidade);
      const observacao = text(r.observacao).slice(0, 300) || null;
      if (!Number.isInteger(quantidade) || quantidade < 0 || quantidade > 10) fail(400, 'Quantidade de faltas inválida.');
      alunoExiste(alunoId);

      const antes = db.prepare('SELECT quantidade FROM chamadas WHERE aluno_id = ? AND disciplina = ? AND data = ?')
        .get(alunoId, disciplina, data)?.quantidade || 0;
      const freq = db.prepare('SELECT faltas FROM frequencias WHERE aluno_id = ? AND disciplina = ?')
        .get(alunoId, disciplina);
      const faltas = Math.max(0, (freq?.faltas || 0) + quantidade - antes);
      if (faltas > total) fail(400, 'As faltas passariam do total de aulas. Ajuste o total em Minha conta.');

      if (quantidade || observacao) {
        db.prepare(`
          INSERT INTO chamadas (aluno_id, professor_id, disciplina, data, quantidade, observacao) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT (aluno_id, disciplina, data)
          DO UPDATE SET quantidade = excluded.quantidade, observacao = excluded.observacao, professor_id = excluded.professor_id
        `).run(alunoId, professorId, disciplina, data, quantidade, observacao);
      } else {
        db.prepare('DELETE FROM chamadas WHERE aluno_id = ? AND disciplina = ? AND data = ?').run(alunoId, disciplina, data);
      }

      db.prepare(`
        INSERT INTO frequencias (aluno_id, professor_id, disciplina, total_aulas, faltas) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (aluno_id, disciplina)
        DO UPDATE SET total_aulas = excluded.total_aulas, faltas = excluded.faltas,
                      professor_id = excluded.professor_id, atualizado_em = datetime('now')
      `).run(alunoId, professorId, disciplina, total, faltas);

      if (quantidade !== antes) {
        notificar(alunoId, 'Frequência atualizada', `${disciplina}, ${dataBR(data)}: ${quantidade} falta(s).`);
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  res.json({ ok: true });
});

app.get('/api/professor/meus-horarios', auth, only('professor'), (req, res) => {
  const rows = db.prepare(`
    SELECT d.id, d.data, d.hora_inicio, d.hora_fim, d.local, u.nome AS aluno
    FROM disponibilidades d
    LEFT JOIN agendamentos a ON a.disponibilidade_id = d.id AND a.status = 'agendado'
    LEFT JOIN usuarios u ON u.id = a.aluno_id
    WHERE d.professor_id = ?
    ORDER BY d.data DESC, d.hora_inicio DESC
  `).all(req.user.id);

  res.json(rows.map(({ aluno, ...h }) => ({
    ...h,
    situacao: aluno ? `Reservado por ${aluno}` : 'Disponível'
  })));
});

app.post('/api/professor/disponibilidades', auth, only('professor'), (req, res) => {
  const data = text(req.body.data);
  const inicio = text(req.body.hora_inicio);
  const fim = text(req.body.hora_fim);
  const local = text(req.body.local) || 'Sala de Atendimento';

  if (!dataValida(data)) fail(400, 'Escolha a data do atendimento.');
  if (data < hojeLocal()) fail(400, 'A data do atendimento não pode estar no passado.');
  if (!/^\d{2}:\d{2}$/.test(inicio) || !/^\d{2}:\d{2}$/.test(fim)) {
    fail(400, 'Informe os horários no formato HH:MM.');
  }
  if (fim <= inicio) fail(400, 'O horário de término deve ser depois do início.');

  const info = db.prepare(`
    INSERT INTO disponibilidades (professor_id, data, hora_inicio, hora_fim, local) VALUES (?, ?, ?, ?, ?)
  `).run(req.user.id, data, inicio, fim, local);

  const aviso = `${req.user.nome} (${req.user.disciplina}): ${dataBR(data)}, ${inicio} às ${fim}, ${local}.`;
  notificarTodos('aluno', 'Nova aula extra disponível', aviso);
  notificarTodos('coordenador', 'Nova aula extra criada', aviso);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.get('/api/professor/agendamentos', auth, only('professor'), (req, res) => {
  res.json(db.prepare(`
    SELECT a.id, a.assunto, a.observacao, a.status,
           d.data, d.hora_inicio, d.hora_fim, d.local,
           u.nome AS aluno, u.matricula
    FROM agendamentos a
    JOIN disponibilidades d ON d.id = a.disponibilidade_id
    JOIN usuarios u ON u.id = a.aluno_id
    WHERE d.professor_id = ?
    ORDER BY d.data, d.hora_inicio
  `).all(req.user.id));
});

// ---------------------------------------------------------------------------
// Coordenação
// ---------------------------------------------------------------------------

// Todas as aulas/atendimentos de todos os professores, com a reserva ativa (se houver).
app.get('/api/coordenacao/aulas', auth, only('coordenador'), (_req, res) => {
  const rows = db.prepare(`
    SELECT d.id, d.data, d.hora_inicio, d.hora_fim, d.local,
           p.nome AS professor, p.disciplina,
           a.assunto, u.nome AS aluno, u.matricula
    FROM disponibilidades d
    JOIN usuarios p ON p.id = d.professor_id
    LEFT JOIN agendamentos a ON a.disponibilidade_id = d.id AND a.status = 'agendado'
    LEFT JOIN usuarios u ON u.id = a.aluno_id
    ORDER BY d.data DESC, d.hora_inicio DESC
  `).all();

  res.json(rows.map(r => ({ ...r, situacao: r.aluno ? 'Reservada' : 'Disponível' })));
});

app.get('/api/coordenacao/abonos', auth, only('coordenador'), (req, res) => {
  const status = text(req.query.status);
  const filtro = ['pendente', 'aprovado', 'recusado'].includes(status) ? status : null;

  res.json(db.prepare(`
    SELECT ${ABONO_CAMPOS}, u.nome AS aluno, u.matricula, u.turma
    FROM abonos a
    JOIN usuarios u ON u.id = a.aluno_id
    WHERE (? IS NULL OR a.status = ?)
    ORDER BY (a.status = 'pendente') DESC, a.criado_em DESC, a.id DESC
  `).all(filtro, filtro));
});

// Detalhe com a foto do comprovante em data URI (pronta para o <Image> do app).
app.get('/api/coordenacao/abonos/:id', auth, only('coordenador'), (req, res) => {
  const abono = db.prepare(`
    SELECT ${ABONO_CAMPOS}, a.aluno_id, a.foto, a.foto_tipo, u.nome AS aluno, u.matricula, u.turma
    FROM abonos a
    JOIN usuarios u ON u.id = a.aluno_id
    WHERE a.id = ?
  `).get(Number(req.params.id));

  if (!abono) fail(404, 'Solicitação não encontrada.');

  const { foto, foto_tipo, ...resto } = abono;
  const freq = frequenciasDoAluno(abono.aluno_id).find(f => f.disciplina === abono.disciplina) || null;

  res.json({
    ...resto,
    // O que o professor registrou nos dias pedidos.
    chamadas: db.prepare(`
      SELECT c.data, c.quantidade, c.observacao, g.observacao AS observacao_geral
      FROM chamadas c
      LEFT JOIN chamada_observacoes g ON g.disciplina = c.disciplina AND g.data = c.data AND g.turma = ?
      WHERE c.aluno_id = ? AND c.disciplina = ? AND c.data BETWEEN ? AND ? ORDER BY c.data
    `).all(nomeTurma(abono.turma), abono.aluno_id, abono.disciplina, abono.data_falta, abono.data_falta_fim),
    frequencia: freq,
    foto: foto ? `data:${foto_tipo || 'image/jpeg'};base64,${Buffer.from(foto).toString('base64')}` : null
  });
});

app.post('/api/coordenacao/abonos/:id/avaliar', auth, only('coordenador'), (req, res) => {
  const id = Number(req.params.id);
  const status = text(req.body.status);
  const resposta = text(req.body.resposta) || null;

  if (!['aprovado', 'recusado'].includes(status)) fail(400, 'Escolha aprovar ou recusar.');
  if (status === 'recusado' && !resposta) fail(400, 'Informe o motivo da recusa para o aluno.');

  const abono = db.prepare('SELECT * FROM abonos WHERE id = ?').get(id);
  if (!abono) fail(404, 'Solicitação não encontrada.');
  if (abono.status !== 'pendente') fail(409, 'Esta solicitação já foi avaliada.');

  if (status === 'aprovado') {
    const freq = db.prepare(
      'SELECT faltas FROM frequencias WHERE aluno_id = ? AND disciplina = ?'
    ).get(abono.aluno_id, abono.disciplina);
    const { aprovadas } = db.prepare(`
      SELECT COALESCE(SUM(quantidade), 0) AS aprovadas FROM abonos
      WHERE aluno_id = ? AND disciplina = ? AND status = 'aprovado'
    `).get(abono.aluno_id, abono.disciplina);

    if (!freq || aprovadas + abono.quantidade > freq.faltas) {
      fail(409, 'O abono ultrapassa as faltas lançadas para o aluno nesta disciplina.');
    }
  }

  db.prepare(`
    UPDATE abonos
    SET status = ?, resposta = ?, coordenador_id = ?, avaliado_em = datetime('now')
    WHERE id = ?
  `).run(status, resposta, req.user.id, id);

  notificar(abono.aluno_id, `Abono ${status}`,
    `Seu pedido de abono em ${abono.disciplina} foi ${status}.${resposta ? ` ${resposta}` : ''}`);

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Erros
// ---------------------------------------------------------------------------

app.use('/api', (_req, _res) => fail(404, 'Rota não encontrada.'));

app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ erro: err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ erro: 'Arquivo muito grande. Envie uma foto menor.' });
  }
  console.error(err);
  res.status(500).json({ erro: 'Erro interno do servidor.' });
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter(i => i && i.family === 'IPv4' && !i.internal)
    .map(i => i.address);
}

app.listen(PORT, HOST, () => {
  console.log(`\nAPI do Portal Escolar rodando na porta ${PORT}`);
  console.log(`Banco de dados: ${DB_FILE}`);
  console.log(`  Local:  http://localhost:${PORT}/api`);
  lanAddresses().forEach(ip => console.log(`  Rede:   http://${ip}:${PORT}/api`));
  console.log('');
});
