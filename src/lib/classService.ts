import { api, qs } from '@/lib/api';
import type { PeriodKind } from '@/lib/periods';
import type { CodeAnswer, Lab } from '@/lib/lab';

export interface ClassRoom {
  id: string;
  tenant_id: string;
  name: string;
  subject: string | null;
  school_year: number;
  join_code: string;
  archived: boolean;
  created_at: string;
  /** Divisão da disciplina (null = sem divisão). */
  period_kind?: PeriodKind | null;
  period_count?: number | null;
  /** Professor responsável (a gestão pode trocar). */
  teacher_id?: string | null;
  /** Nome do responsável (vem na lista de turmas). */
  teacher_name?: string | null;
  /** Curso (superior) ou série (escola); `segment` é o nome dele, mantido pelo banco. */
  course_id?: string | null;
  segment?: string | null;
  /** Obrigatória, optativa, estágio... (CATEGORY_LABEL). */
  category?: string | null;
  shift?: 'manha' | 'tarde' | 'noite' | 'integral' | null;
  /** Área do conhecimento; 'tecnologia' libera questões de código. */
  area?: string | null;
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
  /** Período da disciplina (1..n). */
  period?: number | null;
  /** Modo prova: tela cheia, saídas registradas, professor acompanha e libera. */
  exam?: boolean;
  exam_config?: ExamConfig;
}

export interface ExamConfig {
  /** platform = responde e entrega aqui; paper = só testa o código e transcreve para a folha. */
  answer?: 'platform' | 'paper';
  duration_min?: number | null;
  /** Sair da tela bloqueia até o professor liberar. */
  lock_on_exit?: boolean;
  block_paste?: boolean;
}

export type AnswerValue = number | CodeAnswer;
export type Answers = Record<string, AnswerValue>;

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
  kind?: 'choice' | 'code';
  lab?: Lab | null;
}

export interface Submission {
  id: string;
  activity_id: string;
  user_id: string;
  answers: Answers;
  /** Pontos por questão; null = aguarda o professor. */
  review?: Record<string, { points: number | null; max: number; comment?: string | null }>;
  /** Falta o professor corrigir alguma questão: a nota ainda não vale. */
  needs_review?: boolean;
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
  return api.get(`/classes${qs({ tenant_id: tenantId })}`);
}

export async function fetchClass(id: string): Promise<ClassRoom> {
  return api.get(`/classes/${id}`);
}

export async function createClass(input: { tenant_id: string; name: string; subject?: string; school_year: number; period_kind?: PeriodKind | null; period_count?: number | null; teacher_id?: string | null; course_id?: string | null; category?: string | null; shift?: ClassRoom['shift']; area?: string | null }): Promise<ClassRoom> {
  return api.post('/classes', input);
}

export async function updateClass(id: string, patch: Partial<Pick<ClassRoom, 'name' | 'subject' | 'school_year' | 'archived' | 'period_kind' | 'period_count' | 'teacher_id' | 'course_id' | 'category' | 'shift' | 'area'>>) {
  await api.patch(`/classes/${id}`, patch);
}

export async function deleteClass(id: string) {
  await api.del(`/classes/${id}`);
}

export async function fetchClassStudents(classId: string): Promise<ClassStudent[]> {
  return api.get(`/classes/${classId}/students`);
}

export async function removeClassStudent(classId: string, userId: string) {
  await api.del(`/classes/${classId}/students/${userId}`);
}

export async function fetchLeaderboard(classId: string): Promise<LeaderboardRow[]> {
  const data = await api.rpc<any[]>('class_leaderboard', { _class_id: classId });
  return (data || []).map((r: any) => ({ ...r, xp: num(r.xp), average: num(r.average) }));
}

// ---------- Atividades ----------
export async function fetchActivities(filter: { tenantId?: string; classId?: string }): Promise<Activity[]> {
  const data = await api.get<any[]>(`/activities${qs({ tenant_id: filter.tenantId, class_id: filter.classId })}`);
  return (data || []).map(normalizeActivity);
}

