/**
 * Massa de testes: instituições, equipe, professores, alunos, turmas, atividades, provas e laboratório.
 *
 *   node server/scripts/seed-demo.ts            cria (ou refaz do zero) os dados de demonstração
 *   node server/scripts/seed-demo.ts --remove   apaga só os dados de demonstração
 *
 * Todas as contas usam a mesma senha: DEMO_PASSWORD ou uma sorteada, mostrada no fim.
 * Contas e instituições têm ids fixos com o prefixo de300000, e a limpeza é feita só por esses ids:
 * nada criado por pessoas de verdade é apagado. As turmas daqui somem junto com a instituição.
 */
import { randomBytes } from 'node:crypto';
import { pool } from '../src/db.ts';
import { TERMS_VERSION, hashPassword } from '../src/auth.ts';
import { migrate } from '../src/migrate.ts';

const uid = (n: number) => `de300000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DOMAIN = 'demo.classone.test';

// [id, usuário do e-mail, nome, aparece na busca]
const TEACHERS: [number, string, string, boolean?][] = [
  [1, 'dono.faculdade', 'Helena Prado'], [2, 'gestor.faculdade', 'Otávio Lins'], [3, 'diretor.faculdade', 'Renata Sales'],
  [4, 'coordenador.faculdade', 'Marcos Teles'], [5, 'secretaria.faculdade', 'Lívia Porto'], [6, 'monitor.faculdade', 'Igor Reis'],
  [7, 'prof.tecnologia', 'Paulo Tavares'], [8, 'prof.humanas', 'Clara Menezes'],
  [11, 'dono.colegio', 'Sandra Moura'], [12, 'vice.colegio', 'Edson Braga'], [13, 'pedagogo.colegio', 'Tânia Freitas'], [14, 'prof.colegio', 'Rafael Cunha'],
  [21, 'avulso.busca', 'Beatriz Avulsa Nunes', true], [22, 'avulso.convite', 'Diego Avulso Ramos', true], [23, 'avulso.vinculado', 'Fernanda Avulsa Lopes'],
];
const STUDENTS: [number, string, string][] = [
  [101, 'DEMO01', 'Alice Martins'], [102, 'DEMO02', 'Bruno Farias'], [103, 'DEMO03', 'Camila Duarte'], [104, 'DEMO04', 'Daniel Rocha'],
  [105, 'DEMO05', 'Elisa Campos'], [106, 'DEMO06', 'Fábio Sem Turma'], [107, 'DEMO07', 'Gabriela Pires'], [108, 'DEMO08', 'Heitor Nogueira'],
];
const [FAC, COL, AV1, AV2, AV3] = [201, 202, 211, 212, 213].map(uid);
const USER_IDS = [...TEACHERS, ...STUDENTS].map(p => uid(p[0]));
const TENANT_IDS = [FAC, COL, AV1, AV2, AV3];

const logo = (text: string, bg: string) => 'data:image/svg+xml;base64,' + Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120" viewBox="0 0 360 120"><rect x="6" y="14" width="92" height="92" rx="18" fill="${bg}"/><text x="52" y="78" font-family="Arial" font-size="46" font-weight="bold" fill="#fff" text-anchor="middle">${text[0]}</text><text x="114" y="74" font-family="Arial" font-size="36" font-weight="bold" fill="#313841">${text}</text></svg>`).toString('base64');

const SHOP = `CREATE TABLE clientes (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  cidade TEXT
);
CREATE TABLE pedidos (
  id SERIAL PRIMARY KEY,
  cliente_id INT REFERENCES clientes(id),
  valor NUMERIC(10,2) NOT NULL
);
INSERT INTO clientes (nome, cidade) VALUES ('Ana', 'Maringá'), ('Bruno', 'Cianorte'), ('Carla', 'Maringá');
INSERT INTO pedidos (cliente_id, valor) VALUES (1, 120.50), (1, 80.00), (2, 45.90), (3, 300.00);`;
const BOOKS = JSON.stringify({ livros: [
  { _id: 1, titulo: 'Dom Casmurro', autor: 'Machado de Assis', ano: 1899 },
  { _id: 2, titulo: 'Capitães da Areia', autor: 'Jorge Amado', ano: 1937 },
  { _id: 3, titulo: 'Quincas Borba', autor: 'Machado de Assis', ano: 1891 },
] }, null, 2);

