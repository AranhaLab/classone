import { api, qs } from '@/lib/api';

export interface AuditEntry {
  id?: string;
  at: string;
  action: string;
  actor_name: string | null;
  target_name?: string | null;
  target_user_id?: string | null;
  details: any;
}

export interface PersonalData {
  user: { id: string; full_name: string; ra: string | null; email: string | null; account_type: string; created_at: string; updated_at: string | null; terms_version: string | null; terms_accepted_at: string | null };
  institutions?: { name: string; kind: string; role: string }[];
  classes: { id: string; name: string; subject: string | null; school_year: number; institution: string; display_name: string; ra: string | null; joined_at: string }[];
  submissions: { title: string; class_name: string; score: number; max_score: number; correct_count: number; question_count: number; submitted_at: string }[];
  attendance: { class_name: string; date: string; status: string }[];
  history: AuditEntry[];
  /** Ficha aberta pela equipe: pode corrigir nome/RA e senha (o próprio aluno entrou numa turma sua). */
  can_edit_account?: boolean;
}

export interface AdminStudent {
  id: string;
  full_name: string;
  ra: string | null;
  created_at: string;
  terms_accepted_at: string | null;
  classes: { id: string; name: string; subject: string | null }[];
}

export const fetchMyData = () => api.get<PersonalData>('/me/data');
export const updateMyName = (full_name: string) => api.patch('/me/profile', { full_name });
export const changeMyPassword = (current: string, password: string) => api.post('/me/password', { current, password });
export const deleteMyAccount = (password: string) => api.post('/me/delete', { password });

export const fetchTenant = (id: string) => api.get<{ id: string; name: string; slug: string; kind: string; logo: string | null }>(`/tenants/${id}`);
export const updateTenant = (id: string, name: string, kind: string) => api.patch(`/tenants/${id}`, { name, kind });

const t = (tenantId: string) => qs({ tenant_id: tenantId });
export const fetchStudents = (tenantId: string, q = '') => api.get<AdminStudent[]>(`/admin/students${qs({ tenant_id: tenantId, q })}`);
export const fetchStudent = (tenantId: string, id: string) => api.get<PersonalData>(`/admin/students/${id}${t(tenantId)}`);
export const updateStudent = (tenantId: string, id: string, patch: { full_name?: string; ra?: string }) => api.patch(`/admin/students/${id}${t(tenantId)}`, patch);
export const resetStudentPassword = (tenantId: string, id: string, password: string) => api.post(`/admin/students/${id}/password${t(tenantId)}`, { password });
export const enrollStudent = (tenantId: string, id: string, classId: string, fromClassId?: string) =>
  api.post(`/admin/students/${id}/classes${t(tenantId)}`, { class_id: classId, from_class_id: fromClassId });
export const unenrollStudent = (tenantId: string, id: string, classId: string) => api.del(`/admin/students/${id}/classes/${classId}${t(tenantId)}`);
export const fetchAudit = (tenantId: string, userId?: string) => api.get<AuditEntry[]>(`/admin/audit${qs({ tenant_id: tenantId, user_id: userId })}`);

export const accountErrorMessage = (err: any) => {
  const m = err?.message || '';
  return m === 'wrong_password' ? 'Senha atual incorreta.'
    : m === 'weak_password' ? 'A senha precisa ter pelo menos 6 caracteres.'
    : m === 'name_required' ? 'Informe o nome completo (nome e sobrenome).'
    : m === 'ra_required' ? 'Informe o RA.'
    : m === 'student_not_joined' ? 'Só dá para alterar a conta depois que o próprio aluno entrar numa turma sua.'
    : m === 'ra_in_use' ? 'Este RA já está em uso por outro aluno.'
    : m === 'class_not_found' ? 'Turma não encontrada.'
    : m === 'not_allowed' ? 'Você não tem permissão para isso.'
    : 'Não foi possível concluir. Tente novamente.';
};

/** Baixa um JSON (portabilidade dos dados). */
export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
