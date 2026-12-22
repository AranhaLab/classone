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
  // Código de aluno roda num iframe isolado (origem "null"): ele nunca fala com a API.
  if (c.req.header('origin') === 'null') throw new HttpError(403, 'not_allowed');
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
      `SELECT t.id, t.name, t.slug, t.kind, m.role, m.weekly_hours, m.teaches FROM tenant_members m JOIN tenants t ON t.id = m.tenant_id
       WHERE m.user_id = $1 ORDER BY t.name`, [userId]);
    const pa = await asOwner(d => d.query('SELECT platform_admin, discoverable FROM app.users WHERE id = $1', [userId]).then(r => r.rows[0]));
    Object.assign(user, { platform_admin: pa?.platform_admin === true, discoverable: pa?.discoverable === true });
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
  grade_submission: { args: ['_submission_id', '_points'], kind: 'row', casts: { _points: 'jsonb' } },
  exam_start: { args: ['_activity_id'], kind: 'value' },
  exam_ping: { args: ['_activity_id', '_answers', '_event'], kind: 'value', casts: { _answers: 'jsonb' } },
  exam_control: { args: ['_activity_id', '_user_id', '_action'], kind: 'value' },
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
  const values = args.map(a => (def.casts?.[a] === 'jsonb' && input[a] != null ? JSON.stringify(input[a]) : input[a]));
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
  const tenantId = c.req.query('tenant_id');
  // O RLS decide: a gestão recebe todas; o professor, só as dele.
  return c.json(await rows(c, `SELECT c.*, (SELECT u.full_name FROM app.users u WHERE u.id = c.teacher_id) AS teacher_name
     FROM classes c WHERE c.tenant_id = $1 ORDER BY c.archived, c.name`, [tenantId]));
});

api.get('/classes/:id', async c => {
  requireUser(c);
  return c.json(await one(c, 'SELECT * FROM classes WHERE id = $1', [c.req.param('id')]));
});

