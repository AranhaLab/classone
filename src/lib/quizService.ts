import { supabase } from '@/integrations/supabase/client';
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

export async function saveQuiz(tenantId: string, classId: string | null, title: string, statements: Statement[], teamNames: string[]): Promise<SavedQuiz> {
  const { data, error } = await (supabase as any)
    .from('quizzes')
    .insert({
      tenant_id: tenantId,
      class_id: classId,
      title,
      statements: JSON.stringify(statements),
      team_names: JSON.stringify(teamNames),
    })
    .select()
    .single();

  if (error) throw error;
  return {
    ...data,
    statements: typeof data.statements === 'string' ? JSON.parse(data.statements) : data.statements,
    team_names: typeof data.team_names === 'string' ? JSON.parse(data.team_names) : data.team_names,
  };
}

export async function fetchQuizzes(tenantId: string, classId?: string): Promise<SavedQuiz[]> {
  let query = (supabase as any)
    .from('quizzes')
    .select('*')
    .eq('tenant_id', tenantId);
  if (classId) query = query.eq('class_id', classId);
  const { data, error } = await query.order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []).map((q: any) => ({
    ...q,
    statements: typeof q.statements === 'string' ? JSON.parse(q.statements) : q.statements,
    team_names: typeof q.team_names === 'string' ? JSON.parse(q.team_names) : q.team_names,
  }));
}

export async function updateQuiz(id: string, classId: string | null, title: string, statements: Statement[], teamNames: string[]): Promise<SavedQuiz> {
  const { data, error } = await (supabase as any)
    .from('quizzes')
    .update({
      class_id: classId,
      title,
      statements: JSON.stringify(statements),
      team_names: JSON.stringify(teamNames),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return {
    ...data,
    statements: typeof data.statements === 'string' ? JSON.parse(data.statements) : data.statements,
    team_names: typeof data.team_names === 'string' ? JSON.parse(data.team_names) : data.team_names,
  };
}

export async function deleteQuiz(id: string): Promise<void> {
  const { error } = await (supabase as any)
    .from('quizzes')
    .delete()
    .eq('id', id);

  if (error) throw error;
}
