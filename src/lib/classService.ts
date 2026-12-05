import { supabase } from '@/integrations/supabase/client';

// As tabelas novas ainda não estão nos tipos gerados do Supabase.
const db = supabase as any;

export interface ClassRoom {
  id: string;
  tenant_id: string;
  name: string;
  subject: string | null;
  school_year: number;
  join_code: string;
  archived: boolean;
  created_at: string;
}

export interface ClassStudent {
  class_id: string;
  user_id: string;
  display_name: string;
  ra: string | null;
  joined_at: string;
}

export type ActivityStatus = 'draft' | 'open' | 'closed';

export interface Activity {
  id: string;
  class_id: string;
  tenant_id: string;
  title: string;
  description: string | null;
  applied_on: string;
  max_score: number;
  status: ActivityStatus;
  created_at: string;
  /** questions = atividade comum; quiz_* = nota lançada por um quiz ao vivo. */
  kind?: ActivityKind;
}

export type ActivityKind = 'questions' | 'quiz_team' | 'quiz_individual';

export const isQuizActivity = (a: { kind?: ActivityKind | null }) => a.kind === 'quiz_team' || a.kind === 'quiz_individual';

export const ACTIVITY_KIND_LABEL: Record<ActivityKind, string> = {
  questions: 'Atividade',
  quiz_team: 'Quiz por equipe',
  quiz_individual: 'Quiz individual',
};

export interface ActivityQuestion {
  id?: string;
  activity_id?: string;
  position: number;
  prompt: string;
  options: string[];
  correct_index: number;
  points: number;
}

export interface Submission {
  id: string;
  activity_id: string;
  user_id: string;
  answers: Record<string, number>;
  correct_count: number;
  question_count: number;
  score: number;
  max_score: number;
  submitted_at: string;
}

export interface LeaderboardRow {
  user_id: string;
  display_name: string;
  xp: number;
  activities_done: number;
  average: number;
}

export const STATUS_LABEL: Record<ActivityStatus, string> = {
  draft: 'Rascunho',
  open: 'Aberta',
  closed: 'Encerrada',
};

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

const normalizeActivity = (a: any): Activity => ({ ...a, max_score: num(a.max_score) });
const normalizeSubmission = (s: any): Submission => ({
  ...s,
  score: num(s.score),
  max_score: num(s.max_score),
});

// ---------- Turmas ----------
export async function fetchClasses(tenantId: string): Promise<ClassRoom[]> {
  const { data, error } = await db
    .from('classes')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('archived')
    .order('name');
  if (error) throw error;
  return data || [];
}

