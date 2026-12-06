import { Hono, type Context } from 'hono';
import { withUser, type Db } from './db.ts';
import { checkLogin, createUser, endSession, findUser, normalizeRa, sessionUserId, startSession } from './auth.ts';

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
  return c.json(await mePayload(user.id));
});

/** Cadastro do aluno: nome completo, RA e senha (sem e-mail). */
api.post('/auth/signup-student', async c => {
  const { full_name, ra, password } = await body(c);
  const cleanRa = normalizeRa(ra);
  if (!String(full_name || '').trim()) throw new HttpError(400, 'name_required');
  if (!cleanRa) throw new HttpError(400, 'ra_required');
  if (String(password || '').length < 6) throw new HttpError(400, 'weak_password');
  const user = await withUser(null, async db => {
    // Cadastro roda como dono do banco: visitante não escreve em app.users.
    await db.query('RESET ROLE');
    const exists = await db.query('SELECT 1 FROM app.users WHERE ra = $1', [cleanRa]);
    if (exists.rowCount) throw new HttpError(409, 'user_already_exists');
    return createUser(db, { ra: cleanRa, full_name, account_type: 'student', password });
  });
  await startSession(c, user.id);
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
    `INSERT INTO classes (tenant_id, name, subject, school_year, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [b.tenant_id, b.name, b.subject ?? null, b.school_year, userId]));
});

api.patch('/classes/:id', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['name', 'subject', 'school_year', 'archived'], 2);
  await rows(c, `UPDATE classes SET ${s.sql} WHERE id = $1`, [c.req.param('id'), ...s.values]);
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

const ACTIVITY_COLUMNS = ['class_id', 'tenant_id', 'title', 'description', 'applied_on', 'max_score', 'status'];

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
    'INSERT INTO quizzes (tenant_id, class_id, title, statements, team_names) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [b.tenant_id, b.class_id ?? null, b.title, JSON.stringify(b.statements ?? []), JSON.stringify(b.team_names ?? [])]));
});

api.patch('/quizzes/:id', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['class_id', 'title', 'statements', 'team_names'], 2);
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
    `INSERT INTO quiz_sessions (tenant_id, class_id, quiz_id, title, mode, statements, teams, impostor_enabled, max_score, round_seconds, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
    [b.tenant_id, b.class_id, b.quiz_id ?? null, b.title, b.mode, JSON.stringify(b.statements ?? []), JSON.stringify(b.teams ?? []),
      b.impostor_enabled ?? false, b.max_score ?? 10, b.round_seconds ?? 60, userId]));
});

api.get('/quiz-sessions/:id', async c => {
  requireUser(c);
  return c.json(await one(c, 'SELECT * FROM quiz_sessions WHERE id = $1', [c.req.param('id')]));
});

api.patch('/quiz-sessions/:id', async c => {
  requireUser(c);
  const s = setClause(await body(c), ['impostor_enabled', 'max_score', 'round_seconds', 'teams'], 2);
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
  const s = setClause(await body(c), ['team_idx', 'is_impostor'], 3);
  await rows(c, `UPDATE quiz_players SET ${s.sql} WHERE session_id = $1 AND user_id = $2`, [c.req.param('id'), c.req.param('userId'), ...s.values]);
  return c.json({ ok: true });
});

api.delete('/quiz-sessions/:id/players/:userId', async c => {
  requireUser(c);
  await rows(c, 'DELETE FROM quiz_players WHERE session_id = $1 AND user_id = $2', [c.req.param('id'), c.req.param('userId')]);
  return c.json({ ok: true });
});
