import { useEffect, useRef } from 'react';
import { api, qs } from '@/lib/api';
import type { Statement } from '@/types/game';

export type QuizMode = 'team' | 'individual';
export type QuizStatus = 'lobby' | 'running' | 'finished';

export interface QuizTeam {
  idx: number;
  name: string;
  /** Cor escolhida (índice da paleta). */
  color?: number | null;
}

export interface QuizSession {
  id: string;
  tenant_id: string;
  class_id: string;
  quiz_id: string | null;
  title: string;
  mode: QuizMode;
  join_code: string;
  statements: Statement[];
  teams: QuizTeam[];
  impostor_enabled: boolean;
  max_score: number;
  graded?: boolean;
  round_seconds: number;
  status: QuizStatus;
  current_round: number;
  round_state: 'question' | 'revealed';
  round_started_at: string | null;
  activity_id: string | null;
}

export interface QuizPlayer {
  session_id: string;
  user_id: string;
  display_name: string;
  ra: string | null;
  team_idx: number | null;
  is_impostor: boolean;
  joined_at: string;
  /** Chegou depois do início e aguarda o professor aprovar. */
  pending?: boolean;
}

export interface QuizAnswer {
  session_id: string;
  round: number;
  user_id: string;
  answer: boolean;
}

/** O que o aluno enxerga da partida (vem da RPC quiz_state). */
export interface StudentQuizState {
  session_id: string;
  title: string;
  mode: QuizMode;
  status: QuizStatus;
  current_round: number;
  total_rounds: number;
  round_state: 'question' | 'revealed';
  round_seconds: number;
  seconds_left: number;
  teams: QuizTeam[];
  me: { display_name: string; team_idx: number | null; pending?: boolean };
  my_answer: boolean | null;
  reveal: { is_true: boolean; justification: string | null } | null;
  my_correct: number;
  my_answered: number;
  result: { score: number; max_score: number; correct: number; total: number } | null;
}

export interface QuizPreview {
  session_id: string;
  title: string;
  mode: QuizMode;
  status: QuizStatus;
  class_name: string;
  subject: string | null;
  teams: QuizTeam[];
}

export interface TeamGradeRow {
  user_id: string;
  display_name: string;
  ra: string | null;
  team_idx: number;
  is_impostor: boolean;
  score: number | null;
  max_score: number | null;
}

const normalizeSession = (s: any): QuizSession => ({
  ...s,
  max_score: Number(s.max_score),
  statements: s.statements || [],
  teams: s.teams || [],
});

/** Código de uma equipe: código da partida + número da equipe (ex.: ABC123-2). */
export const teamJoinCode = (code: string, teamIdx: number) => `${code}-${teamIdx + 1}`;

/** URL que o aluno abre pelo QR Code. Com equipe, cada equipe tem QR e código próprios. */
export const quizJoinUrl = (code: string, teamIdx?: number) =>
  `${window.location.origin}/q/${teamIdx !== undefined ? teamJoinCode(code, teamIdx) : code}`;

/** Separa "ABC123-2" em código da partida e equipe (índice 0). */
export function parseQuizCode(value: string): { code: string; teamIdx: number | null } {
  const m = value.trim().toUpperCase().match(/^([A-Z0-9]{6})(?:-(\d))?$/);
  if (!m) return { code: value.trim().toUpperCase(), teamIdx: null };
  return { code: m[1], teamIdx: m[2] ? Number(m[2]) - 1 : null };
}

export async function createQuizSession(input: {
  tenant_id: string;
  class_id: string;
  quiz_id?: string | null;
  title: string;
  mode: QuizMode;
  statements: Statement[];
  teams?: string[];
  team_colors?: (number | null | undefined)[];
  impostor_enabled?: boolean;
  max_score?: number;
  graded?: boolean;
  round_seconds?: number;
  period?: number | null;
}): Promise<QuizSession> {
  const data = await api.post('/quiz-sessions', {
    tenant_id: input.tenant_id,
    class_id: input.class_id,
    quiz_id: input.quiz_id ?? null,
    title: input.title,
    mode: input.mode,
    statements: input.statements,
    teams: (input.teams || []).map((name, idx) => ({ idx, name, color: input.team_colors?.[idx] ?? idx })),
    impostor_enabled: input.impostor_enabled ?? false,
    max_score: input.max_score ?? 10,
    graded: input.graded ?? true,
    round_seconds: input.round_seconds ?? 60,
    period: input.period ?? null,
  });
  return normalizeSession(data);
}

export async function fetchQuizSession(id: string): Promise<QuizSession> {
  return normalizeSession(await api.get(`/quiz-sessions/${id}`));
}

export async function updateQuizSession(id: string, patch: Partial<Pick<QuizSession, 'impostor_enabled' | 'max_score' | 'round_seconds' | 'teams' | 'graded'>>) {
  await api.patch(`/quiz-sessions/${id}`, patch);
}

export async function fetchQuizPlayers(sessionId: string): Promise<QuizPlayer[]> {
  return api.get(`/quiz-sessions/${sessionId}/players`);
}

export async function fetchQuizAnswers(sessionId: string, round?: number): Promise<QuizAnswer[]> {
  return api.get(`/quiz-sessions/${sessionId}/answers${qs({ round })}`);
}

/** Professor adiciona um aluno da turma (pelo nome ou RA) numa equipe. */
export async function addQuizPlayer(row: Omit<QuizPlayer, 'joined_at' | 'is_impostor'> & { is_impostor?: boolean }) {
  await api.put(`/quiz-sessions/${row.session_id}/players/${row.user_id}`, row);
}