export async function fetchActivity(id: string): Promise<{ activity: Activity; questions: ActivityQuestion[] }> {
  const data = await api.get(`/activities/${id}`);
  return {
    activity: normalizeActivity(data.activity),
    questions: (data.questions || []).map((q: any) => ({ ...q, points: num(q.points) })),
  };
}

export interface ActivityInput {
  class_id: string;
  tenant_id: string;
  title: string;
  period?: number | null;
  description: string | null;
  applied_on: string;
  max_score: number;
  status: ActivityStatus;
  exam?: boolean;
  exam_config?: ExamConfig;
}

/** Cria ou atualiza a atividade e substitui as perguntas (null = não mexe nas perguntas). */
export async function saveActivity(id: string | null, input: ActivityInput, questions: ActivityQuestion[] | null): Promise<string> {
  const data = await api.post<{ id: string }>('/activities/save', {
    id,
    input,
    questions: questions === null ? null : questions.map(q => ({
      prompt: q.prompt,
      options: q.options,
      correct_index: q.correct_index,
      points: q.points,
      kind: q.kind ?? 'choice',
      lab: q.kind === 'code' ? q.lab : null,
    })),
  });
  return data.id;
}

export async function setActivityStatus(id: string, status: ActivityStatus) {
  await api.patch(`/activities/${id}`, { status });
}

export async function deleteActivity(id: string) {
  await api.del(`/activities/${id}`);
}

export async function fetchSubmissions(activityIds: string[]): Promise<Submission[]> {
  if (activityIds.length === 0) return [];
  const data = await api.get<any[]>(`/submissions${qs({ activity_ids: activityIds })}`);
  return (data || []).map(normalizeSubmission);
}

export async function deleteSubmission(id: string) {
  await api.del(`/submissions/${id}`);
}

/** Pontos e comentário dados pelo professor (só as questões enviadas mudam). */
export async function gradeSubmission(id: string, points: Record<string, { points: number | null; comment?: string }>): Promise<Submission> {
  return normalizeSubmission(await api.rpc('grade_submission', { _submission_id: id, _points: points }));
}

// ---------- Prova ----------
export interface ExamAttempt {
  user_id: string;
  status: 'active' | 'locked' | 'finished';
  started_at: string;
  finished_at: string | null;
  exits: number;
  events: { at: string; type: ExamEvent }[];
  idle_seconds: number;
  answered: number;
}
export type ExamEvent = 'fullscreen' | 'hidden' | 'blur' | 'reload' | 'nofullscreen';
export const EXAM_EVENT_LABEL: Record<ExamEvent, string> = {
  fullscreen: 'saiu da tela cheia', hidden: 'trocou de aba ou minimizou', blur: 'foi para outra janela', reload: 'recarregou ou fechou a página', nofullscreen: 'aparelho sem tela cheia',
};
export interface ExamPing { status: 'active' | 'locked' | 'finished'; exits: number; seconds_left?: number | null }

export const fetchAttempts = (activityId: string) => api.get<ExamAttempt[]>(`/activities/${activityId}/attempts`);
export const controlExam = (activityId: string, userId: string, action: 'unlock' | 'finish') =>
  api.rpc('exam_control', { _activity_id: activityId, _user_id: userId, _action: action });
export const startExam = (activityId: string) => api.rpc('exam_start', { _activity_id: activityId });
export const pingExam = (activityId: string, answers: Answers | null, event: ExamEvent | null) =>
  api.rpc<ExamPing>('exam_ping', { _activity_id: activityId, _answers: answers, _event: event });
export const fetchMyExam = () => api.get<{ activity_id: string | null }>('/me/exam');

// ---------- Aluno ----------
export interface ClassPreview {
  class_id: string;
  class_name: string;
  subject: string | null;
  tenant_name: string;
}

