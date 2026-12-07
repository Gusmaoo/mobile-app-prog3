const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const { hashPassword } = require('./auth');

const DATA_DIR = path.join(__dirname, '..', 'data');

// portal.db  -> dados da aplicação (VERSIONADO no Git)
// sessoes.db -> tokens de login (NÃO versionado: ignorado no .gitignore)
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'portal.db');
const SESSIONS_FILE = process.env.SESSIONS_FILE || path.join(DATA_DIR, 'sessoes.db');

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
fs.mkdirSync(path.dirname(SESSIONS_FILE), { recursive: true });

const db = new DatabaseSync(DB_FILE);

const TIPOS_USUARIO = ['aluno', 'professor', 'coordenador'];

const usuariosTableSql = name => `
  CREATE TABLE IF NOT EXISTS ${name} (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo        TEXT NOT NULL CHECK (tipo IN (${TIPOS_USUARIO.map(t => `'${t}'`).join(', ')})),
    nome        TEXT NOT NULL,
    email       TEXT NOT NULL UNIQUE COLLATE NOCASE,
    senha_hash  TEXT NOT NULL,
    matricula   TEXT NOT NULL UNIQUE,
    curso       TEXT,
    turma       TEXT,
    telefone    TEXT,
    disciplina  TEXT,
    criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
  );
`;

// Bancos criados antes do perfil "coordenador" têm uma restrição CHECK que só
// aceita aluno/professor. O SQLite não altera CHECK, então a tabela é recriada
// mantendo todos os dados (procedimento recomendado na documentação do SQLite).
function migrarTiposDeUsuario() {
  const atual = db.prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'usuarios'"
  ).get();

  if (!atual || atual.sql.includes("'coordenador'")) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    db.exec('BEGIN;');
    db.exec(usuariosTableSql('usuarios_novo'));
    db.exec(`
      INSERT INTO usuarios_novo (id, tipo, nome, email, senha_hash, matricula, curso, turma, telefone, disciplina, criado_em)
      SELECT id, tipo, nome, email, senha_hash, matricula, curso, turma, telefone, disciplina, criado_em FROM usuarios;
      DROP TABLE usuarios;
      ALTER TABLE usuarios_novo RENAME TO usuarios;
    `);
    db.exec('COMMIT;');
    console.log('[db] Tabela usuarios atualizada para aceitar coordenadores.');
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

// journal_mode = DELETE grava cada alteração direto no portal.db
// (sem arquivo -wal pendente), então o arquivo commitado está sempre completo.
db.exec(`
  PRAGMA journal_mode = DELETE;
  PRAGMA foreign_keys = ON;

  -- sessões foram movidas para sessoes.db (fora do Git)
  DROP TABLE IF EXISTS sessoes;
`);

migrarTiposDeUsuario();

db.exec(usuariosTableSql('usuarios'));

