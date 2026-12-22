import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, ChevronRight, Eye, EyeOff, GraduationCap, Loader2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ClassOneLogo from '@/components/ClassOneLogo';
import { TermsCheckbox } from '@/components/LegalDialog';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { InstitutionKind, KIND_LABEL, SIGNUP_KINDS, institutionError } from '@/lib/institution';

const Shell = ({ children, wide }: { children: React.ReactNode; wide?: boolean }) => (
  <div className="min-h-screen bg-background bg-grid-pattern flex flex-col items-center justify-center px-5 py-10">
    <ClassOneLogo size="lg" showTagline className="mb-8" />
    <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-md'}`}>{children}</div>
    <Link to="/login" className="mt-6 text-sm text-muted-foreground hover:text-primary">Já tenho conta · Entrar</Link>
  </div>
);

const OPTIONS = [
  { to: '/cadastro/instituicao', icon: Building2, title: 'Instituição', text: 'Faculdade, universidade, colégio ou escola. Você vira o super admin e cadastra a equipe, as turmas e o quadro de horários.' },
  { to: '/cadastro/professor', icon: UserRound, title: 'Professor', text: 'Use sozinho, sem vínculo com instituição. Crie suas turmas, atividades e quizzes na hora.' },
  { to: '/cadastro/aluno', icon: GraduationCap, title: 'Aluno', text: 'Crie sua conta com RA e senha e entre nas turmas pelo QR Code ou código.' },
];

/** /cadastro: escolha do tipo de conta. */
export const SignupChoicePage = () => (
  <Shell wide>
    <h1 className="mb-1 text-center text-2xl font-bold">Criar conta</h1>
    <p className="mb-6 text-center text-sm text-muted-foreground">Escolha como você vai usar o Class One.</p>
    <div className="grid gap-4 md:grid-cols-3">
      {OPTIONS.map(o => (
        <Link key={o.to} to={o.to} className="group flex flex-col rounded-2xl border border-border bg-card p-5 transition-transform hover:-translate-y-0.5 hover:border-primary">
          <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-primary text-[#313841]"><o.icon className="h-5 w-5" /></span>
          <span className="font-display text-lg font-bold">{o.title}</span>
          <span className="mt-1 flex-1 text-sm text-muted-foreground">{o.text}</span>
          <span className="mt-4 flex items-center gap-1 text-sm font-semibold text-primary">Continuar <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
      ))}
    </div>
  </Shell>
);

/** Cadastro de instituição (mode="institution") ou de professor avulso (mode="teacher"). */
export const TeacherSignupPage = ({ mode }: { mode: 'institution' | 'teacher' }) => {
  const navigate = useNavigate();
  const { applyMe } = useAuth();
  const inst = mode === 'institution';
  const [f, setF] = useState({ institution_name: '', kind: 'faculdade' as InstitutionKind, full_name: '', email: '', password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [discoverable, setDiscoverable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));

  const valid = (!inst || f.institution_name.trim()) && f.full_name.trim().split(/\s+/).length >= 2 && f.email.includes('@')
    && f.password.length >= 8 && f.password === f.confirm && accepted;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const me = await api.post(inst ? '/auth/signup-institution' : '/auth/signup-teacher', {
        institution_name: f.institution_name, kind: f.kind, full_name: f.full_name, email: f.email, password: f.password, accept_terms: true, discoverable,
      });
      applyMe(me);
      navigate(inst ? '/instituicao' : '/turmas', { replace: true });
    } catch (err) {
      setError(institutionError(err, 'Não foi possível criar a conta.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-7 shadow-xl shadow-[#313841]/10" noValidate>
        <Link to="/cadastro" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"><ArrowLeft className="h-3.5 w-3.5" /> Tipo de conta</Link>
        <div>
          <p className="mb-1 font-display text-xs font-semibold uppercase tracking-wider text-primary">{inst ? 'Cadastro de instituição' : 'Professor independente'}</p>
          <h2 className="text-2xl font-bold">{inst ? 'Sua instituição' : 'Sua conta de professor'}</h2>
          <p className="text-sm text-muted-foreground">
            {inst ? 'Quem cadastra vira o super admin: depois cadastra coordenação, professores, turmas e horários.' : 'Sem vínculo com instituição. Se uma instituição quiser você na equipe, chega um convite e você decide.'}
          </p>
        </div>
        {inst && (
          <>
            <div className="space-y-2">
              <Label htmlFor="su-inst">Nome da instituição</Label>
              <Input id="su-inst" value={f.institution_name} onChange={set('institution_name')} placeholder="Ex.: Colégio Estadual Terra Boa" className="h-11 bg-background/60" />
            </div>
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={f.kind} onValueChange={v => setF(x => ({ ...x, kind: v as InstitutionKind }))}>
                <SelectTrigger className="h-11 bg-background/60"><SelectValue /></SelectTrigger>
                <SelectContent>{SIGNUP_KINDS.map(k => <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </>
        )}
        <div className="space-y-2">
          <Label htmlFor="su-name">{inst ? 'Seu nome completo (responsável)' : 'Nome completo'}</Label>
          <Input id="su-name" value={f.full_name} onChange={set('full_name')} autoComplete="name" className="h-11 bg-background/60" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="su-email">E-mail</Label>
          <Input id="su-email" type="email" autoCapitalize="none" autoComplete="email" value={f.email} onChange={set('email')} className="h-11 bg-background/60" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="su-pass">Senha</Label>
            <Input id="su-pass" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.password} onChange={set('password')} className="h-11 bg-background/60" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="su-conf">Confirmar</Label>
            <div className="relative">
              <Input id="su-conf" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.confirm} onChange={set('confirm')} className="h-11 bg-background/60 pr-10" />
              <button type="button" onClick={() => setShow(v => !v)} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Mínimo de 8 caracteres.{f.confirm && f.password !== f.confirm ? ' As senhas não conferem.' : ''}
        </p>
        {!inst && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={discoverable} onChange={e => setDiscoverable(e.target.checked)} className="mt-1 h-4 w-4 accent-[#ea9216]" />
            <span>Quero que instituições me encontrem pelo nome para me convidar. <span className="text-muted-foreground">Dá para mudar em Configurações.</span></span>
          </label>
        )}
        <TermsCheckbox checked={accepted} onChange={setAccepted} />
        {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <Button type="submit" className="h-11 w-full font-display font-semibold" disabled={!valid || busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Criar conta
        </Button>
      </form>
    </Shell>
  );
};
