import { Hono, type Context } from 'hono';
import { asOwner, withUser, type Db } from './db.ts';
import { TERMS_VERSION, checkLogin, checkPassword, createUser, endSession, findUser, hashPassword, normalizeRa, sessionUserId, startSession } from './auth.ts';

type Env = { Variables: { userId: string | null } };
export const api = new Hono<Env>();

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Erro com mensagem que o front reconhece (ex.: class_not_found). */
api.onError((err: any, c) => {
  if (err instanceof HttpError) return c.json({ message: err.message }, err.status as any);
  const code: string | undefined = err?.code;
  if (code === 'P0001') return c.json({ message: err.message, code }, 400);
  if (code === '23505') return c.json({ message: 'duplicate', code }, 409);
  if (code === '42501') return c.json({ message: 'not_allowed', code }, 403);
  if (code === '23503' || code === '23514' || code === '22P02') return c.json({ message: 'invalid_data', code }, 400);
  console.error(err);
  return c.json({ message: 'internal_error' }, 500);
});

api.use('*', async (c, next) => {
  c.set('userId', await sessionUserId(c));
  await next();
});

const uid = (c: Context<Env>) => c.get('userId');
const requireUser = (c: Context<Env>) => {
  const id = uid(c);
  if (!id) throw new HttpError(401, 'not_authenticated');
  return id;
};

/** Executa SQL com o usuário da requisição (RLS ativo). */
const run = <T>(c: Context<Env>, fn: (db: Db) => Promise<T>) => withUser(uid(c), fn);
const rows = (c: Context<Env>, sql: string, params: unknown[] = []) => run(c, db => db.query(sql, params).then(r => r.rows));
const one = async (c: Context<Env>, sql: string, params: unknown[] = []) => {
  const list = await rows(c, sql, params);
  if (!list[0]) throw new HttpError(404, 'not_found');
  return list[0];
};
const body = async (c: Context) => (await c.req.json().catch(() => ({}))) as Record<string, any>;
const idList = (value: string | undefined) => (value ? value.split(',').filter(Boolean) : []);

/** Monta "SET a = $2, b = $3" só com as colunas permitidas. */
function setClause(patch: Record<string, any>, allowed: string[], offset = 1) {
  const keys = allowed.filter(k => k in patch);
  if (keys.length === 0) throw new HttpError(400, 'nothing_to_update');
  return {
    sql: keys.map((k, i) => `${k} = $${i + offset}`).join(', '),
    values: keys.map(k => (patch[k] !== null && typeof patch[k] === 'object' ? JSON.stringify(patch[k]) : patch[k])),
  };
}

// ================= Autenticação =================

async function mePayload(userId: string) {
  return withUser(userId, async db => {
    const user = await findUser(db, userId);
    if (!user) return null;
    const tenants = await db.query(
      `SELECT t.id, t.name, t.slug, m.role FROM tenant_members m JOIN tenants t ON t.id = m.tenant_id
       WHERE m.user_id = $1 ORDER BY t.name`, [userId]);
    const enrollments = await db.query('SELECT class_id FROM class_students WHERE user_id = $1', [userId]);
    return { user, tenants: tenants.rows, enrolledClassIds: enrollments.rows.map(r => r.class_id) };
  });
}

api.get('/auth/me', async c => {
  const id = uid(c);
  const me = id ? await mePayload(id) : null;
  if (!me) {
    if (id) endSession(c);
    return c.json({ user: null, tenants: [], enrolledClassIds: [] });
  }
  return c.json(me);
});

api.post('/auth/login', async c => {
  const { login, password } = await body(c);
  const user = await checkLogin(login, password);
  if (!user) throw new HttpError(401, 'invalid_credentials');
  await startSession(c, user.id);
  await audit(c, { actor: user, target: user, action: 'login' });
  return c.json(await mePayload(user.id));
});

/** Cadastro do aluno: nome completo, RA e senha (sem e-mail). */
api.post('/auth/signup-student', async c => {
  const { full_name, ra, password, accept_terms } = await body(c);
  if (accept_terms !== true) throw new HttpError(400, 'terms_required');
  const cleanRa = normalizeRa(ra);
  if (!String(full_name || '').trim()) throw new HttpError(400, 'name_required');
  if (!cleanRa) throw new HttpError(400, 'ra_required');
  if (String(password || '').length < 6) throw new HttpError(400, 'weak_password');
  const user = await withUser(null, async db => {
    // Cadastro roda como dono do banco: visitante não escreve em app.users.
    await db.query('RESET ROLE');
    const exists = await db.query('SELECT 1 FROM app.users WHERE ra = $1', [cleanRa]);
    if (exists.rowCount) throw new HttpError(409, 'user_already_exists');
    return createUser(db, { ra: cleanRa, full_name, account_type: 'student', password, terms_version: TERMS_VERSION });
  });
  await startSession(c, user.id);
  await audit(c, { actor: user, target: user, action: 'signup', details: { terms_version: TERMS_VERSION } });
  return c.json(await mePayload(user.id));
});

