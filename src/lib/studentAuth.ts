/**
 * Conta de aluno = RA + senha.
 *
 * O Supabase Auth exige e-mail, então o RA vira um e-mail técnico
 * (`<ra>@<domínio>`), que nunca recebe mensagens. Para funcionar, a
 * confirmação de e-mail precisa estar desligada no Auth do servidor
 * (GOTRUE_MAILER_AUTOCONFIRM=true / "Confirm email" desativado).
 * Professores continuam entrando com e-mail de verdade.
 */
export const STUDENT_EMAIL_DOMAIN: string =
  (import.meta.env.VITE_STUDENT_EMAIL_DOMAIN as string | undefined) || 'aluno.classone.app';

/** RA em maiúsculas, só letras, números, ponto, hífen e sublinhado. */
export const normalizeRa = (value: string) => value.toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 20);

export const raToEmail = (ra: string) => `${normalizeRa(ra).toLowerCase()}@${STUDENT_EMAIL_DOMAIN}`;

export const isStudentEmail = (email?: string | null) => Boolean(email?.toLowerCase().endsWith(`@${STUDENT_EMAIL_DOMAIN}`));

export const raFromEmail = (email?: string | null) =>
  isStudentEmail(email) ? email!.split('@')[0].toUpperCase() : null;

/** Login aceita e-mail (professor) ou RA (aluno). */
export const loginToEmail = (login: string) => (login.includes('@') ? login.trim() : raToEmail(login));

/** Extrai o código da turma de um QR Code (URL .../entrar/ABC123) ou do texto puro. */
export function codeFromScan(text: string): string | null {
  const fromUrl = text.match(/\/entrar\/([A-Za-z0-9]{6})(?:[/?#]|$)/);
  if (fromUrl) return fromUrl[1].toUpperCase();
  const plain = text.trim().toUpperCase();
  return /^[A-Z0-9]{6}$/.test(plain) ? plain : null;
}

/** Tela de login/cadastro do aluno (é o que o QR Code de acesso abre). */
export const studentAccessUrl = () => `${window.location.origin}/aluno/login`;

/** Para onde ir a partir de um QR Code lido no app: turma (/entrar), quiz ao vivo (/q) ou acesso do aluno. */
export function pathFromScan(text: string): string | null {
  if (/\/aluno\/login(?:[/?#]|$)/.test(text)) return '/aluno';
  const quiz = text.match(/\/q\/([A-Za-z0-9]{6})(\?equipe=\d+)?/);
  if (quiz) return `/q/${quiz[1].toUpperCase()}${quiz[2] || ''}`;
  const code = codeFromScan(text);
  return code ? `/entrar/${code}` : null;
}