db.exec(`

  CREATE TABLE IF NOT EXISTS notas (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    professor_id  INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    disciplina    TEXT NOT NULL,
    etapa         TEXT NOT NULL,
    nota          REAL NOT NULL CHECK (nota BETWEEN 0 AND 10),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (aluno_id, disciplina, etapa)
  );

  CREATE TABLE IF NOT EXISTS frequencias (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    professor_id  INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    disciplina    TEXT NOT NULL,
    total_aulas   INTEGER NOT NULL CHECK (total_aulas >= 0),
    faltas        INTEGER NOT NULL CHECK (faltas >= 0),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (aluno_id, disciplina)
  );

  CREATE TABLE IF NOT EXISTS disponibilidades (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    professor_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    data          TEXT NOT NULL,
    hora_inicio   TEXT NOT NULL,
    hora_fim      TEXT NOT NULL,
    local         TEXT NOT NULL,
    criado_em     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS agendamentos (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    disponibilidade_id  INTEGER NOT NULL REFERENCES disponibilidades(id) ON DELETE CASCADE,
    aluno_id            INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    assunto             TEXT NOT NULL,
    observacao          TEXT,
    status              TEXT NOT NULL DEFAULT 'agendado'
                        CHECK (status IN ('agendado', 'cancelado', 'concluido')),
    criado_em           TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Pedidos de abono de falta enviados pelo aluno e avaliados pela coordenação.
  -- A foto do comprovante fica no próprio banco (BLOB), já redimensionada pelo app.
  CREATE TABLE IF NOT EXISTS abonos (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id        INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    disciplina      TEXT NOT NULL,
    data_falta      TEXT NOT NULL,          -- primeiro dia da falta
    data_falta_fim  TEXT,                   -- último dia (NULL = um dia só)
    quantidade      INTEGER NOT NULL DEFAULT 1 CHECK (quantidade >= 1),
    motivo          TEXT NOT NULL,
    foto            BLOB,
    foto_tipo       TEXT,
    status          TEXT NOT NULL DEFAULT 'pendente'
                    CHECK (status IN ('pendente', 'aprovado', 'recusado')),
    resposta        TEXT,
    coordenador_id  INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    criado_em       TEXT NOT NULL DEFAULT (datetime('now')),
    avaliado_em     TEXT
  );

  -- Faltas lançadas na chamada, por dia. O total acumulado continua em frequencias.
  CREATE TABLE IF NOT EXISTS chamadas (
    aluno_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    professor_id  INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    disciplina    TEXT NOT NULL,
    data          TEXT NOT NULL,
    quantidade    INTEGER NOT NULL CHECK (quantidade >= 0),
    observacao    TEXT,
    PRIMARY KEY (aluno_id, disciplina, data)
  );

  -- Uma linha por chamada feita (turma + dia), com a observação geral (ex.: "Dia de prova").
  CREATE TABLE IF NOT EXISTS chamada_observacoes (
    disciplina  TEXT NOT NULL,
    turma       TEXT NOT NULL,
    data        TEXT NOT NULL,
    observacao  TEXT NOT NULL,
    PRIMARY KEY (disciplina, turma, data)
  );

  CREATE TABLE IF NOT EXISTS notificacoes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    titulo      TEXT NOT NULL,
    mensagem    TEXT NOT NULL,
    lida        INTEGER NOT NULL DEFAULT 0,
    criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Bancos criados antes do abono por período não têm a coluna data_falta_fim.
function adicionarColunaSeFaltar(tabela, coluna, definicao) {
  const existe = db.prepare(`PRAGMA table_info(${tabela})`).all().some(c => c.name === coluna);
  if (!existe) {
    db.exec(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${definicao}`);
    console.log(`[db] Coluna ${tabela}.${coluna} adicionada.`);
  }
}

adicionarColunaSeFaltar('abonos', 'data_falta_fim', 'TEXT');