api.post('/auth/logout', c => {
  endSession(c);
  return c.json({ ok: true });
});

// ================= RPCs do banco =================
// Funções SQL com a regra de negócio (correção, quiz ao vivo etc.).

type RpcKind = 'rows' | 'row' | 'value';
const RPCS: Record<string, { args: string[]; kind: RpcKind; casts?: Record<string, string> }> = {
  get_class_by_code: { args: ['_code'], kind: 'rows' },
  join_class: { args: ['_code', '_display_name', '_ra'], kind: 'value' },
  get_student_activity: { args: ['_activity_id'], kind: 'value' },
  submit_activity: { args: ['_activity_id', '_answers'], kind: 'row', casts: { _answers: 'jsonb' } },
  class_leaderboard: { args: ['_class_id'], kind: 'rows' },
  get_quiz_by_code: { args: ['_code'], kind: 'value' },
  join_quiz_session: { args: ['_code', '_team_idx'], kind: 'value' },
  quiz_state: { args: ['_session_id'], kind: 'value' },
  quiz_answer: { args: ['_session_id', '_answer'], kind: 'value' },
  quiz_control: { args: ['_session_id', '_action'], kind: 'row' },
  quiz_leaderboard: { args: ['_session_id'], kind: 'value' },
  finish_team_quiz: { args: ['_session_id', '_results'], kind: 'value', casts: { _results: 'jsonb' } },
};

api.post('/rpc/:name', async c => {
  const name = c.req.param('name');
  const def = RPCS[name];
  if (!def) throw new HttpError(404, 'not_found');
  const input = await body(c);
  const args = def.args.filter(a => a in input);
  const sqlArgs = args.map((a, i) => `${a} => $${i + 1}${def.casts?.[a] ? `::${def.casts[a]}` : ''}`).join(', ');
  const values = args.map(a => (def.casts?.[a] === 'jsonb' ? JSON.stringify(input[a]) : input[a]));
  const result = await rows(c, `SELECT * FROM public.${name}(${sqlArgs})`, values);
  if (def.kind === 'rows') return c.json(result);
  if (def.kind === 'row') return c.json(result[0] ?? null);
  const first = result[0];
  return c.json(first ? first[Object.keys(first)[0]] : null);
});

// ================= Turmas e alunos =================

api.get('/classes', async c => {
  requireUser(c);
  const ids = idList(c.req.query('ids'));
  if (ids.length) return c.json(await rows(c, 'SELECT * FROM classes WHERE id = ANY($1::uuid[]) ORDER BY name', [ids]));
  return c.json(await rows(c, 'SELECT * FROM classes WHERE tenant_id = $1 ORDER BY archived, name', [c.req.query('tenant_id')]));
});

api.get('/classes/:id', async c => {
  requireUser(c);
  return c.json(await one(c, 'SELECT * FROM classes WHERE id = $1', [c.req.param('id')]));
});