api.post('/classes', async c => {
  const userId = requireUser(c);
  const b = await body(c);
  // Professor cria turma para si; a gestão escolhe o responsável (ou deixa sem).
  const manager = MANAGE_STAFF.includes((await memberRole(userId, b.tenant_id)) ?? '');
  const teacherId = manager && b.teacher_id !== undefined ? b.teacher_id || null : userId;
  if (teacherId && !(await memberRole(teacherId, b.tenant_id))) throw new HttpError(400, 'invalid_teacher');
  return c.json(await one(c,
    `INSERT INTO classes (tenant_id, name, subject, school_year, created_by, period_kind, period_count, teacher_id, course_id, category, shift, area)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
    [b.tenant_id, b.name, b.subject ?? null, b.school_year, userId, b.period_kind ?? null, b.period_count ?? null,
      teacherId, b.course_id || null, b.category || null, b.shift ?? null, b.area || null]));
});

api.patch('/classes/:id', async c => {
  const userId = requireUser(c);
  const b = await body(c);
  const cls = await one(c, 'SELECT id, tenant_id FROM classes WHERE id = $1', [c.req.param('id')]);
  if (!MANAGE_STAFF.includes((await memberRole(userId, cls.tenant_id)) ?? '')) delete b.teacher_id; // só a gestão troca o professor
  else if (b.teacher_id && !(await memberRole(b.teacher_id, cls.tenant_id))) throw new HttpError(400, 'invalid_teacher');
  const s = setClause(b, ['name', 'subject', 'school_year', 'archived', 'period_kind', 'period_count', 'teacher_id', 'course_id', 'category', 'shift', 'area'], 2);
  await one(c, `UPDATE classes SET ${s.sql} WHERE id = $1 RETURNING id`, [cls.id, ...s.values]);
  return c.json({ ok: true });
});

/** Exclui a turma com tudo dela (alunos vinculados, atividades, notas, chamada e quizzes). */
api.delete('/classes/:id', async c => {
  const userId = requireUser(c);
  const cls = await one(c, 'SELECT id, name, tenant_id, teacher_id FROM classes WHERE id = $1', [c.req.param('id')]);
  if (cls.teacher_id !== userId && !MANAGE_STAFF.includes((await memberRole(userId, cls.tenant_id)) ?? '')) throw new HttpError(403, 'not_allowed');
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

const ACTIVITY_COLUMNS = ['class_id', 'tenant_id', 'title', 'description', 'applied_on', 'max_score', 'status', 'period', 'exam', 'exam_config'];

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
        cols.map(k => (k === 'exam_config' ? JSON.stringify(input[k] ?? {}) : input[k])));
      current = r.rows[0].id;
    }
    if (Array.isArray(questions)) {
      if ((await db.query('SELECT activity_locked($1) AS l', [current])).rows[0].l) throw new HttpError(409, 'activity_locked');
      await db.query('DELETE FROM activity_questions WHERE activity_id = $1', [current]);
      for (const [i, q] of questions.entries()) {
        await db.query(
          `INSERT INTO activity_questions (activity_id, position, prompt, options, correct_index, points, kind, lab)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [current, i, String(q.prompt).trim(), JSON.stringify((q.options || []).map((o: string) => String(o).trim())), q.correct_index, q.points, q.kind === 'code' ? 'code' : 'choice', q.kind === 'code' ? JSON.stringify(q.lab ?? {}) : null]);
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

/** Acompanhamento da prova: quem está fazendo, bloqueado, entregou. */
api.get('/activities/:id/attempts', async c => {
  requireUser(c);
  return c.json(await rows(c, `SELECT activity_id, user_id, status, started_at, finished_at, exits, events,
      EXTRACT(EPOCH FROM (now() - last_seen))::int AS idle_seconds,
      (SELECT count(*) FROM jsonb_each(answers) e WHERE jsonb_typeof(e.value) = 'number' OR COALESCE(btrim(e.value->>'code'), '') <> '')::int AS answered
    FROM exam_attempts WHERE activity_id = $1`, [c.req.param('id')]));
});

/** Prova em andamento do aluno (a área dele manda de volta para ela). */
api.get('/me/exam', async c => {
  const userId = requireUser(c);
  const list = await rows(c, `SELECT t.activity_id FROM exam_attempts t JOIN activities a ON a.id = t.activity_id
    WHERE t.user_id = $1 AND t.status <> 'finished' AND a.status = 'open' ORDER BY t.started_at DESC LIMIT 1`, [userId]);
  return c.json({ activity_id: list[0]?.activity_id ?? null });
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
  return c.json(await asOwner(db => db.query('SELECT id, name, slug, kind, logo, created_at FROM tenants WHERE id = $1', [c.req.param('id')]).then(r => r.rows[0])));
});

/** Logo da instituição (data URL PNG, JPEG ou WebP; null remove). SVG não: pode trazer script. */
api.put('/tenants/:id/logo', async c => {
  const { userId, tenantId } = await requireRole(c, c.req.param('id'), ['owner', 'admin']);
  const logo = (await body(c)).logo ?? null;
  if (logo !== null && (typeof logo !== 'string' || logo.length > 400_000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(logo))) throw new HttpError(400, 'invalid_logo');
  await asOwner(db => db.query('UPDATE tenants SET logo = $2 WHERE id = $1', [tenantId, logo]));
  await audit(c, { actor: await getPerson(userId), tenant: tenantId, action: 'institution_logo', details: { removed: logo === null } });
  return c.json({ ok: true });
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

/** O aluno está em alguma turma que a pessoa gerencia (gestão: qualquer uma da instituição; professor: as dele). */
const studentOf = (studentId: string, tenantId: string, userId: string, selfJoined = false) =>
  asOwner(db => db.query(
    `SELECT 1 FROM class_students cs JOIN classes c ON c.id = cs.class_id WHERE cs.user_id = $1 AND c.tenant_id = $2
       AND user_manages_class(c.id, $3) AND (cs.self_joined OR NOT $4::boolean) LIMIT 1`,
    [studentId, tenantId, userId, selfJoined]).then(r => (r.rowCount ?? 0) > 0));

const managedClass = (classId: string, tenantId: string, userId: string) =>
  asOwner(db => db.query('SELECT id, name FROM classes WHERE id = $1 AND tenant_id = $2 AND user_manages_class(id, $3)', [classId, tenantId, userId]).then(r => r.rows[0] ?? null));

/** Professor da instituição e aluno ligado a ela (ou, para incluir em turma, qualquer conta de aluno). */
async function requireStudentAccess(c: Context<Env>, studentId: string, opts: { allowOutside?: boolean; account?: boolean } = {}) {
  const tenantId = c.req.query('tenant_id');
  const teacherId = await requireMember(c, tenantId);
  const student = await getPerson(studentId);
  if (!student || student.account_type !== 'student') throw new HttpError(404, 'not_found');
  if (!opts.allowOutside && !(await studentOf(studentId, tenantId!, teacherId))) throw new HttpError(403, 'not_allowed');
  // Nome, RA e senha são da conta do aluno: só se ele mesmo entrou numa turma desta pessoa.
  if (opts.account && !(await studentOf(studentId, tenantId!, teacherId, true))) throw new HttpError(403, 'student_not_joined');
  return { teacher: await getPerson(teacherId), student, tenantId: tenantId! };
}

/** Lista os alunos da instituição (com as turmas). `q` filtra por nome ou RA; RA exato acha também quem ainda não está em turma. */
api.get('/admin/students', async c => {
  const tenantId = c.req.query('tenant_id');
  const userId = await requireMember(c, tenantId);
  const q = String(c.req.query('q') || '').trim();
  const list = await asOwner(db => db.query(
    `WITH base AS (
       SELECT u.id FROM app.users u
       WHERE u.account_type = 'student' AND (
         EXISTS (SELECT 1 FROM class_students cs JOIN classes c ON c.id = cs.class_id WHERE cs.user_id = u.id AND c.tenant_id = $1 AND user_manages_class(c.id, $3))
         OR ($2 <> '' AND u.ra = upper($2))
       )
     )
     SELECT u.id, u.full_name, u.ra, u.created_at, u.terms_accepted_at,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'subject', c.subject) ORDER BY c.name)
         FROM class_students cs JOIN classes c ON c.id = cs.class_id WHERE cs.user_id = u.id AND c.tenant_id = $1 AND user_manages_class(c.id, $3)), '[]') AS classes
     FROM app.users u JOIN base b ON b.id = u.id
     WHERE $2 = '' OR u.full_name ILIKE '%' || $2 || '%' OR u.ra ILIKE '%' || $2 || '%'
     ORDER BY u.full_name LIMIT 500`, [tenantId, q, userId]).then(r => r.rows));
  return c.json(list);
});

api.get('/admin/students/:id', async c => {
  const { teacher, student, tenantId } = await requireStudentAccess(c, c.req.param('id'), { allowOutside: true });
  // Aluno de fora das turmas da pessoa: só o necessário para incluir numa turma.
  if (!(await studentOf(student.id, tenantId, teacher.id))) {
    return c.json({ user: { id: student.id, full_name: student.full_name, ra: student.ra, created_at: null, terms_accepted_at: null },
      classes: [], submissions: [], attendance: [], history: [], can_edit_account: false });
  }
  const manager = MANAGE_STAFF.includes((await memberRole(teacher.id, tenantId)) ?? '');
  const data = await asOwner(async db => {
    const visible = 'c.tenant_id = $2 AND user_manages_class(c.id, $3)';
    const p = [student.id, tenantId, teacher.id];
    const q = (sql: string, params: unknown[] = p) => db.query(sql, params).then(r => r.rows);
    return {
      user: (await q('SELECT id, full_name, ra, email, account_type, created_at, updated_at, terms_version, terms_accepted_at FROM app.users WHERE id = $1', [student.id]))[0],
      classes: await q(`SELECT c.id, c.name, c.subject, c.school_year, cs.display_name, cs.ra, cs.joined_at
        FROM class_students cs JOIN classes c ON c.id = cs.class_id WHERE cs.user_id = $1 AND ${visible} ORDER BY c.name`),
      submissions: await q(`SELECT a.title, c.name AS class_name, s.score, s.max_score, s.correct_count, s.question_count, s.submitted_at
        FROM activity_submissions s JOIN activities a ON a.id = s.activity_id JOIN classes c ON c.id = a.class_id
        WHERE s.user_id = $1 AND ${visible} ORDER BY s.submitted_at DESC`),
      attendance: await q(`SELECT c.name AS class_name, se.held_on AS date, r.status
        FROM attendance_records r JOIN attendance_sessions se ON se.id = r.session_id JOIN classes c ON c.id = se.class_id
        WHERE r.user_id = $1 AND ${visible} ORDER BY se.held_on DESC`),
      history: await q(`SELECT at, action, actor_name, details FROM audit_log
        WHERE target_user_id = $1 AND tenant_id = $2 AND ($4::boolean OR actor_id = $3) ORDER BY at DESC LIMIT 300`, [...p, manager]),
    };
  });
  return c.json({ ...data, can_edit_account: await studentOf(student.id, tenantId, teacher.id, true) });
});

/** Corrige nome e RA da conta (reflete nas turmas). */
api.patch('/admin/students/:id', async c => {
  const { teacher, student, tenantId } = await requireStudentAccess(c, c.req.param('id'), { account: true });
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
  const { teacher, student, tenantId } = await requireStudentAccess(c, c.req.param('id'), { account: true });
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
  const target = await managedClass(class_id, tenantId, teacher.id);
  if (!target) throw new HttpError(404, 'class_not_found');
  const from = from_class_id ? await managedClass(from_class_id, tenantId, teacher.id) : null;
  if (from_class_id && !from) throw new HttpError(404, 'class_not_found');
  await ownerTx(async db => {
    const clash = await db.query(
      'SELECT 1 FROM class_students WHERE class_id = $1 AND upper(ra) = upper($2) AND user_id <> $3', [target.id, student.ra, student.id]);
    if (clash.rowCount) throw new HttpError(409, 'ra_in_use');
    await db.query(
      `INSERT INTO class_students (class_id, user_id, display_name, ra, self_joined)
       VALUES ($1, $2, $3, $4, COALESCE((SELECT self_joined FROM class_students WHERE class_id = $5 AND user_id = $2), false))
       ON CONFLICT (class_id, user_id) DO NOTHING`,
      [target.id, student.id, student.full_name, student.ra, from?.id ?? null]);
    if (from && from.id !== target.id) await db.query('DELETE FROM class_students WHERE class_id = $1 AND user_id = $2', [from.id, student.id]);
  });
  await audit(c, { actor: teacher, target: student, tenant: tenantId, action: from ? 'student_moved' : 'student_enrolled',
    details: { class: target.name, ...(from ? { from_class: from.name } : {}) } });
  return c.json({ ok: true });
});

api.delete('/admin/students/:id/classes/:classId', async c => {
  const { teacher, student, tenantId } = await requireStudentAccess(c, c.req.param('id'));
  const target = await managedClass(c.req.param('classId'), tenantId, teacher.id);
  if (!target) throw new HttpError(404, 'class_not_found');
  await asOwner(db => db.query('DELETE FROM class_students WHERE class_id = $1 AND user_id = $2', [target.id, student.id]));
  await audit(c, { actor: teacher, target: student, tenant: tenantId, action: 'student_unenrolled', details: { class: target.name } });
  return c.json({ ok: true });
});

/** Trilha de auditoria da instituição (ações de professores e dos alunos dela). */
api.get('/admin/audit', async c => {
  const tenantId = c.req.query('tenant_id');
  const userId = await requireMember(c, tenantId);
  // Professor vê só as próprias ações; a gestão vê as da instituição.
  const manager = MANAGE_STAFF.includes((await memberRole(userId, tenantId!)) ?? '');
  const student = c.req.query('user_id');
  return c.json(await asOwner(db => db.query(
    `SELECT a.id, a.at, a.action, a.actor_name, a.target_name, a.target_user_id, a.details
     FROM audit_log a
     WHERE a.tenant_id = $1 AND ($3::boolean OR a.actor_id = $4)
       AND ($2::uuid IS NULL OR a.target_user_id = $2::uuid)
     ORDER BY a.at DESC LIMIT 500`, [tenantId, student || null, manager, userId]).then(r => r.rows)));
});

// ================= Instituição: cadastros, equipe, quadro de horários e painel =================

const INSTITUTION_KINDS = ['faculdade', 'universidade', 'escola', 'colegio', 'curso', 'outro'];
const STAFF_ROLES = ['admin', 'diretor', 'vice_diretor', 'coordenador', 'pedagogo', 'secretaria', 'monitor', 'member'];
/** Cadastram equipe, turmas de qualquer professor e o quadro de horários. */
const MANAGE_STAFF = ['owner', 'admin', 'diretor', 'vice_diretor', 'coordenador', 'secretaria'];
/** Veem o painel geral (notas, presença, carga horária). */
const VIEW_OVERVIEW = [...MANAGE_STAFF, 'pedagogo'];

async function requireRole(c: Context<Env>, tenantId: string | undefined, allowed: string[]) {
  const userId = requireUser(c);
  const role = tenantId ? await memberRole(userId, tenantId) : null;
  if (!role || !allowed.includes(role)) throw new HttpError(403, 'not_allowed');
  return { userId, role, tenantId: tenantId! };
}

const slugify = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'instituicao';

async function createTenant(db: Db, name: string, kind: string, ownerId: string) {
  let slug = slugify(name);
  while ((await db.query('SELECT 1 FROM tenants WHERE slug = $1', [slug])).rowCount) slug = `${slugify(name)}-${Math.random().toString(36).slice(2, 6)}`;
  const t = (await db.query('INSERT INTO tenants (name, slug, kind, created_by) VALUES ($1, $2, $3, $4) RETURNING id', [name, slug, kind, ownerId])).rows[0];
  await db.query(`INSERT INTO tenant_members (tenant_id, user_id, role) VALUES ($1, $2, 'owner')`, [t.id, ownerId]);
  return t.id as string;
}

function checkTeacherSignup(b: Record<string, any>) {
  if (b.accept_terms !== true) throw new HttpError(400, 'terms_required');
  if (!String(b.full_name || '').trim()) throw new HttpError(400, 'name_required');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email || '').trim())) throw new HttpError(400, 'invalid_email');
  if (String(b.password || '').length < 8) throw new HttpError(400, 'weak_password');
}

/** Cadastro de instituição: cria a instituição e a conta de quem cadastra (super admin dela). */
api.post('/auth/signup-institution', async c => {
  const b = await body(c);
  checkTeacherSignup(b);
  const name = String(b.institution_name || '').trim();
  if (!name) throw new HttpError(400, 'institution_required');
  if (!INSTITUTION_KINDS.includes(b.kind)) throw new HttpError(400, 'invalid_kind');
  const user = await ownerTx(async db => {
    if ((await db.query('SELECT 1 FROM app.users WHERE lower(email) = lower($1)', [b.email.trim()])).rowCount) throw new HttpError(409, 'user_already_exists');
    const u = await createUser(db, { email: b.email, full_name: b.full_name, account_type: 'teacher', password: b.password, terms_version: TERMS_VERSION });
    await createTenant(db, name, b.kind, u.id);
    return u;
  });
  await startSession(c, user.id);
  await audit(c, { actor: user, target: user, action: 'signup_institution', details: { institution: name, kind: b.kind } });
  return c.json(await mePayload(user.id));
});

/** Professor avulso, sem instituição: ganha um espaço próprio (tipo "independente"). */
api.post('/auth/signup-teacher', async c => {
  const b = await body(c);
  checkTeacherSignup(b);
  const user = await ownerTx(async db => {
    if ((await db.query('SELECT 1 FROM app.users WHERE lower(email) = lower($1)', [b.email.trim()])).rowCount) throw new HttpError(409, 'user_already_exists');
    const u = await createUser(db, { email: b.email, full_name: b.full_name, account_type: 'teacher', password: b.password, terms_version: TERMS_VERSION });
    await createTenant(db, `Prof. ${String(b.full_name).trim()}`, 'independente', u.id);
    if (b.discoverable === true) await db.query('UPDATE app.users SET discoverable = true WHERE id = $1', [u.id]);
    return u;
  });
  await startSession(c, user.id);
  await audit(c, { actor: user, target: user, action: 'signup_teacher' });
  return c.json(await mePayload(user.id));
});

/** Equipe da instituição com carga horária contratada x horas no quadro e turmas. */
api.get('/admin/staff', async c => {
  const { tenantId } = await requireRole(c, c.req.query('tenant_id'), VIEW_OVERVIEW);
  return c.json(await asOwner(db => db.query(
    `SELECT u.id, u.full_name, u.email, m.role, m.weekly_hours, m.teaches, m.created_at,
       (m.account_created AND NOT EXISTS (SELECT 1 FROM tenant_members o WHERE o.user_id = u.id AND o.tenant_id <> $1)) AS can_reset_password,
       COALESCE((SELECT sum(EXTRACT(EPOCH FROM (s.ends_at - s.starts_at)) / 3600) FROM schedule_slots s
         WHERE s.tenant_id = $1 AND s.teacher_id = u.id), 0)::float AS scheduled_hours,
       (SELECT count(*) FROM classes cl WHERE cl.tenant_id = $1 AND cl.teacher_id = u.id AND NOT cl.archived)::int AS classes
     FROM tenant_members m JOIN app.users u ON u.id = m.user_id
     WHERE m.tenant_id = $1 ORDER BY u.full_name`, [tenantId]).then(r => r.rows)));
});

function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(10)), n => chars[n % chars.length]).join('');
}

