import { supabase } from '@/integrations/supabase/client';
import type { ClassStudent } from '@/lib/classService';

// Tabelas novas ainda fora dos tipos gerados do Supabase.
const db = supabase as any;

export type AttendanceStatus = 'present' | 'absent' | 'excused';

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  present: 'Presente',
  absent: 'Falta',
  excused: 'Justificada',
};

export interface AttendanceSession {
  id: string;
  class_id: string;
  tenant_id: string;
  held_on: string;
  topic: string | null;
  created_at: string;
}

export interface AttendanceRecord {
  session_id: string;
  user_id: string;
  status: AttendanceStatus;
}

export async function fetchAttendance(classId: string): Promise<{ sessions: AttendanceSession[]; records: AttendanceRecord[] }> {
  const { data: sessions, error } = await db
    .from('attendance_sessions')
    .select('*')
    .eq('class_id', classId)
    .order('held_on', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  const ids = (sessions || []).map((s: AttendanceSession) => s.id);
  if (ids.length === 0) return { sessions: [], records: [] };
  const { data: records, error: e2 } = await db.from('attendance_records').select('*').in('session_id', ids);
  if (e2) throw e2;
  return { sessions: sessions || [], records: records || [] };
}

/** Cria ou atualiza uma chamada e grava o status de cada aluno. */
export async function saveAttendance(
  sessionId: string | null,
  input: { class_id: string; tenant_id: string; held_on: string; topic: string | null },
  statuses: Record<string, AttendanceStatus>,
): Promise<string> {
  let id = sessionId;
  if (id) {
    const { error } = await db.from('attendance_sessions').update({ held_on: input.held_on, topic: input.topic }).eq('id', id);
    if (error) throw error;
  } else {
    const { data, error } = await db.from('attendance_sessions').insert(input).select('id').single();
    if (error) throw error;
    id = data.id as string;
  }
  const rows = Object.entries(statuses).map(([user_id, status]) => ({ session_id: id, user_id, status }));
  if (rows.length > 0) {
    const { error } = await db.from('attendance_records').upsert(rows, { onConflict: 'session_id,user_id' });
    if (error) throw error;
  }
  return id!;
}

export async function deleteAttendance(sessionId: string) {
  const { error } = await db.from('attendance_sessions').delete().eq('id', sessionId);
  if (error) throw error;
}

export async function updateClassStudent(classId: string, userId: string, patch: Pick<ClassStudent, 'display_name' | 'ra'>) {
  const { error } = await db.from('class_students').update(patch).eq('class_id', classId).eq('user_id', userId);
  if (error) throw error;
}

/** Frequência (%) de um aluno: justificadas não contam como falta. */
export function frequencyOf(userId: string, sessions: AttendanceSession[], records: AttendanceRecord[]): number | null {
  const bySession = new Map(records.filter(r => r.user_id === userId).map(r => [r.session_id, r.status]));
  const counted = sessions.filter(s => bySession.has(s.id) && bySession.get(s.id) !== 'excused');
  if (counted.length === 0) return null;
  const present = counted.filter(s => bySession.get(s.id) === 'present').length;
  return Math.round((present / counted.length) * 100);
}

export function frequencyTone(pct: number | null) {
  if (pct === null) return 'text-muted-foreground';
  if (pct >= 75) return 'text-success';
  if (pct >= 60) return 'text-primary';
  return 'text-danger';
}

/** Para o aluno: chamadas das suas turmas + os próprios registros (RLS limita aos dele). */
export async function fetchMyAttendance(classIds: string[], userId: string): Promise<{ sessions: AttendanceSession[]; records: AttendanceRecord[] }> {
  if (classIds.length === 0) return { sessions: [], records: [] };
  const [{ data: sessions, error: e1 }, { data: records, error: e2 }] = await Promise.all([
    db.from('attendance_sessions').select('*').in('class_id', classIds),
    db.from('attendance_records').select('*').eq('user_id', userId),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  return { sessions: sessions || [], records: records || [] };
}
