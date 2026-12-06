import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, LogOut, RotateCcw, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ClassOneLogo from '@/components/ClassOneLogo';
import QrScanDialog from '@/components/QrScanDialog';
import StudentAuthForm from '@/components/StudentAuthForm';
import { useAuth } from '@/context/AuthContext';
import { ClassPreview, friendlyError, getClassByCode, joinClass } from '@/lib/classService';
import { normalizeRa } from '@/lib/studentAuth';
import { getQuizByCode } from '@/lib/liveQuizService';

/**
 * Entrada na turma pelo QR Code ou código.
 * - Sem login: cadastro (nome, RA, senha) ou login (RA, senha) e já entra na turma.
 * - Aluno logado: entra direto, usando o nome e o RA do cadastro.
 */
const JoinClassPage = () => {
  const { code: codeParam = '' } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { session, user, role, studentRa, loading: authLoading, signOut, refreshMemberships } = useAuth();

  const [code, setCode] = useState(codeParam.toUpperCase());
  const [preview, setPreview] = useState<ClassPreview | null>(null);
  const [checking, setChecking] = useState(Boolean(codeParam));
  const [codeError, setCodeError] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(search.get('ler') === '1');

  // Só para contas antigas, sem RA no cadastro.
  const [name, setName] = useState('');
  const [ra, setRa] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);
  const triedAuto = useRef(false);

  const lookup = async (value: string) => {
    setChecking(true);
    setCodeError(null);
    try {
      // Código de equipe do quiz (ABC123-2) vai direto para o quiz.
      if (/^[A-Z0-9]{6}-\d$/.test(value)) {
        navigate(`/q/${value}`);
        return;
      }
      const found = await getClassByCode(value);
      setPreview(found);
      if (!found) {
        // Pode ser o código de um quiz ao vivo.
        const quiz = await getQuizByCode(value).catch(() => null);
        if (quiz) {
          navigate(`/q/${value}`);
          return;
        }
        setCodeError('Código não encontrado. Confira com o professor.');
      }
      else if (value !== codeParam) navigate(`/entrar/${value}`, { replace: true });
    } catch (err) {
      setCodeError(friendlyError(err, 'Não foi possível buscar a turma.'));
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    triedAuto.current = false;
    setJoined(false);
    setError(null);
    if (codeParam) {
      setCode(codeParam.toUpperCase());
      lookup(codeParam.toUpperCase());
    } else {
      setPreview(null);
    }
  }, [codeParam]);

  useEffect(() => {
    if (!name && user?.full_name) setName(user.full_name);
  }, [user?.id]);

  const effectiveRa = studentRa || ra;

  const doJoin = async () => {
    if (!preview || !effectiveRa) return;
    setBusy(true);
    setError(null);
    try {
      await joinClass(code, name.trim() || undefined, effectiveRa);
      await refreshMemberships();
      setJoined(true);
      setTimeout(() => navigate('/aluno', { replace: true }), 1200);
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível entrar na turma.'));
    } finally {
      setBusy(false);
    }
  };

  // Aluno logado com RA no cadastro: entra direto, sem clique.
  useEffect(() => {
    if (preview && session && !authLoading && role !== 'teacher' && studentRa && !triedAuto.current) {
      triedAuto.current = true;
      doJoin();
    }
  }, [preview, session, authLoading, role, studentRa]);

  const shell = (content: React.ReactNode) => (
    <div className="min-h-screen bg-background bg-grid-pattern flex flex-col items-center justify-center px-5 py-10">
      <ClassOneLogo size="lg" showTagline className="mb-8" />
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-7 shadow-xl shadow-[#313841]/10">
        {content}
      </div>
      {session && role === 'student' && (
        <Link to="/aluno" className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="w-4 h-4" /> Voltar para minhas turmas
        </Link>
      )}
      {!session && (
        <Link to="/login" className="mt-6 text-sm text-muted-foreground hover:text-primary">
          Sou professor
        </Link>
      )}
    </div>
  );

  const scanner = (
    <QrScanDialog
      open={scanOpen}
      onOpenChange={setScanOpen}
      onPath={p => { setScanOpen(false); navigate(p); }}
    />
  );

  // 1. Sem código ou código inválido
  if (!preview) {
    return (
      <>
        {shell(
          <form
            onSubmit={e => { e.preventDefault(); if (code.trim()) lookup(code.trim().toUpperCase()); }}
            className="space-y-5"
          >
            <div>
              <h1 className="text-2xl font-bold mb-1">Entrar na turma</h1>
              <p className="text-sm text-muted-foreground">Leia o QR Code ou digite o código que o professor mostrou.</p>
            </div>
            <Button type="button" variant="outline" className="w-full h-12 gap-2" onClick={() => setScanOpen(true)}>
              <ScanLine className="w-5 h-5" /> Ler QR Code
            </Button>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> ou digite o código <span className="h-px flex-1 bg-border" />
            </div>
            <Input
              value={code}
              onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8))}
              placeholder="ABC123"
              aria-label="Código da turma"
              className="h-14 bg-background text-center font-mono text-2xl tracking-[0.4em]"
            />
            {codeError && <p className="text-sm text-danger">{codeError}</p>}
            <Button type="submit" className="w-full h-11 gap-2" disabled={checking || code.length < 6}>
              {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />} Continuar
            </Button>
          </form>,
        )}
        {scanner}
      </>
    );
  }

  const classHeader = (
    <div className="rounded-xl bg-secondary/60 p-4">
      <p className="text-xs text-muted-foreground">{preview.tenant_name}</p>
      <p className="font-display text-lg font-bold">{preview.subject || preview.class_name}</p>
      {preview.subject && <p className="text-sm text-muted-foreground">Turma {preview.class_name}</p>}
    </div>
  );

  if (joined) {
    return shell(
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <CheckCircle2 className="w-12 h-12 text-success" />
        <p className="font-display text-xl font-bold">Você está na turma!</p>
        <p className="text-sm text-muted-foreground">{preview.subject || preview.class_name} · já na lista de chamada.</p>
      </div>,
    );
  }

  if (authLoading) {
    return shell(<div className="flex justify-center py-10"><Loader2 className="w-7 h-7 text-primary animate-spin" /></div>);
  }

  // 2. Sem login: cadastro ou login do aluno, depois entra sozinho na turma
  if (!session) {
    return shell(
      <StudentAuthForm header={classHeader} onAuthenticated={() => { triedAuto.current = false; }} />,
    );
  }

  // 3. Professor logado
  if (role === 'teacher') {
    return shell(
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Entrar na turma</h1>
        {classHeader}
        <p className="text-sm text-muted-foreground">
          Você está conectado como professor (<span className="text-foreground">{user?.email}</span>). Para entrar como aluno, saia primeiro.
        </p>
        <Button variant="outline" className="w-full gap-2" onClick={() => signOut()}>
          <LogOut className="w-4 h-4" /> Sair
        </Button>
      </div>,
    );
  }

  // 4. Aluno logado
  return shell(
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Entrar na turma</h1>
      {classHeader}
      {studentRa ? (
        <p className="text-sm text-muted-foreground">
          {busy ? 'Entrando na turma…' : 'Entrando como'} <span className="text-foreground">{name || user?.email}</span> · RA{' '}
          <span className="font-mono text-foreground">{studentRa}</span>
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="join-name">Nome completo</Label>
            <Input id="join-name" value={name} onChange={e => setName(e.target.value)} className="h-11 bg-background" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="join-ra">RA</Label>
            <Input id="join-ra" value={ra} onChange={e => setRa(normalizeRa(e.target.value))} className="h-11 bg-background font-mono tracking-wider" />
          </div>
        </>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {(!studentRa || error) && (
        <Button className="w-full h-11 gap-2" onClick={doJoin} disabled={busy || !effectiveRa || !name.trim()}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : error ? <RotateCcw className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {error ? 'Tentar de novo' : 'Entrar na turma'}
        </Button>
      )}
      {busy && studentRa && <div className="flex justify-center"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>}
      <Button variant="ghost" className="w-full text-muted-foreground hover:bg-secondary" onClick={() => signOut()}>
        Não sou eu
      </Button>
    </div>,
  );
};

export default JoinClassPage;