const parseHours = (v: unknown) => (v === '' || v == null ? null : Number(v));

/** Convida um professor que já tem conta. Conta criada por uma instituição pertence só a ela. */
async function createInvite(db: Db, tenantId: string, personId: string, by: string, b: Record<string, any>, role: string) {
  const links = (await db.query('SELECT tenant_id, account_created FROM tenant_members WHERE user_id = $1', [personId])).rows;
  if (links.some(l => l.tenant_id === tenantId)) throw new HttpError(409, 'already_member');
  if (links.some(l => l.account_created)) throw new HttpError(409, 'belongs_to_institution');
  if ((await db.query(`SELECT 1 FROM staff_invites WHERE tenant_id = $1 AND user_id = $2 AND status = 'pending'`, [tenantId, personId])).rowCount) throw new HttpError(409, 'already_invited');
  await db.query('INSERT INTO staff_invites (tenant_id, user_id, role, weekly_hours, teaches, created_by) VALUES ($1, $2, $3, $4, $5, $6)',
    [tenantId, personId, role, parseHours(b.weekly_hours), b.teaches !== false, by]);
}

/** Desfaz o vínculo: some das turmas e do quadro. As turmas e notas continuam sendo da instituição. */
async function unlinkMember(db: Db, tenantId: string, userId: string) {
  await db.query('DELETE FROM schedule_slots WHERE tenant_id = $1 AND teacher_id = $2', [tenantId, userId]);
  await db.query('UPDATE classes SET teacher_id = NULL WHERE tenant_id = $1 AND teacher_id = $2', [tenantId, userId]);
  await db.query('DELETE FROM tenant_members WHERE tenant_id = $1 AND user_id = $2', [tenantId, userId]);
  // Quem ficou sem nenhum espaço (conta criada pela instituição) vira professor avulso.
  if (!(await db.query('SELECT 1 FROM tenant_members WHERE user_id = $1', [userId])).rowCount) {
    const u = (await db.query('SELECT full_name FROM app.users WHERE id = $1', [userId])).rows[0];
    await createTenant(db, `Prof. ${u.full_name}`, 'independente', userId);
  }
}

