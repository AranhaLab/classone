import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Statement } from '@/types/game';

// Tabelas novas ainda fora dos tipos gerados do Supabase.
const db = supabase as any;

export type QuizMode = 'team' | 'individual';
export type QuizStatus = 'lobby' | 'running' | 'finished';

export interface QuizTeam {
  idx: number;
  name: string;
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
  me: { display_name: string; team_idx: number | null };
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

/** URL que o aluno abre pelo QR Code. Equipe opcional (QR por equipe). */
export const quizJoinUrl = (code: string, teamIdx?: number) =>
  `${window.location.origin}/q/${code}${teamIdx !== undefined ? `?equipe=${teamIdx + 1}` : ''}`;

export async function createQuizSession(input: {
  tenant_id: string;
  class_id: string;
  quiz_id?: string | null;
  title: string;
  mode: QuizMode;
  statements: Statement[];
  teams?: string[];
  impostor_enabled?: boolean;
  max_score?: number;
  round_seconds?: number;
}): Promise<QuizSession> {
  const { data, error } = await db
    .from('quiz_sessions')
    .insert({
      tenant_id: input.tenant_id,
      class_id: input.class_id,
      quiz_id: input.quiz_id ?? null,
      title: input.title,
      mode: input.mode,
      statements: input.statements,
      teams: (input.teams || []).map((name, idx) => ({ idx, name })),
      impostor_enabled: input.impostor_enabled ?? false,
      max_score: input.max_score ?? 10,
      round_seconds: input.round_seconds ?? 60,
    })
    .select()
    .single();
  if (error) throw error;
  return normalizeSession(data);
}

export async function fetchQuizSession(id: string): Promise<QuizSession> {
  const { data, error } = await db.from('quiz_sessions').select('*').eq('id', id).single();
  if (error) throw error;
  return normalizeSession(data);
}

export async function updateQuizSession(id: string, patch: Partial<Pick<QuizSession, 'impostor_enabled' | 'max_score' | 'round_seconds' | 'teams'>>) {
  const { error } = await db.from('quiz_sessions').update(patch).eq('id', id);
  if (error) throw error;
}

export async function fetchQuizPlayers(sessionId: string): Promise<QuizPlayer[]> {
  const { data, error } = await db.from('quiz_players').select('*').eq('session_id', sessionId).order('joined_at');
  if (error) throw error;
  return data || [];
}

export async function fetchQuizAnswers(sessionId: string, round?: number): Promise<QuizAnswer[]> {
  let q = db.from('quiz_answers').select('*').eq('session_id', sessionId);
  if (round !== undefined) q = q.eq('round', round);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

/** Professor adiciona um aluno da turma (pelo nome ou RA) numa equipe. */
export async function addQuizPlayer(row: Omit<QuizPlayer, 'joined_at' | 'is_impostor'> & { is_impostor?: boolean }) {
  const { error } = await db.from('quiz_players').upsert(row, { onConflict: 'session_id,user_id' });
  if (error) throw error;
}

export async function updateQuizPlayer(sessionId: string, userId: string, patch: Partial<Pick<QuizPlayer, 'team_idx' | 'is_impostor'>>) {
  const { error } = await db.from('quiz_players').update(patch).eq('session_id', sessionId).eq('user_id', userId);
  if (error) throw error;
}

export async function removeQuizPlayer(sessionId: string, userId: string) {
  const { error } = await db.from('quiz_players').delete().eq('session_id', sessionId).eq('user_id', userId);
  if (error) throw error;
}

export async function quizControl(sessionId: string, action: 'start' | 'reveal' | 'next' | 'finish'): Promise<QuizSession> {
  const { data, error } = await db.rpc('quiz_control', { _session_id: sessionId, _action: action });
  if (error) throw error;
  return normalizeSession(data);
}

export async function finishTeamQuiz(
  sessionId: string,
  results: { team_idx: number; points: number; correct: number; rounds: number }[],
): Promise<TeamGradeRow[]> {
  const { data, error } = await db.rpc('finish_team_quiz', { _session_id: sessionId, _results: results });
  if (error) throw error;
  return (data || []).map((r: any) => ({
    ...r,
    score: r.score === null ? null : Number(r.score),
    max_score: r.max_score === null ? null : Number(r.max_score),
  }));
}

// ---------- Aluno ----------
export async function getQuizByCode(code: string): Promise<QuizPreview | null> {
  const { data, error } = await db.rpc('get_quiz_by_code', { _code: code });
  if (error) throw error;
  return data || null;
}

export async function joinQuizSession(code: string, teamIdx: number | null): Promise<string> {
  const { data, error } = await db.rpc('join_quiz_session', { _code: code, _team_idx: teamIdx });
  if (error) throw error;
  return data as string;
}

export async function getQuizState(sessionId: string): Promise<StudentQuizState> {
  const { data, error } = await db.rpc('quiz_state', { _session_id: sessionId });
  if (error) throw error;
  return data;
}

export async function sendQuizAnswer(sessionId: string, answer: boolean) {
  const { error } = await db.rpc('quiz_answer', { _session_id: sessionId, _answer: answer });
  if (error) throw error;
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
