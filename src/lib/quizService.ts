import { api, qs } from '@/lib/api';
import { Statement } from '@/types/game';

export interface SavedQuiz {
  id: string;
  tenant_id: string;
  class_id: string | null;
  title: string;
  statements: Statement[];
  team_names: string[];
  created_at: string;
}

const parse = (q: any): SavedQuiz => ({
  ...q,
  statements: typeof q.statements === 'string' ? JSON.parse(q.statements) : q.statements,
  team_names: typeof q.team_names === 'string' ? JSON.parse(q.team_names) : q.team_names,
});

export async function saveQuiz(tenantId: string, classId: string | null, title: string, statements: Statement[], teamNames: string[]): Promise<SavedQuiz> {
  return parse(await api.post('/quizzes', { tenant_id: tenantId, class_id: classId, title, statements, team_names: teamNames }));
}

export async function fetchQuizzes(tenantId: string, classId?: string): Promise<SavedQuiz[]> {
  const data = await api.get<any[]>(`/quizzes${qs({ tenant_id: tenantId, class_id: classId })}`);
  return (data || []).map(parse);
}

export async function updateQuiz(id: string, classId: string | null, title: string, statements: Statement[], teamNames: string[]): Promise<SavedQuiz> {
  return parse(await api.patch(`/quizzes/${id}`, { class_id: classId, title, statements, team_names: teamNames }));
}

export async function deleteQuiz(id: string): Promise<void> {
  await api.del(`/quizzes/${id}`);
}
