import { api, qs } from '@/lib/api';
import { Statement } from '@/types/game';

export interface SavedQuiz {
  id: string;
  tenant_id: string;
  class_id: string | null;
  title: string;
  statements: Statement[];
  team_names: string[];
  /** Cor de cada equipe (índice da paleta), na ordem de team_names. */
  team_colors: number[];
  /** Vale nota? */
  graded: boolean;
  /** Nota da equipe vencedora (equipe) ou nota máxima (individual). */
  max_score: number;
  /** Período da disciplina (1º trimestre...), se a turma for dividida. */
  period: number | null;
  created_at: string;
}

const parse = (q: any): SavedQuiz => ({
  ...q,
  statements: typeof q.statements === 'string' ? JSON.parse(q.statements) : q.statements,
  team_names: typeof q.team_names === 'string' ? JSON.parse(q.team_names) : q.team_names,
  team_colors: (typeof q.team_colors === 'string' ? JSON.parse(q.team_colors) : q.team_colors) || [],
  graded: q.graded ?? true,
  max_score: Number(q.max_score ?? 10),
});

export interface QuizGrade { graded: boolean; max_score: number; team_colors?: number[]; period?: number | null }

export async function saveQuiz(tenantId: string, classId: string | null, title: string, statements: Statement[], teamNames: string[], grade: QuizGrade): Promise<SavedQuiz> {
  return parse(await api.post('/quizzes', { tenant_id: tenantId, class_id: classId, title, statements, team_names: teamNames, ...grade }));
}

export async function fetchQuizzes(tenantId: string, classId?: string): Promise<SavedQuiz[]> {
  const data = await api.get<any[]>(`/quizzes${qs({ tenant_id: tenantId, class_id: classId })}`);
  return (data || []).map(parse);
}

export async function updateQuiz(id: string, classId: string | null, title: string, statements: Statement[], teamNames: string[], grade: QuizGrade): Promise<SavedQuiz> {
  return parse(await api.patch(`/quizzes/${id}`, { class_id: classId, title, statements, team_names: teamNames, ...grade }));
}

export async function deleteQuiz(id: string): Promise<void> {
  await api.del(`/quizzes/${id}`);
}
