import { api } from '@/lib/api';

/** Tipos de instituição. "independente" = professor avulso, sem instituição. */
export type InstitutionKind = 'faculdade' | 'universidade' | 'escola' | 'colegio' | 'curso' | 'outro' | 'independente';

export const KIND_LABEL: Record<InstitutionKind, string> = {
  faculdade: 'Faculdade',
  universidade: 'Universidade',
  escola: 'Escola',
  colegio: 'Colégio',
  curso: 'Curso livre / técnico',
  outro: 'Outro',
  independente: 'Professor independente',
};

/** Tipos que a pessoa escolhe ao cadastrar uma instituição. */
export const SIGNUP_KINDS: InstitutionKind[] = ['faculdade', 'universidade', 'colegio', 'escola', 'curso', 'outro'];

export type Segment = 'superior' | 'basico' | 'outro';
export const segmentOf = (kind?: string | null): Segment =>
  kind === 'faculdade' || kind === 'universidade' ? 'superior' : kind === 'escola' || kind === 'colegio' ? 'basico' : 'outro';

/** Rótulos que mudam entre ensino superior e escola. */
export const termsFor = (kind?: string | null) => {
  const seg = segmentOf(kind);
  return {
    segment: seg === 'superior' ? 'Curso' : seg === 'basico' ? 'Série / ano' : 'Grupo',
    segmentPlaceholder: seg === 'superior' ? 'Ex.: Sistemas de Informação' : seg === 'basico' ? 'Ex.: 7º ano' : 'Ex.: Turma A',
    subject: seg === 'basico' ? 'Componente / matéria' : 'Disciplina',
    student: seg === 'basico' ? 'Estudante' : 'Acadêmico',
  };
};

export type StaffRole = 'owner' | 'admin' | 'diretor' | 'vice_diretor' | 'coordenador' | 'pedagogo' | 'secretaria' | 'monitor' | 'member';

export const ROLE_LABEL: Record<StaffRole, string> = {
  owner: 'Super admin',
  admin: 'Gestor geral',
  diretor: 'Diretor(a)',
  vice_diretor: 'Vice-diretor(a)',
  coordenador: 'Coordenador(a)',
  pedagogo: 'Pedagogo(a)',
  secretaria: 'Secretaria',
  monitor: 'Monitor(a)',
  member: 'Professor(a)',
};

export const ROLE_HELP: Record<StaffRole, string> = {
  owner: 'Criou a instituição. Acesso total.',
  admin: 'Acesso total à gestão: equipe, turmas, horários e painel.',
  diretor: 'Gestão da equipe, turmas, horários e painel.',
  vice_diretor: 'Gestão da equipe, turmas, horários e painel.',
  coordenador: 'Cadastra professores, turmas e horários; vê o painel.',
  pedagogo: 'Acompanha o painel (notas e presença).',
  secretaria: 'Cadastros de equipe, turmas e horários.',
  monitor: 'Acompanha a presença dos alunos.',
  member: 'Dá aula: turmas, atividades, quizzes, notas e chamada.',
};

/** Cargos que cada tipo de instituição oferece no cadastro da equipe. */
export const rolesFor = (kind?: string | null): StaffRole[] => {
  const seg = segmentOf(kind);
  if (seg === 'basico') return ['member', 'coordenador', 'pedagogo', 'diretor', 'vice_diretor', 'secretaria', 'monitor', 'admin'];
  if (seg === 'superior') return ['member', 'coordenador', 'diretor', 'secretaria', 'monitor', 'admin'];
  return ['member', 'coordenador', 'secretaria', 'admin'];
};

const MANAGE_STAFF: string[] = ['owner', 'admin', 'diretor', 'vice_diretor', 'coordenador', 'secretaria'];
export const canManageStaff = (role?: string | null) => !!role && MANAGE_STAFF.includes(role);
export const canViewOverview = (role?: string | null) => canManageStaff(role) || role === 'pedagogo';
export const canEditInstitution = (role?: string | null) => role === 'owner' || role === 'admin';

/** Área do conhecimento da turma. Tecnologia libera questões de código e banco de dados. */
export const AREA_LABEL: Record<string, string> = {
  tecnologia: 'Tecnologia', exatas: 'Ciências exatas', engenharias: 'Engenharias', humanas: 'Ciências humanas', linguagens: 'Linguagens e letras',
  natureza: 'Ciências da natureza', saude: 'Saúde', negocios: 'Negócios e gestão', direito: 'Direito', educacao: 'Educação', artes: 'Artes e design', outra: 'Outra',
};
export const isTech = (area?: string | null) => area === 'tecnologia';