type Q = { prompt: string; points: number; options?: string[]; correct?: number; lab?: Record<string, unknown> };
const choice = (prompt: string, options: string[], correct: number, points = 1): Q => ({ prompt, options, correct, points });
const code = (prompt: string, points: number, lab: Record<string, unknown>): Q => ({ prompt, points, lab: { setup: '', starter: '', check: '', solution: '', expected: '', any_order: false, ...lab } });

const sqlFilter = code('Liste o nome e a cidade dos clientes de Maringá, em ordem alfabética.', 2, {
  lang: 'sql', setup: SHOP, starter: 'SELECT * FROM clientes;',
  solution: "SELECT nome, cidade FROM clientes WHERE cidade = 'Maringá' ORDER BY nome;", expected: 'Ana\tMaringá\nCarla\tMaringá',
});
const sqlJoin = code('Mostre o nome de cada cliente e o total gasto, do maior para o menor.', 3, {
  lang: 'sql', setup: SHOP,
  solution: 'SELECT c.nome, SUM(p.valor) AS total\nFROM clientes c JOIN pedidos p ON p.cliente_id = c.id\nGROUP BY c.nome ORDER BY total DESC;', expected: 'Carla\t300.00\nAna\t200.50\nBruno\t45.90',
});
const sqlCreate = code('Crie a tabela produtos com id (inteiro, chave primária), nome (texto) e preco (numérico), nessa ordem.', 3, {
  lang: 'sql', check: "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'produtos' ORDER BY ordinal_position;",
  solution: 'CREATE TABLE produtos (\n  id INTEGER PRIMARY KEY,\n  nome TEXT,\n  preco NUMERIC\n);', expected: 'id\tinteger\nnome\ttext\npreco\tnumeric',
});
const pyEven = code('Escreva um programa que mostre os números pares de 2 a 10, um por linha.', 3, {
  lang: 'python', starter: '# escreva seu código aqui\n', solution: 'for n in range(2, 11, 2):\n    print(n)', expected: '2\n4\n6\n8\n10',
});

const remove = process.argv.includes('--remove');
const password = process.env.DEMO_PASSWORD || randomBytes(6).toString('base64url');
if (password.length < 8) { console.error('DEMO_PASSWORD precisa ter pelo menos 8 caracteres.'); process.exit(1); }