const maskEmail = (e: string) => e.replace(/^(.{1,2})[^@]*(@.*)$/, '$1•••$2');

/** Busca professores com conta própria: por nome, só quem aceitou aparecer; por e-mail exato, qualquer um. */
api.get('/admin/teachers', async c => {
  const { tenantId } = await requireRole(c, c.req.query('tenant_id'), MANAGE_STAFF);
  const q = String(c.req.query('q') || '').trim();
  if (q.length < 3) return c.json([]);
  const exact = q.includes('@');
  const list = await asOwner(db => db.query(
    `SELECT u.id, u.full_name, u.email,
       EXISTS (SELECT 1 FROM staff_invites i WHERE i.tenant_id = $1 AND i.user_id = u.id AND i.status = 'pending') AS invited
     FROM app.users u WHERE u.account_type = 'teacher'
       AND CASE WHEN $3::boolean THEN lower(u.email) = lower($2) ELSE u.discoverable AND strpos(lower(u.full_name), lower($2)) > 0 END
       AND NOT EXISTS (SELECT 1 FROM tenant_members m WHERE m.user_id = u.id AND (m.tenant_id = $1 OR m.account_created))
     ORDER BY u.full_name LIMIT 20`, [tenantId, q, exact]).then(r => r.rows));
  return c.json(list.map(u => ({ ...u, email: exact ? u.email : maskEmail(u.email) })));
});