export const SHIFT_LABEL: Record<string, string> = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite', integral: 'Integral' };
export const WEEKDAYS = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const WEEKDAY_SHORT = ['', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export const formatHours = (h: number | string | null | undefined) => {
  if (h === null || h === undefined || h === '') return '—';
  const n = Number(h);
  const hh = Math.floor(n);
  const mm = Math.round((n - hh) * 60);
  return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`;
};

export interface StaffMember {
  id: string;
  full_name: string;
  email: string | null;
  role: StaffRole;
  weekly_hours: string | null;
  teaches: boolean;
  scheduled_hours: number;
  classes: number;
  /** Só contas criadas por esta instituição (contas vinculadas são da própria pessoa). */
  can_reset_password: boolean;
}

export interface ScheduleSlot {
  id: string;
  tenant_id: string;
  class_id: string | null;
  teacher_id: string | null;
  weekday: number;
  starts_at: string;
  ends_at: string;
  room: string | null;
  label: string | null;
  teacher_name?: string | null;
  class_name?: string | null;
  subject?: string | null;
}

export interface Overview {
  totals: { teachers: number; staff: number; students: number; classes: number; activities: number; grade_avg: number | null; attendance: number | null; scheduled_hours: number };
  classes: { id: string; name: string; subject: string | null; segment: string | null; shift: string | null; teacher_name: string | null; students: number; activities: number; grade_avg: number | null; attendance: number | null; lessons: number; weekly_hours: number }[];
}

const q = (params: Record<string, string | undefined | null>) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v && s.set(k, v));
  return `?${s}`;
};

export const fetchStaff = (tenantId: string) => api.get<StaffMember[]>(`/admin/staff${q({ tenant_id: tenantId })}`);
export const addStaff = (tenantId: string, input: { full_name: string; email: string; role: StaffRole; weekly_hours: string; teaches: boolean }) =>
  api.post<{ id: string; temp_password: string | null; invited: boolean }>('/admin/staff', { tenant_id: tenantId, ...input });
export const updateStaff = (tenantId: string, userId: string, patch: Partial<{ role: StaffRole; weekly_hours: string | null; teaches: boolean }>) =>
  api.patch(`/admin/staff/${userId}`, { tenant_id: tenantId, ...patch });
export const removeStaff = (tenantId: string, userId: string) => api.del(`/admin/staff/${userId}${q({ tenant_id: tenantId })}`);
export const resetStaffPassword = (tenantId: string, userId: string) =>
  api.post<{ temp_password: string }>(`/admin/staff/${userId}/password`, { tenant_id: tenantId });

export interface TeacherFound { id: string; full_name: string; email: string; invited: boolean }
export interface SentInvite { id: string; full_name: string; role: StaffRole; created_at: string }
export interface ReceivedInvite { id: string; role: StaffRole; institution: string; kind: string; logo: string | null; weekly_hours: string | null }
export const searchTeachers = (tenantId: string, text: string) => api.get<TeacherFound[]>(`/admin/teachers${q({ tenant_id: tenantId, q: text })}`);
export const fetchInvites = (tenantId: string) => api.get<SentInvite[]>(`/admin/invites${q({ tenant_id: tenantId })}`);
export const inviteTeacher = (tenantId: string, userId: string, input: { role: StaffRole; weekly_hours: string; teaches: boolean }) =>
  api.post('/admin/invites', { tenant_id: tenantId, user_id: userId, ...input });
export const cancelInvite = (tenantId: string, id: string) => api.del(`/admin/invites/${id}${q({ tenant_id: tenantId })}`);
export const fetchMyInvites = () => api.get<ReceivedInvite[]>('/me/invites');
export const answerInvite = (id: string, accept: boolean) => api.post(`/me/invites/${id}`, { accept });
export const leaveInstitution = (tenantId: string) => api.post('/me/leave', { tenant_id: tenantId });
export const setDiscoverable = (discoverable: boolean) => api.patch('/me/discoverable', { discoverable });
export const saveLogo = (tenantId: string, logo: string | null) => api.put(`/tenants/${tenantId}/logo`, { logo });

export const fetchSchedule = (tenantId: string, filter: { teacherId?: string; classId?: string } = {}) =>
  api.get<ScheduleSlot[]>(`/schedule${q({ tenant_id: tenantId, teacher_id: filter.teacherId, class_id: filter.classId })}`);
export const saveSlot = (tenantId: string, slot: Partial<ScheduleSlot>) =>
  slot.id ? api.patch(`/schedule/${slot.id}`, { ...slot, tenant_id: tenantId }) : api.post('/schedule', { ...slot, tenant_id: tenantId });
export const deleteSlot = (tenantId: string, id: string) => api.del(`/schedule/${id}${q({ tenant_id: tenantId })}`);

export const fetchOverview = (tenantId: string) => api.get<Overview>(`/admin/overview${q({ tenant_id: tenantId })}`);
export const fetchPlatformTenants = () => api.get<any[]>('/platform/tenants');

export const INSTITUTION_ERRORS: Record<string, string> = {
  teacher_conflict: 'O professor já tem aula nesse horário.',
  class_conflict: 'A turma já tem aula nesse horário.',
  room_conflict: 'A sala já está ocupada nesse horário.',
  invalid_time: 'Horário inválido: o fim precisa ser depois do início.',
  already_member: 'Essa pessoa já faz parte da instituição.',
  already_invited: 'Essa pessoa já tem um convite pendente.',
  belongs_to_institution: 'Essa conta foi criada por outra instituição e pertence só a ela.',
  invalid_logo: 'Use uma imagem PNG, JPG ou WebP.',
  email_is_student: 'Esse e-mail é de uma conta de aluno.',
  invalid_email: 'E-mail inválido.',
  user_already_exists: 'Já existe uma conta com esse e-mail. Entre pelo login.',
  weak_password: 'A senha precisa ter pelo menos 8 caracteres.',
  terms_required: 'É preciso aceitar os Termos e a Política de Privacidade.',
  institution_required: 'Informe o nome da instituição.',
  name_required: 'Informe o nome completo.',
  account_not_ours: 'Essa conta é da própria pessoa; só ela pode trocar a senha.',
  own_role: 'Você não pode mudar o próprio cargo.',
  invalid_teacher: 'Esse professor não faz parte da instituição.',
  cannot_remove: 'Não é possível remover essa pessoa.',
  not_allowed: 'Seu cargo não permite essa ação.',
  owner_role_fixed: 'O cargo do super admin não pode ser alterado.',
};
export const institutionError = (err: unknown, fallback: string) =>
  INSTITUTION_ERRORS[(err as any)?.message] || fallback;
