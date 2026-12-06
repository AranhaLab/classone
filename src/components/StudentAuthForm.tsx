import { FormEvent, ReactNode, useState } from 'react';
import { Eye, EyeOff, Loader2, LogIn, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { normalizeRa } from '@/lib/studentAuth';
import { LegalLink, TermsCheckbox } from '@/components/LegalDialog';

export type StudentAuthMode = 'signup' | 'login';

interface Props {
  initialMode?: StudentAuthMode;
  /** Bloco exibido abaixo do título (ex.: dados da turma). */
  header?: ReactNode;
  /** Chamado depois de entrar logado. */
  onAuthenticated: () => void;
}

const MIN_PASSWORD = 6;

/** Cadastro (nome completo, RA, senha e confirmação) ou login (RA e senha) do aluno. */
const StudentAuthForm = ({ initialMode = 'signup', header, onAuthenticated }: Props) => {
  const { signIn, signUpStudent } = useAuth();
  const [mode, setMode] = useState<StudentAuthMode>(initialMode);
  const [name, setName] = useState('');
  const [ra, setRa] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signup = mode === 'signup';
  const mismatch = signup && confirm.length > 0 && confirm !== password;
  const canSubmit =
    !busy && ra.length >= 3 && password.length >= MIN_PASSWORD &&
    (!signup || (name.trim().split(/\s+/).length >= 2 && confirm === password && accepted));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      if (signup) {
        await signUpStudent(name, ra, password);
      } else {
        await signIn(ra, password);
      }
      onAuthenticated();
    } catch (err: any) {
      const msg: string = err?.message || '';
      setError(
        msg === 'invalid_credentials' ? 'RA ou senha incorretos.'
          : msg === 'user_already_exists' ? 'Este RA já tem conta. Entre com sua senha.'
          : msg === 'weak_password' ? `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`
          : 'Não foi possível continuar. Tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(signup ? 'login' : 'signup');
    setError(null);
    setConfirm('');
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-2xl font-bold">{signup ? 'Criar conta de aluno' : 'Entrar como aluno'}</h1>
        <p className="text-sm text-muted-foreground">
          {signup ? 'Depois é só entrar com RA e senha, sem QR Code.' : 'Use seu RA e a senha que você criou.'}
        </p>
      </div>
      {header}

      {signup && (
        <div className="space-y-2">
          <Label htmlFor="st-name">Nome completo</Label>
          <Input id="st-name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Como aparece na lista de chamada" className="h-11 bg-background" />
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="st-ra">RA</Label>
        <Input
          id="st-ra"
          autoComplete="username"
          autoCapitalize="characters"
          value={ra}
          onChange={e => setRa(normalizeRa(e.target.value))}
          placeholder="Seu registro de aluno"
          className="h-11 bg-background font-mono tracking-wider"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="st-pass">Senha</Label>
        <div className="relative">
          <Input
            id="st-pass"
            type={showPassword ? 'text' : 'password'}
            autoComplete={signup ? 'new-password' : 'current-password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={signup ? `Mínimo ${MIN_PASSWORD} caracteres` : '••••••••'}
            className="h-11 bg-background pr-11"
          />
          <button
            type="button"
            onClick={() => setShowPassword(v => !v)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {signup && (
        <div className="space-y-2">
          <Label htmlFor="st-confirm">Confirmar senha</Label>
          <div className="relative">
            <Input
              id="st-confirm"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="Repita a senha"
              aria-invalid={mismatch}
              className={`h-11 bg-background pr-11 ${mismatch ? 'border-danger' : ''}`}
            />
            <button
              type="button"
              onClick={() => setShowConfirm(v => !v)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
              aria-label={showConfirm ? 'Ocultar confirmação da senha' : 'Mostrar confirmação da senha'}
            >
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {mismatch && <p className="text-xs text-danger">As senhas não conferem.</p>}
        </div>
      )}

      {signup && <TermsCheckbox checked={accepted} onChange={setAccepted} />}

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <Button type="submit" className="w-full h-11 gap-2" disabled={!canSubmit}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : signup ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
        {signup ? 'Criar conta' : 'Entrar'}
      </Button>
      <button type="button" onClick={switchMode} className="w-full text-center text-sm text-muted-foreground hover:text-primary">
        {signup ? 'Já tenho conta' : 'Ainda não tenho conta'}
      </button>
      {!signup && (
        <p className="text-center text-[11px] text-muted-foreground">
          <LegalLink kind="terms">Termos de Uso</LegalLink> · <LegalLink kind="privacy">Privacidade</LegalLink>
        </p>
      )}
    </form>
  );
};

export default StudentAuthForm;