api.get('/admin/invites', async c => {
  const { tenantId } = await requireRole(c, c.req.query('tenant_id'), MANAGE_STAFF);
  return c.json(await asOwner(db => db.query(
    `SELECT i.id, i.role, i.weekly_hours, i.created_at, u.full_name FROM staff_invites i JOIN app.users u ON u.id = i.user_id
     WHERE i.tenant_id = $1 AND i.status = 'pending' ORDER BY i.created_at DESC`, [tenantId]).then(r => r.rows)));
});

/** Convida pela busca (id do professor). */
api.post('/admin/invites', async c => {
  const b = await body(c);
  const { userId, role: myRole, tenantId } = await requireRole(c, b.tenant_id, MANAGE_STAFF);
  const role = String(b.role || 'member');
  if (!STAFF_ROLES.includes(role)) throw new HttpError(400, 'invalid_role');
  if (role === 'admin' && myRole !== 'owner' && myRole !== 'admin') throw new HttpError(403, 'not_allowed');
  const person = await getPerson(String(b.user_id));
  if (!person || person.account_type !== 'teacher') throw new HttpError(404, 'not_found');
  await ownerTx(db => createInvite(db, tenantId, person.id, userId, b, role));
  await audit(c, { actor: await getPerson(userId), target: person, tenant: tenantId, action: 'staff_invited', details: { role } });
  return c.json({ ok: true });
});

api.delete('/admin/invites/:id', async c => {
  const { tenantId } = await requireRole(c, c.req.query('tenant_id'), MANAGE_STAFF);
  await asOwner(db => db.query(`UPDATE staff_invites SET status = 'cancelled', responded_at = now() WHERE id = $1 AND tenant_id = $2 AND status = 'pending'`, [c.req.param('id'), tenantId]));
  return c.json({ ok: true });
});

/** Convites que o professor recebeu. */
api.get('/me/invites', async c => {
  const userId = requireUser(c);
  return c.json(await asOwner(db => db.query(
    `SELECT i.id, i.role, i.weekly_hours, i.created_at, t.name AS institution, t.kind, t.logo FROM staff_invites i JOIN tenants t ON t.id = i.tenant_id
     WHERE i.user_id = $1 AND i.status = 'pending' ORDER BY i.created_at`, [userId]).then(r => r.rows)));
});