function isoDate(daysFromToday) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function seed() {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM usuarios').get();
  if (total > 0) return;

  const senha = hashPassword('123456');

  const insertUser = db.prepare(`
    INSERT INTO usuarios (tipo, nome, email, senha_hash, matricula, curso, turma, telefone, disciplina)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const prof = id => Number(id.lastInsertRowid);

  const profMat = prof(insertUser.run('professor', 'Carlos Henrique Lima', 'professor@escola.com', senha, 'P001', null, null, '(11) 90000-0001', 'Matemática'));
  const profPort = prof(insertUser.run('professor', 'Mariana Duarte Costa', 'professora@escola.com', senha, 'P002', null, null, '(11) 90000-0002', 'Português'));

  const aluno1 = prof(insertUser.run('aluno', 'Ana Beatriz Souza', 'aluno@escola.com', senha, 'A2024001', 'Ensino Médio', '2º A', null, null));
  const aluno2 = prof(insertUser.run('aluno', 'Pedro Alves Martins', 'pedro@escola.com', senha, 'A2024002', 'Ensino Médio', '2º A', null, null));
  const aluno3 = prof(insertUser.run('aluno', 'Julia Ferreira Rocha', 'julia@escola.com', senha, 'A2024003', 'Ensino Médio', '2º B', null, null));

  const insertNota = db.prepare(`
    INSERT INTO notas (aluno_id, professor_id, disciplina, etapa, nota) VALUES (?, ?, ?, ?, ?)
  `);

  [
    [aluno1, profMat, 'Matemática', '1º Bimestre', 5.5],
    [aluno1, profMat, 'Matemática', '2º Bimestre', 6.0],
    [aluno1, profPort, 'Português', '1º Bimestre', 8.5],
    [aluno1, profPort, 'Português', '2º Bimestre', 9.0],
    [aluno2, profMat, 'Matemática', '1º Bimestre', 7.0],
    [aluno2, profPort, 'Português', '1º Bimestre', 6.5],
    [aluno3, profMat, 'Matemática', '1º Bimestre', 9.5],
    [aluno3, profPort, 'Português', '1º Bimestre', 7.5]
  ].forEach(row => insertNota.run(...row));

  const insertFreq = db.prepare(`
    INSERT INTO frequencias (aluno_id, professor_id, disciplina, total_aulas, faltas) VALUES (?, ?, ?, ?, ?)
  `);

  [
    [aluno1, profMat, 'Matemática', 40, 11],
    [aluno1, profPort, 'Português', 36, 2],
    [aluno2, profMat, 'Matemática', 40, 4],
    [aluno2, profPort, 'Português', 36, 6],
    [aluno3, profMat, 'Matemática', 40, 0],
    [aluno3, profPort, 'Português', 36, 1]
  ].forEach(row => insertFreq.run(...row));

  const insertDisp = db.prepare(`
    INSERT INTO disponibilidades (professor_id, data, hora_inicio, hora_fim, local) VALUES (?, ?, ?, ?, ?)
  `);

  const d1 = prof(insertDisp.run(profMat, isoDate(2), '14:00', '15:00', 'Sala de Atendimento'));
  insertDisp.run(profMat, isoDate(4), '10:00', '11:00', 'Sala 12');
  insertDisp.run(profPort, isoDate(3), '15:00', '16:00', 'Biblioteca');
  insertDisp.run(profPort, isoDate(6), '09:00', '10:00', 'Sala de Atendimento');

  db.prepare(`
    INSERT INTO agendamentos (disponibilidade_id, aluno_id, assunto, observacao) VALUES (?, ?, ?, ?)
  `).run(d1, aluno1, 'Dúvidas de funções do 2º grau', 'Revisar exercícios da lista 3');

  console.log('[db] Banco criado com dados de demonstração.');
}

// Garante a conta de demonstração da coordenação (também em bancos já existentes),
// usada pelo botão "Preencher acesso de demonstração".
function seedCoordenador() {
  const existe = db.prepare("SELECT 1 FROM usuarios WHERE tipo = 'coordenador' LIMIT 1").get();
  const emailUsado = db.prepare("SELECT 1 FROM usuarios WHERE email = 'coordenador@escola.com'").get();
  if (existe || emailUsado) return;

  db.prepare(`
    INSERT INTO usuarios (tipo, nome, email, senha_hash, matricula, telefone)
    VALUES ('coordenador', 'Roberta Nunes Prado', 'coordenador@escola.com', ?, 'C001', '(11) 90000-0003')
  `).run(hashPassword('123456'));

  console.log('[db] Conta de demonstração da coordenação criada.');
}

seed();
seedCoordenador();

adicionarColunaSeFaltar('usuarios', 'total_aulas', 'INTEGER');
adicionarColunaSeFaltar('usuarios', 'foto', 'TEXT');
adicionarColunaSeFaltar('chamada_observacoes', 'professor_id', 'INTEGER');

// Professores já cadastrados herdam o total que vinham lançando.
db.exec(`
  UPDATE usuarios SET total_aulas = (
    SELECT NULLIF(MAX(total_aulas), 0) FROM frequencias f WHERE f.disciplina = usuarios.disciplina
  )
  WHERE tipo = 'professor' AND total_aulas IS NULL
`);

const sessionsDb = new DatabaseSync(SESSIONS_FILE);

sessionsDb.exec(`
  PRAGMA journal_mode = DELETE;

  CREATE TABLE IF NOT EXISTS sessoes (
    token       TEXT PRIMARY KEY,
    usuario_id  INTEGER NOT NULL,
    criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

module.exports = { db, sessionsDb, DB_FILE, SESSIONS_FILE };