api.post('/classes', async c => {
  const userId = requireUser(c);
  const b = await body(c);
  return c.json(await one(c,
    `INSERT INTO classes (tenant_id, name, subject, school_year, created_by, period_kind, period_count) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [b.tenant_id, b.name, b.subject ?? null, b.school_year, userId, b.period_kind ?? null, b.period_count ?? null]));
});

api.patch('/classes/:id', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['name', 'subject', 'school_year', 'archived', 'period_kind', 'period_count'], 2);
  await rows(c, `UPDATE classes SET ${s.sql} WHERE id = $1`, [c.req.param('id'), ...s.values]);
  return c.json({ ok: true });
});

/** Exclui a turma com tudo dela (alunos vinculados, atividades, notas, chamada e quizzes). */
api.delete('/classes/:id', async c => {
  const userId = requireUser(c);
  const cls = await one(c, 'SELECT id, name, tenant_id FROM classes WHERE id = $1', [c.req.param('id')]);
  const count = await rows(c, 'SELECT count(*)::int AS n FROM class_students WHERE class_id = $1', [cls.id]);
  await rows(c, 'DELETE FROM classes WHERE id = $1', [cls.id]);
  await audit(c, { actor: await getPerson(userId), tenant: cls.tenant_id, action: 'class_deleted', details: { class: cls.name, students: count[0]?.n ?? 0 } });
  return c.json({ ok: true });
});

api.get('/classes/:id/students', async c => {
  requireUser(c);
  return c.json(await rows(c, 'SELECT * FROM class_students WHERE class_id = $1 ORDER BY display_name', [c.req.param('id')]));
});

api.patch('/classes/:id/students/:userId', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['display_name', 'ra'], 3);
  await rows(c, `UPDATE class_students SET ${s.sql} WHERE class_id = $1 AND user_id = $2`, [c.req.param('id'), c.req.param('userId'), ...s.values]);
  return c.json({ ok: true });
});

api.delete('/classes/:id/students/:userId', async c => {
  requireUser(c);
  await rows(c, 'DELETE FROM class_students WHERE class_id = $1 AND user_id = $2', [c.req.param('id'), c.req.param('userId')]);
  return c.json({ ok: true });
});

api.get('/me/enrollments', async c => {
  const userId = requireUser(c);
  return c.json(await rows(c, 'SELECT * FROM class_students WHERE user_id = $1', [userId]));
});

// ================= Atividades e entregas =================

api.get('/activities', async c => {
  requireUser(c);
  const classIds = idList(c.req.query('class_ids'));
  if (classIds.length) {
    return c.json(await rows(c,
      `SELECT * FROM activities WHERE class_id = ANY($1::uuid[]) AND status <> 'draft' ORDER BY applied_on DESC`, [classIds]));
  }
  const where: string[] = [];
  const params: unknown[] = [];
  if (c.req.query('class_id')) { params.push(c.req.query('class_id')); where.push(`class_id = $${params.length}`); }
  if (c.req.query('tenant_id')) { params.push(c.req.query('tenant_id')); where.push(`tenant_id = $${params.length}`); }
  return c.json(await rows(c,
    `SELECT * FROM activities ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY applied_on DESC`, params));
});

api.get('/activities/:id', async c => {
  requireUser(c);
  const id = c.req.param('id');
  return c.json(await run(c, async db => {
    const activity = (await db.query('SELECT * FROM activities WHERE id = $1', [id])).rows[0];
    if (!activity) throw new HttpError(404, 'not_found');
    const questions = (await db.query('SELECT * FROM activity_questions WHERE activity_id = $1 ORDER BY position', [id])).rows;
    return { activity, questions };
  }));
});

const ACTIVITY_COLUMNS = ['class_id', 'tenant_id', 'title', 'description', 'applied_on', 'max_score', 'status', 'period'];

/** Cria ou atualiza a atividade e substitui as perguntas (questions null = não mexe). */
api.post('/activities/save', async c => {
  requireUser(c);
  const { id, input, questions } = await body(c);
  const activityId = await run(c, async db => {
    let current: string = id;
    if (current) {
      const s = setClause(input, ACTIVITY_COLUMNS, 2);
      const r = await db.query(`UPDATE activities SET ${s.sql} WHERE id = $1`, [current, ...s.values]);
      if (!r.rowCount) throw new HttpError(404, 'not_found');
    } else {
      const cols = ACTIVITY_COLUMNS.filter(k => k in input);
      const r = await db.query(
        `INSERT INTO activities (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
        cols.map(k => input[k]));
      current = r.rows[0].id;
    }
    if (Array.isArray(questions)) {
      await db.query('DELETE FROM activity_questions WHERE activity_id = $1', [current]);
      for (const [i, q] of questions.entries()) {
        await db.query(
          `INSERT INTO activity_questions (activity_id, position, prompt, options, correct_index, points)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [current, i, String(q.prompt).trim(), JSON.stringify((q.options || []).map((o: string) => String(o).trim())), q.correct_index, q.points]);
      }
    }
    return current;
  });
  return c.json({ id: activityId });
});

api.patch('/activities/:id', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['status'], 2);
  await rows(c, `UPDATE activities SET ${s.sql} WHERE id = $1`, [c.req.param('id'), ...s.values]);
  return c.json({ ok: true });
});

api.delete('/activities/:id', async c => {
  requireUser(c);
  await rows(c, 'DELETE FROM activities WHERE id = $1', [c.req.param('id')]);
  return c.json({ ok: true });
});

api.get('/submissions', async c => {
  requireUser(c);
  return c.json(await rows(c, 'SELECT * FROM activity_submissions WHERE activity_id = ANY($1::uuid[])', [idList(c.req.query('activity_ids'))]));
});

api.get('/me/submissions', async c => {
  const userId = requireUser(c);
  return c.json(await rows(c, 'SELECT * FROM activity_submissions WHERE user_id = $1', [userId]));
});

api.delete('/submissions/:id', async c => {
  requireUser(c);
  await rows(c, 'DELETE FROM activity_submissions WHERE id = $1', [c.req.param('id')]);
  return c.json({ ok: true });
});

// ================= Chamada =================

api.get('/attendance', async c => {
  requireUser(c);
  return c.json(await run(c, async db => {
    const sessions = (await db.query(
      'SELECT * FROM attendance_sessions WHERE class_id = $1 ORDER BY held_on DESC, created_at DESC', [c.req.query('class_id')])).rows;
    if (sessions.length === 0) return { sessions: [], records: [] };
    const records = (await db.query('SELECT * FROM attendance_records WHERE session_id = ANY($1::uuid[])', [sessions.map(s => s.id)])).rows;
    return { sessions, records };
  }));
});

api.post('/attendance/save', async c => {
  requireUser(c);
  const { id, input, statuses } = await body(c);
  const sessionId = await run(c, async db => {
    let current: string = id;
    if (current) {
      await db.query('UPDATE attendance_sessions SET held_on = $2, topic = $3 WHERE id = $1', [current, input.held_on, input.topic ?? null]);
    } else {
      current = (await db.query(
        'INSERT INTO attendance_sessions (class_id, tenant_id, held_on, topic) VALUES ($1, $2, $3, $4) RETURNING id',
        [input.class_id, input.tenant_id, input.held_on, input.topic ?? null])).rows[0].id;
    }
    for (const [userId, status] of Object.entries(statuses || {})) {
      await db.query(
        `INSERT INTO attendance_records (session_id, user_id, status) VALUES ($1, $2, $3)
         ON CONFLICT (session_id, user_id) DO UPDATE SET status = EXCLUDED.status`, [current, userId, status]);
    }
    return current;
  });
  return c.json({ id: sessionId });
});

api.delete('/attendance/:id', async c => {
  requireUser(c);
  await rows(c, 'DELETE FROM attendance_sessions WHERE id = $1', [c.req.param('id')]);
  return c.json({ ok: true });
});

api.get('/me/attendance', async c => {
  const userId = requireUser(c);
  const classIds = idList(c.req.query('class_ids'));
  return c.json(await run(c, async db => ({
    sessions: (await db.query('SELECT * FROM attendance_sessions WHERE class_id = ANY($1::uuid[])', [classIds])).rows,
    records: (await db.query('SELECT * FROM attendance_records WHERE user_id = $1', [userId])).rows,
  })));
});

// ================= Quizzes (banco de perguntas) =================

api.get('/quizzes', async c => {
  requireUser(c);
  const params: unknown[] = [c.req.query('tenant_id')];
  let sql = 'SELECT * FROM quizzes WHERE tenant_id = $1';
  if (c.req.query('class_id')) { params.push(c.req.query('class_id')); sql += ' AND class_id = $2'; }
  return c.json(await rows(c, `${sql} ORDER BY created_at DESC`, params));
});

api.post('/quizzes', async c => {
  requireUser(c);
  const b = await body(c);
  return c.json(await one(c,
    'INSERT INTO quizzes (tenant_id, class_id, title, statements, team_names, graded, max_score, team_colors, period) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *',
    [b.tenant_id, b.class_id ?? null, b.title, JSON.stringify(b.statements ?? []), JSON.stringify(b.team_names ?? []), b.graded ?? true, b.max_score ?? 10, JSON.stringify(b.team_colors ?? []), b.period ?? null]));
});

api.patch('/quizzes/:id', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['class_id', 'title', 'statements', 'team_names', 'graded', 'max_score', 'team_colors', 'period'], 2);
  return c.json(await one(c, `UPDATE quizzes SET ${s.sql} WHERE id = $1 RETURNING *`, [c.req.param('id'), ...s.values]));
});

api.delete('/quizzes/:id', async c => {
  requireUser(c);
  await rows(c, 'DELETE FROM quizzes WHERE id = $1', [c.req.param('id')]);
  return c.json({ ok: true });
});

// ================= Quiz ao vivo (professor) =================

api.post('/quiz-sessions', async c => {
  const userId = requireUser(c);
  const b = await body(c);
  return c.json(await one(c,
    `INSERT INTO quiz_sessions (tenant_id, class_id, quiz_id, title, mode, statements, teams, impostor_enabled, max_score, round_seconds, created_by, graded, period)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
    [b.tenant_id, b.class_id, b.quiz_id ?? null, b.title, b.mode, JSON.stringify(b.statements ?? []), JSON.stringify(b.teams ?? []),
      b.impostor_enabled ?? false, b.max_score ?? 10, b.round_seconds ?? 60, userId, b.graded ?? true, b.period ?? null]));
});

/** Quizzes ao vivo ainda abertos (sala ou em andamento), para retomar. */
api.get('/quiz-sessions', async c => {
  requireUser(c);
  return c.json(await rows(c,
    `SELECT id, title, mode, status, current_round, jsonb_array_length(statements) AS total_rounds, class_id, created_at
     FROM quiz_sessions WHERE tenant_id = $1 AND status <> 'finished' AND ($2::uuid IS NULL OR class_id = $2::uuid)
     ORDER BY created_at DESC LIMIT 20`, [c.req.query('tenant_id'), c.req.query('class_id') || null]));
});

/** Exclui um quiz ao vivo que não terminou (cancela a sala ou a partida). Quiz finalizado vira atividade e fica. */
api.delete('/quiz-sessions/:id', async c => {
  requireUser(c);
  const s = await one(c, 'SELECT id, status FROM quiz_sessions WHERE id = $1', [c.req.param('id')]);
  if (s.status === 'finished') throw new HttpError(400, 'quiz_finished');
  await rows(c, 'DELETE FROM quiz_sessions WHERE id = $1', [s.id]);
  return c.json({ ok: true });
});

api.get('/quiz-sessions/:id', async c => {
  requireUser(c);
  return c.json(await one(c, 'SELECT * FROM quiz_sessions WHERE id = $1', [c.req.param('id')]));
});

api.patch('/quiz-sessions/:id', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['impostor_enabled', 'max_score', 'round_seconds', 'teams', 'graded'], 2);
  await rows(c, `UPDATE quiz_sessions SET ${s.sql} WHERE id = $1`, [c.req.param('id'), ...s.values]);
  return c.json({ ok: true });
});