api.post('/me/invites/:id', async c => {
  const userId = requireUser(c);
  const accept = (await body(c)).accept === true;
  const inv = await ownerTx(async db => {
    const i = (await db.query(`SELECT * FROM staff_invites WHERE id = $1 AND user_id = $2 AND status = 'pending' FOR UPDATE`, [c.req.param('id'), userId])).rows[0];
    if (!i) throw new HttpError(404, 'not_found');
    if (accept) {
      await db.query(`INSERT INTO tenant_members (tenant_id, user_id, role, weekly_hours, teaches) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
        [i.tenant_id, userId, i.role, i.weekly_hours, i.teaches]);
    }
    await db.query('UPDATE staff_invites SET status = $2, responded_at = now() WHERE id = $1', [i.id, accept ? 'accepted' : 'declined']);
    return i;
  });
  const me = await getPerson(userId);
  await audit(c, { actor: me, target: me, tenant: inv.tenant_id, action: accept ? 'invite_accepted' : 'invite_declined', details: { role: inv.role } });
  return c.json(await mePayload(userId));
});

/** O próprio professor sai da instituição. */
api.post('/me/leave', async c => {
  const { tenant_id } = await body(c);
  const userId = await requireMember(c, tenant_id);
  if ((await memberRole(userId, tenant_id)) === 'owner') throw new HttpError(400, 'cannot_remove');
  await ownerTx(db => unlinkMember(db, tenant_id, userId));
  const me = await getPerson(userId);
  await audit(c, { actor: me, target: me, tenant: tenant_id, action: 'staff_left' });
  return c.json(await mePayload(userId));
});

/** Aparecer (ou não) na busca de professores das instituições. */
api.patch('/me/discoverable', async c => {
  const userId = requireUser(c);
  await asOwner(async db => db.query('UPDATE app.users SET discoverable = $2 WHERE id = $1', [userId, (await body(c)).discoverable === true]));
  return c.json(await mePayload(userId));
});

/** Cadastra professor ou cargo da gestão. Se o e-mail já tem conta, manda convite; senão cria com senha provisória. */
api.post('/admin/staff', async c => {
  const b = await body(c);
  const { userId, role: myRole, tenantId } = await requireRole(c, b.tenant_id, MANAGE_STAFF);
  const role = String(b.role || 'member');
  if (!STAFF_ROLES.includes(role)) throw new HttpError(400, 'invalid_role');
  if (role === 'admin' && myRole !== 'owner' && myRole !== 'admin') throw new HttpError(403, 'not_allowed');
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'invalid_email');
  const fullName = String(b.full_name || '').trim();
  const result = await ownerTx(async db => {
    let person = (await db.query(`SELECT id, full_name, account_type FROM app.users WHERE lower(email) = $1`, [email])).rows[0];
    let tempPassword: string | null = null;
    if (person && person.account_type !== 'teacher') throw new HttpError(409, 'email_is_student');
    if (!person) {
      if (!fullName) throw new HttpError(400, 'name_required');
      tempPassword = generatePassword();
      person = await createUser(db, { email, full_name: fullName, account_type: 'teacher', password: tempPassword });
    }
    // Conta que já existe não é vinculada à força: a pessoa recebe um convite e decide.
    if (!tempPassword) {
      await createInvite(db, tenantId, person.id, userId, b, role);
      return { person, tempPassword, invited: true };
    }
    await db.query('INSERT INTO tenant_members (tenant_id, user_id, role, weekly_hours, teaches, account_created) VALUES ($1, $2, $3, $4, $5, $6)',
      [tenantId, person.id, role, b.weekly_hours === '' || b.weekly_hours == null ? null : Number(b.weekly_hours), b.teaches !== false, !!tempPassword]);
    return { person, tempPassword, invited: false };
  });
  await audit(c, { actor: await getPerson(userId), target: result.person, tenant: tenantId, action: result.invited ? 'staff_invited' : 'staff_added', details: { role, new_account: !!result.tempPassword } });
  return c.json({ id: result.person.id, temp_password: result.tempPassword, invited: result.invited });
});

api.patch('/admin/staff/:userId', async c => {
  const b = await body(c);
  const { userId, role: myRole, tenantId } = await requireRole(c, b.tenant_id, MANAGE_STAFF);
  const target = c.req.param('userId');
  const current = await memberRole(target, tenantId);
  if (!current) throw new HttpError(404, 'not_found');
  if (current === 'owner' && 'role' in b && b.role !== 'owner') throw new HttpError(400, 'owner_role_fixed');
  if ('role' in b && b.role !== current) {
    if (!STAFF_ROLES.includes(b.role)) throw new HttpError(400, 'invalid_role');
    if (target === userId) throw new HttpError(403, 'own_role');
    if ((b.role === 'admin' || current === 'admin') && myRole !== 'owner' && myRole !== 'admin') throw new HttpError(403, 'not_allowed');
  }
  const patch: Record<string, any> = {};
  if ('role' in b && current !== 'owner') patch.role = b.role;
  if ('weekly_hours' in b) patch.weekly_hours = b.weekly_hours === '' || b.weekly_hours == null ? null : Number(b.weekly_hours);
  if ('teaches' in b) patch.teaches = b.teaches === true;
  const s = setClause(patch, ['role', 'weekly_hours', 'teaches'], 3);
  await asOwner(db => db.query(`UPDATE tenant_members SET ${s.sql} WHERE tenant_id = $1 AND user_id = $2`, [tenantId, target, ...s.values]));
  await audit(c, { actor: await getPerson(userId), target: await getPerson(target), tenant: tenantId, action: 'staff_updated', details: patch });
  return c.json({ ok: true });
});

api.delete('/admin/staff/:userId', async c => {
  const { userId, role: myRole, tenantId } = await requireRole(c, c.req.query('tenant_id'), MANAGE_STAFF);
  const target = c.req.param('userId');
  const current = await memberRole(target, tenantId);
  if (!current) throw new HttpError(404, 'not_found');
  if (current === 'owner' || target === userId) throw new HttpError(400, 'cannot_remove');
  if (current === 'admin' && myRole !== 'owner' && myRole !== 'admin') throw new HttpError(403, 'not_allowed');
  await ownerTx(db => unlinkMember(db, tenantId, target));
  await audit(c, { actor: await getPerson(userId), target: await getPerson(target), tenant: tenantId, action: 'staff_removed', details: { role: current } });
  return c.json({ ok: true });
});

/** Gera nova senha provisória para alguém da equipe (a pessoa troca em Configurações). */
api.post('/admin/staff/:userId/password', async c => {
  const b = await body(c);
  const { userId, role: myRole, tenantId } = await requireRole(c, b.tenant_id, ['owner', 'admin', 'diretor', 'secretaria']);
  const target = c.req.param('userId');
  const current = await memberRole(target, tenantId);
  if (!current || current === 'owner') throw new HttpError(400, 'not_allowed');
  if (current === 'admin' && myRole !== 'owner' && myRole !== 'admin') throw new HttpError(403, 'not_allowed');
  // Conta que já existia (só vinculada) ou usada em outra instituição é da pessoa: ninguém troca a senha por ela.
  const ours = await asOwner(db => db.query(
    `SELECT 1 FROM tenant_members m WHERE m.tenant_id = $1 AND m.user_id = $2 AND m.account_created
       AND NOT EXISTS (SELECT 1 FROM tenant_members o WHERE o.user_id = $2 AND o.tenant_id <> $1)`, [tenantId, target]).then(r => r.rowCount));
  if (!ours) throw new HttpError(403, 'account_not_ours');
  const temp = generatePassword();
  await asOwner(async db => db.query('UPDATE app.users SET password_hash = $2 WHERE id = $1', [target, await hashPassword(temp)]));
  await audit(c, { actor: await getPerson(userId), target: await getPerson(target), tenant: tenantId, action: 'staff_password_reset' });
  return c.json({ temp_password: temp });
});

// ----- Quadro de horários -----

api.get('/schedule', async c => {
  const tenantId = c.req.query('tenant_id');
  const userId = await requireMember(c, tenantId);
  const role = await memberRole(userId, tenantId!);
  // Professor recebe sempre e só o próprio quadro; ?teacher_id só vale para a gestão.
  const teacher = role && VIEW_OVERVIEW.includes(role) ? c.req.query('teacher_id') || null : userId;
  const classId = c.req.query('class_id') || null;
  return c.json(await asOwner(db => db.query(
    `SELECT s.*, u.full_name AS teacher_name, cl.name AS class_name, cl.subject
     FROM schedule_slots s LEFT JOIN app.users u ON u.id = s.teacher_id LEFT JOIN classes cl ON cl.id = s.class_id
     WHERE s.tenant_id = $1 AND ($2::uuid IS NULL OR s.teacher_id = $2) AND ($3::uuid IS NULL OR s.class_id = $3)
     ORDER BY s.weekday, s.starts_at`, [tenantId, teacher, classId]).then(r => r.rows)));
});

async function checkSlot(db: Db, tenantId: string, slot: Record<string, any>, ignoreId: string | null) {
  const weekday = Number(slot.weekday);
  if (!(weekday >= 1 && weekday <= 7)) throw new HttpError(400, 'invalid_weekday');
  if (!/^\d{2}:\d{2}/.test(String(slot.starts_at)) || !/^\d{2}:\d{2}/.test(String(slot.ends_at)) || String(slot.ends_at) <= String(slot.starts_at)) throw new HttpError(400, 'invalid_time');
  if (slot.class_id && !(await db.query('SELECT 1 FROM classes WHERE id = $1 AND tenant_id = $2', [slot.class_id, tenantId])).rowCount) throw new HttpError(400, 'invalid_class');
  if (slot.teacher_id && !(await db.query('SELECT 1 FROM tenant_members WHERE tenant_id = $1 AND user_id = $2', [tenantId, slot.teacher_id])).rowCount) throw new HttpError(400, 'invalid_teacher');
  const clash = (col: string, value: string) => db.query(
    `SELECT 1 FROM schedule_slots WHERE tenant_id = $1 AND weekday = $2 AND ${col} = $3 AND starts_at < $5::time AND ends_at > $4::time
       AND ($6::uuid IS NULL OR id <> $6) LIMIT 1`, [tenantId, weekday, value, slot.starts_at, slot.ends_at, ignoreId]);
  if (slot.teacher_id && (await clash('teacher_id', slot.teacher_id)).rowCount) throw new HttpError(409, 'teacher_conflict');
  if (slot.class_id && (await clash('class_id', slot.class_id)).rowCount) throw new HttpError(409, 'class_conflict');
  if (slot.room && String(slot.room).trim() && (await clash('lower(room)', String(slot.room).trim().toLowerCase())).rowCount) throw new HttpError(409, 'room_conflict');
}

api.post('/schedule', async c => {
  const b = await body(c);
  const { userId, tenantId } = await requireRole(c, b.tenant_id, MANAGE_STAFF);
  const row = await ownerTx(async db => {
    await checkSlot(db, tenantId, b, null);
    return (await db.query(
      `INSERT INTO schedule_slots (tenant_id, class_id, teacher_id, weekday, starts_at, ends_at, room, label)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [tenantId, b.class_id || null, b.teacher_id || null, Number(b.weekday), b.starts_at, b.ends_at, String(b.room || '').trim() || null, String(b.label || '').trim() || null])).rows[0];
  });
  await audit(c, { actor: await getPerson(userId), tenant: tenantId, action: 'schedule_added', details: { slot: row.id } });
  return c.json(row);
});

