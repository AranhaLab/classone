/**
 * Conta de aluno = RA + senha (sem e-mail).
 * Professores entram com e-mail; o servidor aceita os dois no mesmo login.
 */

/** RA em maiúsculas, só letras, números, ponto, hífen e sublinhado. */
export const normalizeRa = (value: string) => value.toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 20);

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
  const quiz = text.match(/\/q\/([A-Za-z0-9]{6}(?:-\d)?)(\?equipe=\d+)?/);
  if (quiz) return `/q/${quiz[1].toUpperCase()}${quiz[2] || ''}`;
  // Código de equipe digitado/lido puro (ABC123-2)
  const teamCode = text.trim().toUpperCase().match(/^([A-Z0-9]{6}-\d)$/);
  if (teamCode) return `/q/${teamCode[1]}`;
  const code = codeFromScan(text);
  return code ? `/entrar/${code}` : null;
}