export async function getClassByCode(code: string): Promise<ClassPreview | null> {
  const data = await api.rpc<ClassPreview[]>('get_class_by_code', { _code: code });
  return (data && data[0]) || null;
}

export async function joinClass(code: string, displayName: string | undefined, ra: string): Promise<string> {
  return api.rpc<string>('join_class', { _code: code, _display_name: displayName ?? null, _ra: ra.trim() });
}

/** Matrículas do aluno logado (o servidor usa a sessão; userId mantido por compatibilidade). */
export async function fetchMyEnrollments(_userId?: string): Promise<ClassStudent[]> {
  return api.get('/me/enrollments');
}

export async function fetchClassesByIds(ids: string[]): Promise<ClassRoom[]> {
  if (ids.length === 0) return [];
  return api.get(`/classes${qs({ ids })}`);
}

export async function fetchActivitiesForClasses(classIds: string[]): Promise<Activity[]> {
  if (classIds.length === 0) return [];
  const data = await api.get<any[]>(`/activities${qs({ class_ids: classIds })}`);
  return (data || []).map(normalizeActivity);
}

export async function fetchMySubmissions(_userId?: string): Promise<Submission[]> {
  const data = await api.get<any[]>('/me/submissions');
  return (data || []).map(normalizeSubmission);
}

export interface StudentActivityPayload {
  activity: Activity;
  submission: Submission | null;
  institution: { name: string; logo: string | null; kind: string };
  class: { name: string; subject: string | null };
  attempt: { status: ExamAttempt['status']; answers: Answers; exits: number } | null;
  question_count: number;
  questions: (Omit<ActivityQuestion, 'correct_index'> & { id: string; correct_index: number | null })[];
}

export async function getStudentActivity(id: string): Promise<StudentActivityPayload> {
  const data = await api.rpc('get_student_activity', { _activity_id: id });
  return {
    ...data,
    activity: normalizeActivity(data.activity),
    submission: data.submission ? normalizeSubmission(data.submission) : null,
    questions: (data.questions || []).map((q: any) => ({ ...q, points: num(q.points) })),
  };
}

export async function submitActivity(id: string, answers: Answers): Promise<Submission> {
  return normalizeSubmission(await api.rpc('submit_activity', { _activity_id: id, _answers: answers }));
}

// ---------- Erros legíveis ----------
export function friendlyError(err: any, fallback = 'Algo deu errado. Tente novamente.'): string {
  const msg: string = err?.message || '';
  if (msg.includes('ra_required')) return 'Informe seu RA.';
  if (msg.includes('ra_in_use') || err?.code === '23505') return 'Este RA já está na lista desta turma. Confira o número ou fale com o professor.';
  if (msg.includes('invalid_course')) return 'Esse curso não existe mais. Escolha outro.';
  if (msg.includes('class_not_found')) return 'Turma não encontrada. Confira o código.';
  if (msg.includes('already_submitted')) return 'Você já entregou esta atividade.';
  if (msg.includes('activity_closed')) return 'Esta atividade já foi encerrada.';
  if (msg.includes('exam_locked')) return 'A prova está bloqueada. Peça ao professor para liberar.';
  if (msg.includes('exam_incomplete')) return 'Responda todas as questões antes de entregar a prova.';
  if (msg.includes('exam_teacher_finishes')) return 'Esta prova é encerrada pelo professor.';
  if (msg.includes('exam_not_started')) return 'A prova ainda não foi iniciada.';
  if (msg.includes('activity_locked')) return 'Já há respostas: as perguntas não podem mais mudar.';
  if (msg.includes('invalid_points')) return 'Os pontos precisam ficar entre zero e o valor da questão.';
  if (msg.includes('activity_not_available')) return 'Atividade indisponível.';
  if (err?.status === 401) return 'Sua sessão expirou. Entre novamente.';
  if (err?.status === 403) return 'Você não tem permissão para isso.';
  return fallback;
}