api.patch('/schedule/:id', async c => {
  const b = await body(c);
  const { tenantId } = await requireRole(c, b.tenant_id, MANAGE_STAFF);
  const id = c.req.param('id');
  await ownerTx(async db => {
    const cur = (await db.query('SELECT * FROM schedule_slots WHERE id = $1 AND tenant_id = $2', [id, tenantId])).rows[0];
    if (!cur) throw new HttpError(404, 'not_found');
    const next = { ...cur, ...b, starts_at: b.starts_at ?? String(cur.starts_at).slice(0, 5), ends_at: b.ends_at ?? String(cur.ends_at).slice(0, 5) };
    await checkSlot(db, tenantId, next, id);
    await db.query(`UPDATE schedule_slots SET class_id = $2, teacher_id = $3, weekday = $4, starts_at = $5, ends_at = $6, room = $7, label = $8 WHERE id = $1`,
      [id, next.class_id || null, next.teacher_id || null, Number(next.weekday), next.starts_at, next.ends_at, String(next.room || '').trim() || null, String(next.label || '').trim() || null]);
  });
  return c.json({ ok: true });
});

api.delete('/schedule/:id', async c => {
  const { tenantId } = await requireRole(c, c.req.query('tenant_id'), MANAGE_STAFF);
  await asOwner(db => db.query('DELETE FROM schedule_slots WHERE id = $1 AND tenant_id = $2', [c.req.param('id'), tenantId]));
  return c.json({ ok: true });
});

// ----- Painel geral da instituição -----

api.get('/admin/overview', async c => {
  const { tenantId } = await requireRole(c, c.req.query('tenant_id'), VIEW_OVERVIEW);
  return c.json(await asOwner(async db => {
    const totals = (await db.query(
      `SELECT
         (SELECT count(*) FROM tenant_members WHERE tenant_id = $1 AND teaches)::int AS teachers,
         (SELECT count(*) FROM tenant_members WHERE tenant_id = $1)::int AS staff,
         (SELECT count(DISTINCT cs.user_id) FROM class_students cs JOIN classes cl ON cl.id = cs.class_id WHERE cl.tenant_id = $1 AND NOT cl.archived)::int AS students,
         (SELECT count(*) FROM classes WHERE tenant_id = $1 AND NOT archived)::int AS classes,
         (SELECT count(*) FROM activities a JOIN classes cl ON cl.id = a.class_id WHERE cl.tenant_id = $1 AND a.status <> 'draft')::int AS activities,
         (SELECT avg(s.score / NULLIF(s.max_score, 0) * 10) FROM activity_submissions s JOIN activities a ON a.id = s.activity_id
            JOIN classes cl ON cl.id = a.class_id WHERE cl.tenant_id = $1 AND NOT s.needs_review)::float AS grade_avg,
         (SELECT avg(CASE WHEN r.status = 'present' THEN 1.0 ELSE 0 END) FROM attendance_records r
            JOIN attendance_sessions se ON se.id = r.session_id JOIN classes cl ON cl.id = se.class_id
            WHERE cl.tenant_id = $1 AND r.status <> 'excused')::float AS attendance,
         (SELECT COALESCE(sum(EXTRACT(EPOCH FROM (ends_at - starts_at)) / 3600), 0) FROM schedule_slots WHERE tenant_id = $1)::float AS scheduled_hours`,
      [tenantId])).rows[0];
    const classes = (await db.query(
      `SELECT cl.id, cl.name, cl.subject, cl.course_id, cl.category, cl.shift, u.full_name AS teacher_name,
         (SELECT count(*) FROM class_students cs WHERE cs.class_id = cl.id)::int AS students,
         (SELECT count(*) FROM activities a WHERE a.class_id = cl.id AND a.status <> 'draft')::int AS activities,
         (SELECT avg(s.score / NULLIF(s.max_score, 0) * 10) FROM activity_submissions s JOIN activities a ON a.id = s.activity_id WHERE a.class_id = cl.id AND NOT s.needs_review)::float AS grade_avg,
         (SELECT avg(CASE WHEN r.status = 'present' THEN 1.0 ELSE 0 END) FROM attendance_records r JOIN attendance_sessions se ON se.id = r.session_id
            WHERE se.class_id = cl.id AND r.status <> 'excused')::float AS attendance,
         (SELECT count(*) FROM attendance_sessions se WHERE se.class_id = cl.id)::int AS lessons,
         (SELECT COALESCE(sum(EXTRACT(EPOCH FROM (ends_at - starts_at)) / 3600), 0) FROM schedule_slots s WHERE s.class_id = cl.id)::float AS weekly_hours
       FROM classes cl LEFT JOIN app.users u ON u.id = cl.teacher_id
       WHERE cl.tenant_id = $1 AND NOT cl.archived ORDER BY cl.name`, [tenantId])).rows;
    // Um aluno em duas disciplinas do curso conta uma vez; a média pesa cada entrega, não cada turma.
    const courses = (await db.query(
      `SELECT co.id, co.name, co.modality, co.level, co.area,
         (SELECT count(*) FROM classes cl WHERE cl.course_id = co.id AND NOT cl.archived)::int AS classes,
         (SELECT count(DISTINCT cl.teacher_id) FROM classes cl WHERE cl.course_id = co.id AND NOT cl.archived)::int AS teachers,
         (SELECT count(DISTINCT cs.user_id) FROM class_students cs JOIN classes cl ON cl.id = cs.class_id WHERE cl.course_id = co.id AND NOT cl.archived)::int AS students,
         (SELECT avg(s.score / NULLIF(s.max_score, 0) * 10) FROM activity_submissions s JOIN activities a ON a.id = s.activity_id JOIN classes cl ON cl.id = a.class_id
            WHERE cl.course_id = co.id AND NOT cl.archived AND NOT s.needs_review)::float AS grade_avg,
         (SELECT avg(CASE WHEN r.status = 'present' THEN 1.0 ELSE 0 END) FROM attendance_records r JOIN attendance_sessions se ON se.id = r.session_id JOIN classes cl ON cl.id = se.class_id
            WHERE cl.course_id = co.id AND NOT cl.archived AND r.status <> 'excused')::float AS attendance
       FROM courses co WHERE co.tenant_id = $1 ORDER BY co.name`, [tenantId])).rows;
    return { totals, courses, classes };
  }));
});

