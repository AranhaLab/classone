/** Versão atual dos Termos de Uso e da Política de Privacidade (igual a server/src/auth.ts). */
export const TERMS_VERSION = '2026-12-06';
export const TERMS_UPDATED = '6 de dezembro de 2026';

/** Controlador dos dados e canal do encarregado (LGPD art. 41). Ajuste aqui se mudar. */
export const LEGAL = {
  platform: 'Class One',
  controller: 'Vinicius Aranha (Class One)',
  contactEmail: 'vinicius.aranha314159@gmail.com',
};

export const INSTITUTION_KINDS: Record<string, string> = {
  faculdade: 'Faculdade',
  universidade: 'Universidade',
  escola: 'Escola',
  colegio: 'Colégio',
  curso: 'Curso',
  outro: 'Outro',
};

/** Rótulos das ações da auditoria. */
export const AUDIT_LABELS: Record<string, string> = {
  signup: 'Criou a conta e aceitou os termos',
  login: 'Entrou na plataforma',
  terms_accepted: 'Aceitou os termos',
  profile_updated: 'Alterou o próprio nome',
  password_changed: 'Trocou a própria senha',
  account_deleted: 'Excluiu a conta',
  institution_updated: 'Alterou os dados da instituição',
  student_updated: 'Corrigiu nome/RA do aluno',
  student_password_reset: 'Redefiniu a senha do aluno',
  student_enrolled: 'Colocou o aluno numa turma',
  student_moved: 'Trocou o aluno de turma',
  student_unenrolled: 'Tirou o aluno de uma turma',
  class_deleted: 'Excluiu a turma',
  course_created: 'Cadastrou o curso ou a série',
  course_deleted: 'Excluiu o curso ou a série',
};

export const auditLabel = (action: string) => AUDIT_LABELS[action] ?? action;

/** Detalhe legível de um registro da auditoria. */
export function auditDetail(details: any): string {
  if (!details || typeof details !== 'object') return '';
  if (details.class && details.students !== undefined) return `${details.class} (${details.students} aluno(s))`;
  if (details.from_class) return `${details.from_class} → ${details.class}`;
  if (details.class) return String(details.class);
  if (details.from && details.to) {
    const keys = Object.keys(details.to).filter(k => details.to[k] !== undefined && details.to[k] !== details.from?.[k]);
    return keys.map(k => `${details.from?.[k] ?? '—'} → ${details.to[k]}`).join('; ');
  }
  if (details.terms_version) return `versão ${details.terms_version}`;
  return '';
}