api.get('/quiz-sessions/:id/players', async c => {
  requireUser(c);
  return c.json(await rows(c, 'SELECT * FROM quiz_players WHERE session_id = $1 ORDER BY joined_at', [c.req.param('id')]));
});

api.get('/quiz-sessions/:id/answers', async c => {
  requireUser(c);
  const round = c.req.query('round');
  return round !== undefined
    ? c.json(await rows(c, 'SELECT * FROM quiz_answers WHERE session_id = $1 AND round = $2', [c.req.param('id'), Number(round)]))
    : c.json(await rows(c, 'SELECT * FROM quiz_answers WHERE session_id = $1', [c.req.param('id')]));
});

/** Professor coloca um aluno da turma numa equipe (insere ou atualiza). */
api.put('/quiz-sessions/:id/players/:userId', async c => {
  requireUser(c);
  const b = await body(c);
  await rows(c,
    `INSERT INTO quiz_players (session_id, user_id, display_name, ra, team_idx, is_impostor)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (session_id, user_id) DO UPDATE SET display_name = EXCLUDED.display_name, ra = EXCLUDED.ra,
       team_idx = EXCLUDED.team_idx, is_impostor = EXCLUDED.is_impostor`,
    [c.req.param('id'), c.req.param('userId'), b.display_name, b.ra ?? null, b.team_idx ?? null, b.is_impostor ?? false]);
  return c.json({ ok: true });
});