await migrate();
const db = await pool.connect();
const one = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows[0];
try {
  await db.query('BEGIN');
  // Limpeza: só ids da demonstração (e o espaço avulso que uma conta demo ganhe ao perder o vínculo).
  await db.query(`DELETE FROM tenants WHERE id = ANY($1) OR (created_by = ANY($2) AND kind = 'independente')`, [TENANT_IDS, USER_IDS]);
  await db.query('DELETE FROM app.users WHERE id = ANY($1)', [USER_IDS]);

  if (remove) {
    await db.query('COMMIT');
    console.log('Massa de testes removida.');
  } else {
    const hash = await hashPassword(password);
    for (const [n, mail, name, disc] of TEACHERS) {
      await db.query(`INSERT INTO app.users (id, email, full_name, account_type, password_hash, terms_version, terms_accepted_at, discoverable) VALUES ($1, $2, $3, 'teacher', $4, $5, now(), $6)`,
        [uid(n), `${mail}@${DOMAIN}`, name, hash, TERMS_VERSION, !!disc]);
    }
    for (const [n, ra, name] of STUDENTS) {
      await db.query(`INSERT INTO app.users (id, ra, full_name, account_type, password_hash, terms_version, terms_accepted_at) VALUES ($1, $2, $3, 'student', $4, $5, now())`, [uid(n), ra, name, hash, TERMS_VERSION]);
    }

    for (const [id, name, slug, kind, owner, img] of [
      [FAC, 'Faculdade Demo', 'demo-faculdade', 'faculdade', 1, logo('Faculdade', '#ea9216')],
      [COL, 'Colégio Demo', 'demo-colegio', 'colegio', 11, logo('Colégio', '#2563eb')],
      [AV1, 'Prof. Beatriz Avulsa', 'demo-avulsa-beatriz', 'independente', 21, null],
      [AV2, 'Prof. Diego Avulso', 'demo-avulso-diego', 'independente', 22, null],
      [AV3, 'Prof. Fernanda Avulsa', 'demo-avulsa-fernanda', 'independente', 23, null],
    ] as [string, string, string, string, number, string | null][]) {
      await db.query('INSERT INTO tenants (id, name, slug, kind, created_by, logo) VALUES ($1, $2, $3, $4, $5, $6)', [id, name, slug, kind, uid(owner), img]);
    }
    // created = conta feita pela instituição (só pode pertencer a ela)
    for (const [t, u, role, hours, teaches, created] of [
      [FAC, 1, 'owner', null, false, false], [FAC, 2, 'admin', 40, false, true], [FAC, 3, 'diretor', 40, false, true], [FAC, 4, 'coordenador', 20, false, true],
      [FAC, 5, 'secretaria', 40, false, true], [FAC, 6, 'monitor', 10, false, true], [FAC, 7, 'member', 12, true, true], [FAC, 8, 'member', 8, true, true],
      [COL, 11, 'owner', null, false, false], [COL, 12, 'vice_diretor', 40, false, true], [COL, 13, 'pedagogo', 30, false, true], [COL, 14, 'member', 20, true, true],
      [AV1, 21, 'owner', null, true, false], [AV2, 22, 'owner', null, true, false], [AV3, 23, 'owner', null, true, false], [FAC, 23, 'member', 6, true, false],
    ] as [string, number, string, number | null, boolean, boolean][]) {
      await db.query('INSERT INTO tenant_members (tenant_id, user_id, role, weekly_hours, teaches, account_created) VALUES ($1, $2, $3, $4, $5, $6)', [t, uid(u), role, hours, teaches, created]);
    }
    await db.query(`INSERT INTO staff_invites (tenant_id, user_id, role, weekly_hours, teaches, created_by) VALUES ($1, $2, 'member', 8, true, $3)`, [FAC, uid(22), uid(1)]);

    const mkCourse = async (tenant: string, name: string, modality: string, level: string, area: string | null) =>
      (await one('INSERT INTO courses (tenant_id, name, modality, level, area) VALUES ($1, $2, $3, $4, $5) RETURNING id', [tenant, name, modality, level, area])).id as string;
    const ads = await mkCourse(FAC, 'Análise e Desenvolvimento de Sistemas', 'presencial', 'tecnologo', 'tecnologia');
    const adsEad = await mkCourse(FAC, 'Análise e Desenvolvimento de Sistemas', 'ead', 'tecnologo', 'tecnologia');
    const law = await mkCourse(FAC, 'Direito', 'presencial', 'bacharelado', 'direito');
    const g9 = await mkCourse(COL, '9º ano', 'presencial', 'fundamental2', null);
    const h1 = await mkCourse(COL, '1º ano', 'presencial', 'medio', null);
    await mkCourse(COL, '2º ano', 'presencial', 'medio', null);
    await mkCourse(COL, '3º ano', 'presencial', 'medio', null);

    const year = new Date().getFullYear();
    const mkClass = async (tenant: string, name: string, subject: string, teacher: number | null, area: string, course: [string, string] | null, shift: string | null, students: number[], by: number, periods = false) => {
      const id = (await one(`INSERT INTO classes (tenant_id, name, subject, school_year, teacher_id, created_by, area, course_id, category, shift, period_kind, period_count) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
        [tenant, name, subject, year, teacher && uid(teacher), uid(by), area, course?.[0] ?? null, course?.[1] ?? null, shift, periods ? 'bimestre' : null, periods ? 2 : null])).id as string;
      for (const s of students) {
        const st = STUDENTS.find(x => x[0] === s)!;
        await db.query('INSERT INTO class_students (class_id, user_id, display_name, ra) VALUES ($1, $2, $3, $4)', [id, uid(s), st[2], st[1]]);
      }
      return { id, tenant };
    };
    const bd = await mkClass(FAC, 'Banco de Dados (demo)', 'Banco de Dados', 7, 'tecnologia', [ads, 'obrigatoria'], 'noite', [101, 102, 103, 104, 105], 1, true);
    const prog = await mkClass(FAC, 'Programação (demo)', 'Lógica de Programação', 7, 'tecnologia', [ads, 'obrigatoria'], 'noite', [101, 102, 103], 1);
    const soc = await mkClass(FAC, 'Sociologia (demo)', 'Sociologia', 8, 'humanas', [law, 'obrigatoria'], 'manha', [104, 105], 1);
    const eng = await mkClass(FAC, 'Engenharia de Software (demo)', 'Engenharia de Software', 23, 'tecnologia', [ads, 'optativa'], 'noite', [101, 104], 1);
    await mkClass(FAC, 'Ética sem professor (demo)', 'Ética', null, 'humanas', [law, 'optativa'], 'manha', [], 1);
    const mat = await mkClass(COL, '9º ano A (demo)', 'Matemática', 14, 'exatas', [g9, 'obrigatoria'], 'manha', [101, 107, 108], 11);
    await mkClass(COL, '1º ano A (demo)', 'Física', 14, 'exatas', [h1, 'obrigatoria'], 'manha', [107, 108], 11);
    await mkClass(FAC, 'Redes EAD (demo)', 'Redes de Computadores', 7, 'tecnologia', [adsEad, 'obrigatoria'], null, [104], 1);
    const av = await mkClass(AV1, 'Python para iniciantes (demo)', 'Python', 21, 'tecnologia', null, null, [105, 107], 21);
    await mkClass(AV3, 'Mentoria particular (demo)', 'Carreira', 23, 'outra', null, null, [104], 23);

    const mkActivity = async (cls: { id: string; tenant: string }, title: string, description: string, daysAgo: number, questions: Q[], extra: { status?: string; exam?: Record<string, unknown>; period?: number } = {}) => {
      const id = (await one(`INSERT INTO activities (class_id, tenant_id, title, description, applied_on, max_score, status, period, exam, exam_config) VALUES ($1, $2, $3, $4, CURRENT_DATE - $5::int, 10, $6, $7, $8, $9) RETURNING id`,
        [cls.id, cls.tenant, title, description, daysAgo, extra.status ?? 'open', extra.period ?? null, !!extra.exam, extra.exam ?? {}])).id as string;
      const qs: { id: string; q: Q }[] = [];
      for (const [i, q] of questions.entries()) {
        qs.push({ q, id: (await one('INSERT INTO activity_questions (activity_id, position, prompt, options, correct_index, points, kind, lab) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
          [id, i, q.prompt, JSON.stringify(q.options ?? []), q.correct ?? 0, q.points, q.lab ? 'code' : 'choice', q.lab ? JSON.stringify(q.lab) : null])).id });
      }
      return { id, qs };
    };
    /** Executa algo no lugar do aluno, com as mesmas funções que a API usa. */
    const as = async (user: number, sql: string, args: unknown[]) => {
      await db.query(`SELECT set_config('app.user_id', $1, true)`, [uid(user)]);
      await db.query(sql, args);
      await db.query(`SELECT set_config('app.user_id', '', true)`);
    };
    /** right = quais questões o aluno acerta. */
    const submit = (user: number, a: { id: string; qs: { id: string; q: Q }[] }, right: boolean[]) => as(user, 'SELECT submit_activity($1, $2)', [a.id, JSON.stringify(Object.fromEntries(a.qs.map(({ id, q }, i) => [id,
      q.lab ? (right[i] ? { code: q.lab.solution, output: q.lab.expected } : { code: '-- não consegui', output: '' }) : right[i] ? q.correct : (q.correct! + 1) % q.options!.length])))]);

    // Banco de Dados: corrigida, SQL, MongoDB, prova na tela e prova no papel
    const model = await mkActivity(bd, 'Modelagem relacional', 'Atividade já encerrada, com notas.', 20, [
      choice('O que identifica cada linha de uma tabela de forma única?', ['Chave estrangeira', 'Chave primária', 'Índice', 'View'], 1),
      choice('Qual comando cria uma tabela?', ['CREATE TABLE', 'INSERT INTO', 'ALTER VIEW', 'SELECT'], 0),
      choice('Uma chave estrangeira aponta para...', ['um índice', 'a chave de outra tabela', 'um usuário', 'um backup'], 1),
      choice('DELETE sem WHERE apaga todas as linhas.', ['Verdadeiro', 'Falso'], 0),
    ], { period: 1 });
    await submit(101, model, [true, true, true, true]); await submit(102, model, [true, true, false, true]); await submit(103, model, [true, false, false, true]); await submit(104, model, [false, true, false, false]);
    await db.query(`UPDATE activities SET status = 'closed' WHERE id = $1`, [model.id]);
    const list = await mkActivity(bd, 'Lista de SQL', 'Consulte as tabelas, rode à vontade e entregue. A correção é automática.', 2, [sqlFilter, sqlJoin, sqlCreate], { period: 2 });
    await submit(104, list, [true, true, false]);
    await mkActivity(bd, 'Consultas no MongoDB', 'Coleção livros já carregada.', 1, [
      code('Busque os livros de Machado de Assis, só com título e ano, do mais antigo para o mais novo.', 5, {
        lang: 'mongo', setup: BOOKS, starter: 'db.livros.find({})',
        solution: "db.livros.find({ autor: 'Machado de Assis' }, { _id: 0, titulo: 1, ano: 1 }).sort({ ano: 1 })", expected: '{"titulo":"Quincas Borba","ano":1891}\n{"titulo":"Dom Casmurro","ano":1899}',
      }),
    ], { period: 2 });
    const exam = await mkActivity(bd, 'Prova prática de SQL', 'Responda e entregue pela tela. A prova termina quando todas as questões forem respondidas.', 0, [
      choice('Qual cláusula filtra grupos depois do GROUP BY?', ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], 1, 2), sqlFilter, sqlJoin,
    ], { period: 2, exam: { answer: 'platform', duration_min: 60, lock_on_exit: true, block_paste: true } });
    // Camila já saiu da tela: está bloqueada, esperando o professor liberar.
    await as(103, 'SELECT exam_start($1)', [exam.id]);
    await as(103, 'SELECT exam_ping($1, $2, $3)', [exam.id, JSON.stringify({ [exam.qs[0].id]: 1 }), 'hidden']);
    await mkActivity(bd, 'Prova de SQL no papel', 'Teste as consultas na tela e escreva a resposta final na folha.', 0, [sqlFilter, sqlCreate], { period: 2, exam: { answer: 'paper', duration_min: null, lock_on_exit: true, block_paste: true } });
    await mkActivity(bd, 'Trabalho final (rascunho)', 'Rascunho: o aluno ainda não vê.', 0, [choice('Questão em construção', ['Sim', 'Não'], 0)], { status: 'draft', period: 2 });

    // Programação: Python, JavaScript e página web para corrigir na mão
    await mkActivity(prog, 'Primeiros programas', 'Um exercício em Python e outro em JavaScript.', 1, [
      pyEven,
      code('Some os números do vetor e mostre o resultado.', 2, { lang: 'javascript', starter: 'const numeros = [4, 8, 15, 16];\n', solution: 'const numeros = [4, 8, 15, 16];\nconsole.log(numeros.reduce((a, b) => a + b, 0));', expected: '43' }),
    ]);
    const web = await mkActivity(prog, 'Página de apresentação', 'Monte uma página com título, foto ou desenho e um parágrafo sobre você.', 3, [code('Escreva o HTML e o CSS da sua página.', 10, { lang: 'web', starter: '<h1>Meu nome</h1>\n' })]);
    await as(102, 'SELECT submit_activity($1, $2)', [web.id, JSON.stringify({ [web.qs[0].id]: { code: '<h1 style="color:#ea9216">Bruno Farias</h1>\n<p>Gosto de jogos e de programação.</p>', output: null } })]);

    const culture = await mkActivity(soc, 'Cultura e sociedade', 'Questões de múltipla escolha.', 5, [
      choice('Para Durkheim, o objeto da sociologia são os...', ['fatos sociais', 'mitos', 'instintos', 'mercados'], 0), choice('Etnocentrismo é avaliar outra cultura pelos padrões da própria.', ['Verdadeiro', 'Falso'], 0),
    ]);
    await submit(105, culture, [true, true]);
    await mkActivity(eng, 'Requisitos', 'Turma da professora vinculada por convite.', 4, [choice('Requisito não funcional descreve...', ['uma qualidade do sistema', 'uma tela', 'um usuário', 'um cadastro'], 0)]);
    const eq = await mkActivity(mat, 'Equações do 1º grau', '', 6, [choice('2x + 4 = 10. Quanto vale x?', ['2', '3', '4', '7'], 1), choice('x − 5 = 0. Quanto vale x?', ['0', '5', '−5', '10'], 1)]);
    await submit(107, eq, [true, true]); await submit(108, eq, [true, false]);
    await mkActivity(av, 'Números pares', 'Turma da professora avulsa, sem instituição.', 1, [pyEven]);

    // Chamada, quadro de horários e quiz
    for (const [cls, by, ids] of [[bd, 7, [101, 102, 103, 104, 105]], [mat, 14, [101, 107, 108]]] as [typeof bd, number, number[]][]) {
      for (const [i, topic] of ['Apresentação', 'Exercícios', 'Revisão'].entries()) {
        const s = await one('INSERT INTO attendance_sessions (class_id, tenant_id, held_on, topic, created_by) VALUES ($1, $2, CURRENT_DATE - $3::int, $4, $5) RETURNING id', [cls.id, cls.tenant, 21 - i * 7, topic, uid(by)]);
        for (const [j, u] of ids.entries()) await db.query('INSERT INTO attendance_records (session_id, user_id, status) VALUES ($1, $2, $3)', [s.id, uid(u), (i + j) % 5 === 4 ? 'absent' : (i * 2 + j) % 7 === 5 ? 'excused' : 'present']);
      }
    }
    for (const [cls, teacher, day, from, to, room] of [
      [bd, 7, 1, '19:00', '20:40', 'Lab 1'], [prog, 7, 3, '19:00', '20:40', 'Lab 2'], [soc, 8, 2, '08:00', '09:40', 'Sala 12'], [eng, 23, 4, '19:00', '20:40', 'Lab 1'], [mat, 14, 1, '07:30', '09:10', 'Sala 9A'],
    ] as [typeof bd, number, number, string, string, string][]) {
      await db.query('INSERT INTO schedule_slots (tenant_id, class_id, teacher_id, weekday, starts_at, ends_at, room) VALUES ($1, $2, $3, $4, $5, $6, $7)', [cls.tenant, cls.id, uid(teacher), day, from, to, room]);
    }
    await db.query('INSERT INTO quizzes (title, statements, team_names, tenant_id, class_id, created_by, period) VALUES ($1, $2, $3, $4, $5, $6, 2)', ['Revisão de SQL (demo)', JSON.stringify([
      { id: 1, text: 'SELECT serve para consultar dados.', isTrue: true, justification: 'SELECT lê dados sem alterar nada.' },
      { id: 2, text: 'Uma tabela pode ter duas chaves primárias.', isTrue: false, justification: 'Só uma, que pode ser composta por várias colunas.' },
      { id: 3, text: 'COUNT(*) conta também as linhas com NULL.', isTrue: true, justification: 'COUNT(coluna) é que ignora NULL.' },
    ]), JSON.stringify(['Equipe Azul', 'Equipe Verde']), FAC, bd.id, uid(7)]);

    await db.query('COMMIT');
    console.log(`Massa de testes pronta. Senha de todas as contas: ${password}\n`);
    console.log('Equipe e professores (entrar em /login):');
    for (const t of TEACHERS) console.log(`  ${`${t[1]}@${DOMAIN}`.padEnd(46)} ${t[2]}`);
    console.log('\nAlunos (entrar em /aluno/login, com o RA):');
    for (const s of STUDENTS) console.log(`  ${s[1].padEnd(46)} ${s[2]}`);
  }
} catch (err) {
  await db.query('ROLLBACK');
  console.error('Nada foi alterado:', (err as Error).message);
  process.exitCode = 1;
} finally {
  db.release();
  await pool.end();
}
