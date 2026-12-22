import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Building2, ChevronRight, Eye, EyeOff, GraduationCap, Loader2, LogIn, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ClassOneLogo, { ClassOneMark } from '@/components/ClassOneLogo';
import { isInstitutionView } from '@/lib/institution';
import { useAuth } from '@/context/AuthContext';

const highlights = [
  { title: 'Equipes', text: 'Divida a turma e acompanhe o placar ao vivo.' },
  { title: 'Apostas', text: 'Cada rodada vira estratégia: quanto arriscar?' },
  { title: 'Ranking', text: 'Histórico de respostas e vencedor no final.' },
];

/** Login do professor (e-mail e senha). Sem cadastro: o professor é cadastrado pela instituição. */
const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, user, tenant, tenants, tenantsError, loading, role, signIn, signOut, selectTenant } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (!session || loading) return;
    if (role === 'student') navigate(from?.startsWith('/aluno') ? from : '/aluno', { replace: true });
    else if (tenant) navigate(from && !from.startsWith('/aluno') ? from : isInstitutionView(tenant) ? '/instituicao' : '/turmas', { replace: true });
  }, [session, tenant, role, loading, from, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err: any) {
      setError(
        err?.message === 'invalid_credentials'
          ? 'Login ou senha incorretos.'
          : 'Não foi possível entrar agora. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderPanel = () => {
    if (session && loading) {
      return (
        <div className="flex flex-col items-center gap-3 py-10 text-muted-foreground">
          <Loader2 className="w-7 h-7 text-primary animate-spin" />
          <p className="text-sm">Carregando suas instituições…</p>
        </div>
      );
    }

    if (session && !tenant) {
      const empty = tenants.length === 0;
      return (
        <div>
          <h2 className="text-2xl font-bold mb-1">
            {empty ? 'Sem acesso' : 'Escolha a instituição'}
          </h2>
          <p className="text-sm text-muted-foreground mb-6">
            {tenantsError
              ? tenantsError
              : empty
                ? 'Seu usuário ainda não está vinculado a nenhuma instituição. Fale com o gestor ou coordenador da sua instituição.'
                : `Conectado como ${user?.email ?? user?.ra}.`}
          </p>

          {!empty && (
            <div className="space-y-2 mb-6">
              {tenants.map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTenant(t.id)}
                  className="w-full flex items-center gap-3 rounded-xl border border-border bg-secondary/40 px-4 py-3 text-left transition-colors hover:border-primary hover:bg-secondary"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Building2 className="w-4 h-4" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold truncate">{t.name}</span>
                    <span className="block text-xs text-muted-foreground">{t.slug}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}

          <Button variant="outline" className="w-full gap-2" onClick={() => signOut()}>
            <LogOut className="w-4 h-4" /> Sair
          </Button>
        </div>
      );
    }

    return (
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div>
          <p className="mb-1 font-display text-xs font-semibold uppercase tracking-wider text-primary">Área do professor</p>
          <h2 className="text-2xl font-bold mb-1">Entrar</h2>
          <p className="text-sm text-muted-foreground">Professor, coordenação ou gestão da instituição.</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="voce@escola.com.br"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="h-11 bg-background/60"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Senha</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="h-11 bg-background/60 pr-11"
              required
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

        {error && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <Button
          type="submit"
          className="w-full h-11 gap-2 font-display font-semibold"
          disabled={submitting || !email.trim() || !password}
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
          Entrar
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          Ainda não tem conta? <Link to="/cadastro" className="font-semibold text-primary hover:underline">Cadastre a instituição ou crie conta de professor</Link>.
        </p>

        <div className="border-t border-border pt-5">
          <Button asChild variant="outline" className="w-full gap-2 text-xs">
            <Link to="/aluno/login"><GraduationCap className="w-4 h-4" /> Sou aluno</Link>
          </Button>
        </div>
      </form>
    );
  };

  return (
    <div className="min-h-screen bg-background bg-grid-pattern flex">
      {/* Painel da marca */}
      <aside className="relative hidden lg:flex w-1/2 flex-col justify-between overflow-hidden bg-[#313841] text-[#eeeeee] p-12">
        <ClassOneLogo size="md" inverted />

        <div className="relative z-10 max-w-md">
          <h1 className="text-4xl xl:text-5xl font-extrabold leading-tight mb-4">
            Aprender vira <span className="text-primary">jogo.</span>
          </h1>
          <p className="text-[#eeeeee]/70 mb-10">
            Afirmações de verdadeiro ou falso, apostas por equipe e ranking em tempo real para transformar a aula numa competição saudável.
          </p>
          <ul className="space-y-4">
            {highlights.map((h, i) => (
              <li key={h.title} className="flex gap-4">
                <span className="font-display text-2xl font-extrabold text-primary/90 w-8">0{i + 1}</span>
                <div>
                  <p className="font-display font-semibold">{h.title}</p>
                  <p className="text-sm text-[#eeeeee]/70">{h.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-[#eeeeee]/60">
          powered by <span className="font-semibold text-[#eeeeee]">Vinicius Aranha</span>
        </p>

        <ClassOneMark className="pointer-events-none absolute -right-24 -bottom-24 w-96 h-96 opacity-[0.08] rotate-12" />
      </aside>

      {/* Formulário */}
      <main className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex justify-center mb-8">
            <ClassOneLogo size="lg" showTagline />
          </div>
          <div className="rounded-2xl border border-border bg-card p-7 shadow-xl shadow-[#313841]/10 backdrop-blur">
            {renderPanel()}
          </div>
        </div>
      </main>
    </div>
  );
};

export default LoginPage;