export async function updateQuizPlayer(sessionId: string, userId: string, patch: Partial<Pick<QuizPlayer, 'team_idx' | 'is_impostor' | 'pending'>>) {
  await api.patch(`/quiz-sessions/${sessionId}/players/${userId}`, patch);
}

export async function removeQuizPlayer(sessionId: string, userId: string) {
  await api.del(`/quiz-sessions/${sessionId}/players/${userId}`);
}

export async function quizControl(sessionId: string, action: 'start' | 'reveal' | 'next' | 'finish'): Promise<QuizSession> {
  return normalizeSession(await api.rpc('quiz_control', { _session_id: sessionId, _action: action }));
}

export async function finishTeamQuiz(
  sessionId: string,
  results: { team_idx: number; points: number; correct: number; rounds: number }[],
): Promise<TeamGradeRow[]> {
  const data = await api.rpc<any[]>('finish_team_quiz', { _session_id: sessionId, _results: results });
  return (data || []).map((r: any) => ({
    ...r,
    score: r.score === null ? null : Number(r.score),
    max_score: r.max_score === null ? null : Number(r.max_score),
  }));
}

// ---------- Ranking por velocidade (quiz individual) ----------
export interface SpeedRankRow {
  user_id: string;
  display_name: string;
  ra: string | null;
  points: number;
  correct: number;
  answered: number;
  avg_ms: number | null;
  last_ms: number | null;
}

/** Pontos por pergunta para quem acerta, do mais rápido ao mais lento (depois do 5º: 0,5). */
export const SPEED_POINTS = [10, 7, 4, 2, 1];
export const SPEED_POINTS_REST = 0.5;

export async function fetchQuizLeaderboard(sessionId: string): Promise<SpeedRankRow[]> {
  const data = await api.rpc<any[]>('quiz_leaderboard', { _session_id: sessionId });
  return (data || []).map(r => ({ ...r, points: Number(r.points) }));
}

export const formatMs = (ms: number | null | undefined) =>
  ms === null || ms === undefined ? '—' : `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}s`;

export const formatPoints = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

// ---------- Aluno ----------
export async function getQuizByCode(code: string): Promise<QuizPreview | null> {
  return (await api.rpc<QuizPreview | null>('get_quiz_by_code', { _code: code })) || null;
}

export async function joinQuizSession(code: string, teamIdx: number | null): Promise<string> {
  return api.rpc<string>('join_quiz_session', { _code: code, _team_idx: teamIdx });
}

export async function getQuizState(sessionId: string): Promise<StudentQuizState> {
  return api.rpc('quiz_state', { _session_id: sessionId });
}

export async function sendQuizAnswer(sessionId: string, answer: boolean) {
  await api.rpc('quiz_answer', { _session_id: sessionId, _answer: answer });
}

export function quizErrorMessage(err: any, fallback = 'Algo deu errado. Tente novamente.'): string {
  const msg: string = err?.message || '';
  if (msg.includes('quiz_not_found')) return 'Quiz não encontrado. Confira o código.';
  if (msg.includes('quiz_finished')) return 'Esse quiz já terminou.';
  if (msg.includes('team_required')) return 'Escolha uma equipe.';
  if (msg.includes('round_closed')) return 'O tempo dessa pergunta acabou.';
  if (msg.includes('ra_required')) return 'Sua conta não tem RA. Entre na turma primeiro.';
  if (msg.includes('not_in_quiz')) return 'Você não está nesse quiz.';
  return fallback;
}

/** Repete `fn` a cada `ms` enquanto o componente estiver montado (atualização "ao vivo"). */
export function usePolling(fn: () => void | Promise<void>, ms: number, enabled = true) {
  const saved = useRef(fn);
  saved.current = fn;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try { await saved.current(); } catch { /* mantém tentando */ }
      if (alive) timer = setTimeout(tick, ms);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [ms, enabled]);
}

/**
 * Equipe para quem chegou atrasado: a com menos integrantes; empate, a com menos pontos;
 * empate de novo, sorteio entre as empatadas.
 */
export function pickTeamForLateJoiner(teams: { points: number }[], players: QuizPlayer[]): number {
  const count = (i: number) => players.filter(p => !p.pending && p.team_idx === i).length;
  const scored = teams.map((t, i) => ({ i, n: count(i), pts: t.points }));
  const minN = Math.min(...scored.map(x => x.n));
  const fewest = scored.filter(x => x.n === minN);
  const minPts = Math.min(...fewest.map(x => x.pts));
  const tied = fewest.filter(x => x.pts === minPts);
  return tied[Math.floor(Math.random() * tied.length)].i;
}

export interface OpenQuizSession {
  id: string;
  title: string;
  mode: QuizMode;
  status: QuizStatus;
  current_round: number;
  total_rounds: number;
  class_id: string;
  created_at: string;
}

/** Quizzes ao vivo abertos (sala de espera ou em andamento). */
export const fetchOpenQuizSessions = (tenantId: string, classId?: string) =>
  api.get<OpenQuizSession[]>(`/quiz-sessions${qs({ tenant_id: tenantId, class_id: classId })}`);

export const abandonQuizSession = (id: string) => quizControl(id, 'finish');

/** Cancela e apaga um quiz ao vivo que ainda não terminou. */
export const deleteQuizSession = (id: string) => api.del(`/quiz-sessions/${id}`);