// ----- Cursos (superior) ou séries (básico) -----

const COURSE_FIELDS = ['name', 'modality', 'level', 'area'];
const courseInput = (b: Record<string, any>) => ({
  ...(b.name !== undefined && { name: String(b.name).trim().slice(0, 120) }),
  ...(b.modality !== undefined && { modality: b.modality }),
  ...(b.level !== undefined && { level: b.level || null }),
  ...(b.area !== undefined && { area: b.area || null }),
});
async function courseError<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === '23505') throw new HttpError(409, 'course_exists');
    if (code === '23514') throw new HttpError(400, 'invalid_course');
    throw err;
  }
}

api.get('/courses', async c => {
  requireUser(c);
  return c.json(await rows(c, 'SELECT * FROM courses WHERE tenant_id = $1 ORDER BY name, modality', [c.req.query('tenant_id')]));
});

api.post('/courses', async c => {
  const b = await body(c);
  const { userId, tenantId } = await requireRole(c, b.tenant_id, MANAGE_STAFF);
  const v = courseInput(b);
  if (!v.name) throw new HttpError(400, 'name_required');
  const course = await courseError(() => asOwner(db => db.query(
    `INSERT INTO courses (tenant_id, name, modality, level, area) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [tenantId, v.name, v.modality ?? 'presencial', v.level ?? null, v.area ?? null]).then(r => r.rows[0])));
  await audit(c, { actor: await getPerson(userId), tenant: tenantId, action: 'course_created', details: { course: course.name } });
  return c.json(course);
});

api.patch('/courses/:id', async c => {
  const b = await body(c);
  const { tenantId } = await requireRole(c, b.tenant_id, MANAGE_STAFF);
  const v = courseInput(b);
  if (v.name === '') throw new HttpError(400, 'name_required');
  const s = setClause(v, COURSE_FIELDS, 3);
  const course = await courseError(() => asOwner(db => db.query(`UPDATE courses SET ${s.sql} WHERE id = $1 AND tenant_id = $2 RETURNING *`, [c.req.param('id'), tenantId, ...s.values]).then(r => r.rows[0])));
  if (!course) throw new HttpError(404, 'not_found');
  return c.json(course);
});

/** Só exclui curso vazio: as turmas (e notas) nunca somem junto. */
api.delete('/courses/:id', async c => {
  const { userId, tenantId } = await requireRole(c, c.req.query('tenant_id'), MANAGE_STAFF);
  const id = c.req.param('id');
  const gone = await asOwner(async db => {
    if ((await db.query('SELECT 1 FROM classes WHERE course_id = $1 AND tenant_id = $2 LIMIT 1', [id, tenantId])).rowCount) throw new HttpError(409, 'course_has_classes');
    return (await db.query('DELETE FROM courses WHERE id = $1 AND tenant_id = $2 RETURNING name', [id, tenantId])).rows[0];
  });
  if (!gone) throw new HttpError(404, 'not_found');
  await audit(c, { actor: await getPerson(userId), tenant: tenantId, action: 'course_deleted', details: { course: gone.name } });
  return c.json({ ok: true });
});

// ----- Gestor da plataforma -----

api.get('/platform/tenants', async c => {
  const userId = requireUser(c);
  const ok = await asOwner(db => db.query('SELECT platform_admin FROM app.users WHERE id = $1', [userId]).then(r => r.rows[0]?.platform_admin === true));
  if (!ok) throw new HttpError(403, 'not_allowed');
  return c.json(await asOwner(db => db.query(
    `SELECT t.id, t.name, t.kind, t.created_at, o.full_name AS owner_name, o.email AS owner_email,
       (SELECT count(*) FROM tenant_members m WHERE m.tenant_id = t.id)::int AS staff,
       (SELECT count(*) FROM classes cl WHERE cl.tenant_id = t.id)::int AS classes,
       (SELECT count(DISTINCT cs.user_id) FROM class_students cs JOIN classes cl ON cl.id = cs.class_id WHERE cl.tenant_id = t.id)::int AS students
     FROM tenants t LEFT JOIN LATERAL (SELECT u.full_name, u.email FROM tenant_members m JOIN app.users u ON u.id = m.user_id
       WHERE m.tenant_id = t.id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1) o ON true
     ORDER BY t.created_at DESC`).then(r => r.rows)));
});
