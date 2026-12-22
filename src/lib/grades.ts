import type { Activity, Submission } from './classService';

export type Division = 'trimestre' | 'semestre';

export const DIVISION_LABEL: Record<Division, string> = {
  trimestre: 'Trimestre',
  semestre: 'Semestre',
};

export function periodCount(division: Division) {
  return division === 'trimestre' ? 3 : 2;
}

/** Período (1..n) de uma data dentro do ano letivo (jan–dez). */
export function periodOf(dateIso: string, division: Division): number {
  const month = Number(dateIso.slice(5, 7)) - 1; // 0..11
  return division === 'trimestre' ? Math.min(3, Math.floor(month / 4) + 1) : month < 6 ? 1 : 2;
}

export function periodLabel(period: number, division: Division) {
  return `${period}º ${DIVISION_LABEL[division]}`;
}

/** Nota na escala 0–10. */
export function toTen(s: Pick<Submission, 'score' | 'max_score'>) {
  return s.max_score > 0 ? (s.score / s.max_score) * 10 : 0;
}

export function formatGrade(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function gradeTone(v: number | null | undefined) {
  if (v === null || v === undefined) return 'text-muted-foreground';
  if (v >= 7) return 'text-success';
  if (v >= 5) return 'text-primary';
  return 'text-danger';
}

/**
 * Média do aluno por período: média simples das notas (0–10) das atividades publicadas
 * do período. Atividade publicada sem entrega conta como 0 quando `missingAsZero`.
 */
export function studentPeriodAverage(
  userId: string,
  activities: Activity[],
  submissions: Submission[],
  missingAsZero: boolean,
): number | null {
  const graded = activities.filter(a => a.status !== 'draft');
  if (graded.length === 0) return null;
  const values: number[] = [];
  for (const a of graded) {
    const s = submissions.find(x => x.activity_id === a.id && x.user_id === userId);
    if (s?.needs_review) continue; // o professor ainda vai corrigir
    if (s) values.push(toTen(s));
    else if (missingAsZero && a.status === 'closed') values.push(0);
  }
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

// ---------- Gamificação do aluno ----------
export function xpOf(submissions: Submission[]) {
  return Math.round(submissions.reduce((sum, s) => sum + (s.needs_review ? 0 : toTen(s) * 10), 0));
}

export const XP_PER_LEVEL = 200;

export function levelOf(xp: number) {
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const into = xp % XP_PER_LEVEL;
  return { level, into, progress: into / XP_PER_LEVEL };
}

export interface Badge {
  id: string;
  title: string;
  description: string;
  emoji: string;
  earned: boolean;
}

export function badgesOf(submissions: Submission[]): Badge[] {
  const tens = submissions.map(toTen);
  const perfect = tens.filter(v => v >= 10).length;
  const avg = tens.length ? tens.reduce((a, b) => a + b, 0) / tens.length : 0;
  return [
    { id: 'first', emoji: '🚀', title: 'Primeira entrega', description: 'Entregou a primeira atividade.', earned: submissions.length >= 1 },
    { id: 'five', emoji: '📚', title: 'Constância', description: 'Entregou 5 atividades.', earned: submissions.length >= 5 },
    { id: 'ten', emoji: '🏅', title: 'Maratonista', description: 'Entregou 10 atividades.', earned: submissions.length >= 10 },
    { id: 'perfect', emoji: '💯', title: 'Gabaritou', description: 'Tirou nota máxima em uma atividade.', earned: perfect >= 1 },
    { id: 'perfect3', emoji: '🔥', title: 'Em chamas', description: 'Nota máxima em 3 atividades.', earned: perfect >= 3 },
    { id: 'avg8', emoji: '⭐', title: 'Destaque', description: 'Média 8 ou mais com 3+ entregas.', earned: tens.length >= 3 && avg >= 8 },
  ];
}