export async function fetchClass(id: string): Promise<ClassRoom> {
  const { data, error } = await db.from('classes').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function createClass(input: { tenant_id: string; name: string; subject?: string; school_year: number }): Promise<ClassRoom> {
  const { data, error } = await db.from('classes').insert(input).select().single();
  if (error) throw error;
  return data;
}

export async function updateClass(id: string, patch: Partial<Pick<ClassRoom, 'name' | 'subject' | 'school_year' | 'archived'>>) {
  const { error } = await db.from('classes').update(patch).eq('id', id);
  if (error) throw error;
}

export async function fetchClassStudents(classId: string): Promise<ClassStudent[]> {
  const { data, error } = await db
    .from('class_students')
    .select('*')
    .eq('class_id', classId)
    .order('display_name');
  if (error) throw error;
  return data || [];
}

export async function removeClassStudent(classId: string, userId: string) {
  const { error } = await db.from('class_students').delete().eq('class_id', classId).eq('user_id', userId);
  if (error) throw error;
}

export async function fetchLeaderboard(classId: string): Promise<LeaderboardRow[]> {
  const { data, error } = await db.rpc('class_leaderboard', { _class_id: classId });
  if (error) throw error;
  return (data || []).map((r: any) => ({ ...r, xp: num(r.xp), average: num(r.average) }));
}

// ---------- Atividades ----------
export async function fetchActivities(filter: { tenantId?: string; classId?: string }): Promise<Activity[]> {
  let q = db.from('activities').select('*').order('applied_on', { ascending: false });
  if (filter.classId) q = q.eq('class_id', filter.classId);
  if (filter.tenantId) q = q.eq('tenant_id', filter.tenantId);
  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map(normalizeActivity);
}

export async function fetchActivity(id: string): Promise<{ activity: Activity; questions: ActivityQuestion[] }> {
  const [{ data: activity, error: e1 }, { data: questions, error: e2 }] = await Promise.all([
    db.from('activities').select('*').eq('id', id).single(),
    db.from('activity_questions').select('*').eq('activity_id', id).order('position'),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  return {
    activity: normalizeActivity(activity),
    questions: (questions || []).map((q: any) => ({ ...q, points: num(q.points) })),
  };
}

export interface ActivityInput {
  class_id: string;
  tenant_id: string;
  title: string;
  description: string | null;
  applied_on: string;
  max_score: number;
  status: ActivityStatus;
}

/** Cria ou atualiza a atividade e substitui as perguntas (null = não mexe nas perguntas). */
export async function saveActivity(id: string | null, input: ActivityInput, questions: ActivityQuestion[] | null): Promise<string> {
  let activityId = id;
  if (activityId) {
    const { error } = await db.from('activities').update(input).eq('id', activityId);
    if (error) throw error;
  } else {
    const { data, error } = await db.from('activities').insert(input).select('id').single();
    if (error) throw error;
    activityId = data.id as string;
  }

  if (questions === null) return activityId!;

  const { error: delError } = await db.from('activity_questions').delete().eq('activity_id', activityId);
  if (delError) throw delError;

  if (questions.length > 0) {
    const rows = questions.map((q, i) => ({
      activity_id: activityId,
      position: i,
      prompt: q.prompt.trim(),
      options: q.options.map(o => o.trim()),
      correct_index: q.correct_index,
      points: q.points,
    }));
    const { error } = await db.from('activity_questions').insert(rows);
    if (error) throw error;
  }
  return activityId!;
}

export async function setActivityStatus(id: string, status: ActivityStatus) {
  const { error } = await db.from('activities').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function deleteActivity(id: string) {
  const { error } = await db.from('activities').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchSubmissions(activityIds: string[]): Promise<Submission[]> {
  if (activityIds.length === 0) return [];
  const { data, error } = await db.from('activity_submissions').select('*').in('activity_id', activityIds);
  if (error) throw error;
  return (data || []).map(normalizeSubmission);
}

export async function deleteSubmission(id: string) {
  const { error } = await db.from('activity_submissions').delete().eq('id', id);
  if (error) throw error;
}

// ---------- Aluno ----------
export interface ClassPreview {
  class_id: string;
  class_name: string;
  subject: string | null;
  tenant_name: string;
}

export async function getClassByCode(code: string): Promise<ClassPreview | null> {
  const { data, error } = await db.rpc('get_class_by_code', { _code: code });
  if (error) throw error;
  return (data && data[0]) || null;
}

export async function joinClass(code: string, displayName: string | undefined, ra: string): Promise<string> {
  const { data, error } = await db.rpc('join_class', { _code: code, _display_name: displayName ?? null, _ra: ra.trim() });
  if (error) throw error;
  return data as string;
}

export async function fetchMyEnrollments(userId: string): Promise<ClassStudent[]> {
  const { data, error } = await db.from('class_students').select('*').eq('user_id', userId);
  if (error) throw error;
  return data || [];
}

export async function fetchClassesByIds(ids: string[]): Promise<ClassRoom[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db.from('classes').select('*').in('id', ids).order('name');
  if (error) throw error;
  return data || [];
}

export async function fetchActivitiesForClasses(classIds: string[]): Promise<Activity[]> {
  if (classIds.length === 0) return [];
  const { data, error } = await db
    .from('activities')
    .select('*')
    .in('class_id', classIds)
    .neq('status', 'draft')
    .order('applied_on', { ascending: false });
  if (error) throw error;
  return (data || []).map(normalizeActivity);
}

export async function fetchMySubmissions(userId: string): Promise<Submission[]> {
  const { data, error } = await db.from('activity_submissions').select('*').eq('user_id', userId);
  if (error) throw error;
  return (data || []).map(normalizeSubmission);
}

export interface StudentActivityPayload {
  activity: Activity;
  submission: Submission | null;
  questions: (Omit<ActivityQuestion, 'correct_index'> & { id: string; correct_index: number | null })[];
}

export async function getStudentActivity(id: string): Promise<StudentActivityPayload> {
  const { data, error } = await db.rpc('get_student_activity', { _activity_id: id });
  if (error) throw error;
  return {
    activity: normalizeActivity(data.activity),
    submission: data.submission ? normalizeSubmission(data.submission) : null,
    questions: (data.questions || []).map((q: any) => ({ ...q, points: num(q.points) })),
  };
}

export async function submitActivity(id: string, answers: Record<string, number>): Promise<Submission> {
  const { data, error } = await db.rpc('submit_activity', { _activity_id: id, _answers: answers });
  if (error) throw error;
  return normalizeSubmission(data);
}

// ---------- Erros legíveis ----------
export function friendlyError(err: any, fallback = 'Algo deu errado. Tente novamente.'): string {
  const msg: string = err?.message || '';
  if (msg.includes('ra_required')) return 'Informe seu RA.';
  if (msg.includes('ra_in_use') || err?.code === '23505') return 'Este RA já está na lista desta turma. Confira o número ou fale com o professor.';
  if (msg.includes('class_not_found')) return 'Turma não encontrada. Confira o código.';
  if (msg.includes('already_submitted')) return 'Você já entregou esta atividade.';
  if (msg.includes('activity_closed')) return 'Esta atividade já foi encerrada.';
  if (msg.includes('activity_not_available')) return 'Atividade indisponível.';
  if (msg.includes('does not exist') || err?.code === '42P01' || err?.code === 'PGRST202' || err?.code === 'PGRST205')
    return 'O banco ainda não foi atualizado com as tabelas novas.';
  return fallback;
}
