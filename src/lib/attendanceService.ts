import { api, qs } from '@/lib/api';
import type { ClassStudent } from '@/lib/classService';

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
  return api.get(`/attendance${qs({ class_id: classId })}`);
}

/** Cria ou atualiza uma chamada e grava o status de cada aluno. */
export async function saveAttendance(
  sessionId: string | null,
  input: { class_id: string; tenant_id: string; held_on: string; topic: string | null },
  statuses: Record<string, AttendanceStatus>,
): Promise<string> {
  const data = await api.post<{ id: string }>('/attendance/save', { id: sessionId, input, statuses });
  return data.id;
}

export async function deleteAttendance(sessionId: string) {
  await api.del(`/attendance/${sessionId}`);
}

export async function updateClassStudent(classId: string, userId: string, patch: Pick<ClassStudent, 'display_name' | 'ra'>) {
  await api.patch(`/classes/${classId}/students/${userId}`, patch);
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

/** Para o aluno: chamadas das suas turmas + os próprios registros (o servidor limita aos dele). */
export async function fetchMyAttendance(classIds: string[], _userId?: string): Promise<{ sessions: AttendanceSession[]; records: AttendanceRecord[] }> {
  if (classIds.length === 0) return { sessions: [], records: [] };
  return api.get(`/me/attendance${qs({ class_ids: classIds })}`);
}