api.patch('/quiz-sessions/:id/players/:userId', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['team_idx', 'is_impostor', 'pending'], 3);
  await rows(c, `UPDATE quiz_players SET ${s.sql} WHERE session_id = $1 AND user_id = $2`, [c.req.param('id'), c.req.param('userId'), ...s.values]);
  return c.json({ ok: true });
});

api.delete('/quiz-sessions/:id/players/:userId', async c => {
  requireUser(c);
  await rows(c, 'DELETE FROM quiz_players WHERE session_id = $1 AND user_id = $2', [c.req.param('id'), c.req.param('userId')]);
  return c.json({ ok: true });
});

// ================= Conta, LGPD e auditoria =================

type Person = { id: string; full_name?: string | null } | null | undefined;

/** Grava na trilha de auditoria (como dono do banco; nunca quebra a requisição). */
async function audit(c: Context<Env>, e: { actor: Person; target?: Person; tenant?: string | null; action: string; details?: Record<string, unknown> }) {
  const ip = c.req.header('x-forwarded-for')?.split(',')[0].trim() || c.req.header('x-real-ip') || null;
  await asOwner(db => db.query(
    `INSERT INTO public.audit_log (actor_id, actor_name, tenant_id, target_user_id, target_name, action, details, ip)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [e.actor?.id ?? null, e.actor?.full_name ?? null, e.tenant ?? null, e.target?.id ?? null, e.target?.full_name ?? null,
      e.action, JSON.stringify(e.details ?? {}), ip],
  )).catch(err => console.error('audit', err));
}

/** Transação como dono do banco, para as operações já autorizadas pela API. */
async function ownerTx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  return asOwner(async db => {
    await db.query('BEGIN');
    try {
      const r = await fn(db);
      await db.query('COMMIT');
      return r;
    } catch (err) {
      await db.query('ROLLBACK').catch(() => {});
      throw err;
    }
  });
}

const getPerson = (id: string) =>
  asOwner(db => db.query('SELECT id, full_name, ra, email, account_type FROM app.users WHERE id = $1', [id]).then(r => r.rows[0] ?? null));

const MIN_PASSWORD = 6;

/** Aceite dos termos (quem tinha conta antes dos termos, ou depois de uma nova versão). */
api.post('/me/accept-terms', async c => {
  const userId = requireUser(c);
  await asOwner(db => db.query('UPDATE app.users SET terms_version = $2, terms_accepted_at = now() WHERE id = $1', [userId, TERMS_VERSION]));
  const me = await getPerson(userId);
  await audit(c, { actor: me, target: me, action: 'terms_accepted', details: { terms_version: TERMS_VERSION } });
  return c.json(await mePayload(userId));
});

/** Nome do próprio usuário (professor ou aluno). */
api.patch('/me/profile', async c => {
  const userId = requireUser(c);
  const name = String((await body(c)).full_name || '').trim().replace(/\s+/g, ' ');
  if (name.split(' ').length < 2) throw new HttpError(400, 'name_required');
  const before = await getPerson(userId);
  await ownerTx(async db => {
    await db.query('UPDATE app.users SET full_name = $2, updated_at = now() WHERE id = $1', [userId, name]);
    await db.query('UPDATE class_students SET display_name = $2 WHERE user_id = $1', [userId, name]);
  });
  await audit(c, { actor: { id: userId, full_name: name }, target: { id: userId, full_name: name }, action: 'profile_updated', details: { from: { full_name: before?.full_name }, to: { full_name: name } } });
  return c.json(await mePayload(userId));
});

/** Troca da própria senha (pede a senha atual). */
api.post('/me/password', async c => {
  const userId = requireUser(c);
  const { current, password } = await body(c);
  if (String(password || '').length < MIN_PASSWORD) throw new HttpError(400, 'weak_password');
  const row = await asOwner(db => db.query('SELECT password_hash FROM app.users WHERE id = $1', [userId]).then(r => r.rows[0]));
  if (!row || !(await checkPassword(current, row.password_hash))) throw new HttpError(400, 'wrong_password');
  await asOwner(async db => db.query('UPDATE app.users SET password_hash = $2, updated_at = now() WHERE id = $1', [userId, await hashPassword(password)]));
  const me = await getPerson(userId);
  await audit(c, { actor: me, target: me, action: 'password_changed' });
  return c.json({ ok: true });
});

/** Todos os dados que a plataforma guarda do usuário (direito de acesso, LGPD art. 18). */
async function personalData(userId: string) {
  return asOwner(async db => {
    const user = (await db.query(
      `SELECT id, full_name, ra, email, account_type, created_at, updated_at, terms_version, terms_accepted_at FROM app.users WHERE id = $1`,
      [userId])).rows[0];
    if (!user) return null;
    const classes = (await db.query(
      `SELECT c.id, c.name, c.subject, c.school_year, t.name AS institution, cs.display_name, cs.ra, cs.joined_at
       FROM class_students cs JOIN classes c ON c.id = cs.class_id JOIN tenants t ON t.id = c.tenant_id
       WHERE cs.user_id = $1 ORDER BY c.name`, [userId])).rows;
    const institutions = (await db.query(
      `SELECT t.name, t.kind, m.role FROM tenant_members m JOIN tenants t ON t.id = m.tenant_id WHERE m.user_id = $1`, [userId])).rows;
    const submissions = (await db.query(
      `SELECT a.title, c.name AS class_name, s.score, s.max_score, s.correct_count, s.question_count, s.submitted_at
       FROM activity_submissions s JOIN activities a ON a.id = s.activity_id JOIN classes c ON c.id = a.class_id
       WHERE s.user_id = $1 ORDER BY s.submitted_at DESC`, [userId])).rows;
    const attendance = (await db.query(
      `SELECT c.name AS class_name, se.held_on AS date, r.status
       FROM attendance_records r JOIN attendance_sessions se ON se.id = r.session_id JOIN classes c ON c.id = se.class_id
       WHERE r.user_id = $1 ORDER BY se.held_on DESC`, [userId])).rows;
    const history = (await db.query(
      `SELECT at, action, actor_name, details FROM audit_log WHERE target_user_id = $1 ORDER BY at DESC LIMIT 300`, [userId])).rows;
    return { user, institutions, classes, submissions, attendance, history };
  });
}

api.get('/me/data', async c => {
  const userId = requireUser(c);
  const data = await personalData(userId);
  if (!data) throw new HttpError(404, 'not_found');
  return c.json(data);
});

/** Exclusão da conta pelo próprio usuário (pede a senha). Apaga matrículas, entregas e presenças. */
api.post('/me/delete', async c => {
  const userId = requireUser(c);
  const { password } = await body(c);
  const row = await asOwner(db => db.query('SELECT full_name, account_type, password_hash FROM app.users WHERE id = $1', [userId]).then(r => r.rows[0]));
  if (!row || !(await checkPassword(password, row.password_hash))) throw new HttpError(400, 'wrong_password');
  if (row.account_type !== 'student') throw new HttpError(400, 'teacher_delete_not_allowed');
  await audit(c, { actor: { id: userId, full_name: row.full_name }, target: { id: userId, full_name: row.full_name }, action: 'account_deleted' });
  await asOwner(db => db.query('DELETE FROM app.users WHERE id = $1', [userId]));
  endSession(c);
  return c.json({ ok: true });
});

// ----- Professor: instituição -----

async function memberRole(userId: string, tenantId: string): Promise<string | null> {
  return asOwner(db => db.query('SELECT role FROM tenant_members WHERE tenant_id = $1 AND user_id = $2', [tenantId, userId])
    .then(r => r.rows[0]?.role ?? null));
}

async function requireMember(c: Context<Env>, tenantId: string | undefined) {
  const userId = requireUser(c);
  if (!tenantId || !(await memberRole(userId, tenantId))) throw new HttpError(403, 'not_allowed');
  return userId;
}

api.get('/tenants/:id', async c => {
  await requireMember(c, c.req.param('id'));
  return c.json(await asOwner(db => db.query('SELECT id, name, slug, kind, created_at FROM tenants WHERE id = $1', [c.req.param('id')]).then(r => r.rows[0])));
});

api.patch('/tenants/:id', async c => {
  const userId = requireUser(c);
  const tenantId = c.req.param('id');
  const role = await memberRole(userId, tenantId);
  if (role !== 'owner' && role !== 'admin') throw new HttpError(403, 'not_allowed');
  const b = await body(c);
  const name = String(b.name || '').trim();
  if (!name) throw new HttpError(400, 'name_required');
  const before = await asOwner(db => db.query('SELECT name, kind FROM tenants WHERE id = $1', [tenantId]).then(r => r.rows[0]));
  await asOwner(db => db.query('UPDATE tenants SET name = $2, kind = COALESCE($3, kind) WHERE id = $1', [tenantId, name, b.kind || null]));
  await audit(c, { actor: await getPerson(userId), tenant: tenantId, action: 'institution_updated', details: { from: before, to: { name, kind: b.kind } } });
  return c.json({ ok: true });
});

// ----- Professor: gestão dos alunos -----

/** O aluno tem matrícula em alguma turma da instituição. */
const studentInTenant = (studentId: string, tenantId: string) =>
  asOwner(db => db.query(
    `SELECT 1 FROM class_students cs JOIN classes c ON c.id = cs.class_id WHERE cs.user_id = $1 AND c.tenant_id = $2 LIMIT 1`,
    [studentId, tenantId]).then(r => (r.rowCount ?? 0) > 0));

const classInTenant = (classId: string, tenantId: string) =>
  asOwner(db => db.query('SELECT id, name FROM classes WHERE id = $1 AND tenant_id = $2', [classId, tenantId]).then(r => r.rows[0] ?? null));

/** Professor da instituição e aluno ligado a ela (ou, para incluir em turma, qualquer conta de aluno). */
async function requireStudentAccess(c: Context<Env>, studentId: string, opts: { allowOutside?: boolean } = {}) {
  const tenantId = c.req.query('tenant_id');
  const teacherId = await requireMember(c, tenantId);
  const student = await getPerson(studentId);
  if (!student || student.account_type !== 'student') throw new HttpError(404, 'not_found');
  if (!opts.allowOutside && !(await studentInTenant(studentId, tenantId!))) throw new HttpError(403, 'not_allowed');
  return { teacher: await getPerson(teacherId), student, tenantId: tenantId! };
}

/** Lista os alunos da instituição (com as turmas). `q` filtra por nome ou RA; RA exato acha também quem ainda não está em turma. */
api.get('/admin/students', async c => {
  const tenantId = c.req.query('tenant_id');
  await requireMember(c, tenantId);
  const q = String(c.req.query('q') || '').trim();
  const list = await asOwner(db => db.query(
    `WITH base AS (
       SELECT u.id FROM app.users u
       WHERE u.account_type = 'student' AND (
         EXISTS (SELECT 1 FROM class_students cs JOIN classes c ON c.id = cs.class_id WHERE cs.user_id = u.id AND c.tenant_id = $1)
         OR ($2 <> '' AND u.ra = upper($2))
       )
     )
     SELECT u.id, u.full_name, u.ra, u.created_at, u.terms_accepted_at,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'subject', c.subject) ORDER BY c.name)
         FROM class_students cs JOIN classes c ON c.id = cs.class_id WHERE cs.user_id = u.id AND c.tenant_id = $1), '[]') AS classes
     FROM app.users u JOIN base b ON b.id = u.id
     WHERE $2 = '' OR u.full_name ILIKE '%' || $2 || '%' OR u.ra ILIKE '%' || $2 || '%'
     ORDER BY u.full_name LIMIT 500`, [tenantId, q]).then(r => r.rows));
  return c.json(list);
});

api.get('/admin/students/:id', async c => {
  const { tenantId } = await requireStudentAccess(c, c.req.param('id'), { allowOutside: true });
  const data = await personalData(c.req.param('id'));
  if (!data) throw new HttpError(404, 'not_found');
  // Só o que é desta instituição.
  const inTenant = await asOwner(db => db.query('SELECT id FROM classes WHERE tenant_id = $1', [tenantId]).then(r => new Set(r.rows.map(x => x.id))));
  return c.json({ ...data, classes: data.classes.filter((k: any) => inTenant.has(k.id)), institutions: undefined });
});

/** Corrige nome e RA da conta (reflete nas turmas). */
api.patch('/admin/students/:id', async c => {
  const { teacher, student, tenantId } = await requireStudentAccess(c, c.req.param('id'));
  const b = await body(c);
  const name = b.full_name !== undefined ? String(b.full_name).trim().replace(/\s+/g, ' ') : student.full_name;
  const ra = b.ra !== undefined ? normalizeRa(b.ra) : student.ra;
  if (!name || name.split(' ').length < 2) throw new HttpError(400, 'name_required');
  if (!ra) throw new HttpError(400, 'ra_required');
  await ownerTx(async db => {
    if (ra !== student.ra && (await db.query('SELECT 1 FROM app.users WHERE ra = $1 AND id <> $2', [ra, student.id])).rowCount) {
      throw new HttpError(409, 'ra_in_use');
    }
    await db.query('UPDATE app.users SET full_name = $2, ra = $3, updated_at = now() WHERE id = $1', [student.id, name, ra]);
    await db.query('UPDATE class_students SET display_name = $2, ra = $3 WHERE user_id = $1', [student.id, name, ra]);
  });
  await audit(c, { actor: teacher, target: { id: student.id, full_name: name }, tenant: tenantId, action: 'student_updated',
    details: { from: { full_name: student.full_name, ra: student.ra }, to: { full_name: name, ra } } });
  return c.json({ ok: true });
});

/** Professor redefine a senha do aluno (ex.: esqueceu). */
api.post('/admin/students/:id/password', async c => {
  const { teacher, student, tenantId } = await requireStudentAccess(c, c.req.param('id'));
  const { password } = await body(c);
  if (String(password || '').length < MIN_PASSWORD) throw new HttpError(400, 'weak_password');
  await asOwner(async db => db.query('UPDATE app.users SET password_hash = $2, updated_at = now() WHERE id = $1', [student.id, await hashPassword(password)]));
  await audit(c, { actor: teacher, target: student, tenant: tenantId, action: 'student_password_reset' });
  return c.json({ ok: true });
});

/** Coloca o aluno numa turma (opcionalmente tirando de outra: troca de turma). */
api.post('/admin/students/:id/classes', async c => {
  const { teacher, student, tenantId } = await requireStudentAccess(c, c.req.param('id'), { allowOutside: true });
  const { class_id, from_class_id } = await body(c);
  const target = await classInTenant(class_id, tenantId);
  if (!target) throw new HttpError(404, 'class_not_found');
  const from = from_class_id ? await classInTenant(from_class_id, tenantId) : null;
  if (from_class_id && !from) throw new HttpError(404, 'class_not_found');
  await ownerTx(async db => {
    const clash = await db.query(
      'SELECT 1 FROM class_students WHERE class_id = $1 AND upper(ra) = upper($2) AND user_id <> $3', [target.id, student.ra, student.id]);
    if (clash.rowCount) throw new HttpError(409, 'ra_in_use');
    await db.query(
      `INSERT INTO class_students (class_id, user_id, display_name, ra) VALUES ($1, $2, $3, $4) ON CONFLICT (class_id, user_id) DO NOTHING`,
      [target.id, student.id, student.full_name, student.ra]);
    if (from && from.id !== target.id) await db.query('DELETE FROM class_students WHERE class_id = $1 AND user_id = $2', [from.id, student.id]);
  });
  await audit(c, { actor: teacher, target: student, tenant: tenantId, action: from ? 'student_moved' : 'student_enrolled',
    details: { class: target.name, ...(from ? { from_class: from.name } : {}) } });
  return c.json({ ok: true });
});

api.delete('/admin/students/:id/classes/:classId', async c => {
  const { teacher, student, tenantId } = await requireStudentAccess(c, c.req.param('id'));
  const target = await classInTenant(c.req.param('classId'), tenantId);
  if (!target) throw new HttpError(404, 'class_not_found');
  await asOwner(db => db.query('DELETE FROM class_students WHERE class_id = $1 AND user_id = $2', [target.id, student.id]));
  await audit(c, { actor: teacher, target: student, tenant: tenantId, action: 'student_unenrolled', details: { class: target.name } });
  return c.json({ ok: true });
});

/** Trilha de auditoria da instituição (ações de professores e dos alunos dela). */
api.get('/admin/audit', async c => {
  const tenantId = c.req.query('tenant_id');
  await requireMember(c, tenantId);
  const student = c.req.query('user_id');
  return c.json(await asOwner(db => db.query(
    `SELECT a.id, a.at, a.action, a.actor_name, a.target_name, a.target_user_id, a.details
     FROM audit_log a
     WHERE (a.tenant_id = $1 OR a.target_user_id IN (
              SELECT cs.user_id FROM class_students cs JOIN classes c ON c.id = cs.class_id WHERE c.tenant_id = $1))
       AND ($2::uuid IS NULL OR a.target_user_id = $2::uuid)
     ORDER BY a.at DESC LIMIT 500`, [tenantId, student || null]).then(r => r.rows)));
});
