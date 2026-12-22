import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Clock, Loader2, Lock, Maximize, Send, ShieldAlert, WifiOff } from 'lucide-react';
import ActivityHeaderBrand from '@/components/ActivityHeaderBrand';
import StudentQuestion, { isAnswered } from '@/components/StudentQuestion';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { completeOutputs } from '@/lib/lab';
import { Answers, ExamEvent, ExamPing, StudentActivityPayload, friendlyError, getStudentActivity, pingExam, startExam, submitActivity } from '@/lib/classService';

/** start = instruções; running = fazendo; out = saiu da tela (coberta até voltar ou o professor liberar). */
type Phase = 'start' | 'running' | 'out';
const PING_MS = 4000;
const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const canFullscreen = () => !!document.documentElement.requestFullscreen;

async function enterFullscreen() {
  if (!canFullscreen()) return false;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Chrome/Edge: Esc deixa de sair com um toque (precisa segurar).
    await (navigator as any).keyboard?.lock?.(['Escape']).catch(() => {});
    return true;
  } catch { return false; }
}

const StudentExamPage = () => {
  const { activityId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [data, setData] = useState<StudentActivityPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhaseState] = useState<Phase>('start');
  const [answers, setAnswers] = useState<Answers>({});
  const [locked, setLocked] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const phaseRef = useRef<Phase>('start');
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const graceUntil = useRef(0);
  const started = useRef(false);
  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };

  const leave = useCallback(() => {
    phaseRef.current = 'start';
    started.current = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    navigate(`/aluno/atividades/${activityId}`, { replace: true });
  }, [activityId, navigate]);

  const onPing = useCallback((p: ExamPing) => {
    setOffline(false);
    if (p.status === 'finished') { leave(); return; }
    setLocked(p.status === 'locked');
    if (p.status === 'locked' && phaseRef.current === 'running') setPhase('out');
    setLeft(p.seconds_left ?? null);
  }, [leave]);

  const ping = useCallback((event: ExamEvent | null = null, withAnswers = true) =>
    pingExam(activityId, withAnswers ? answersRef.current : null, event).then(onPing).catch(err => {
      // Professor voltou a prova para rascunho, tirou o aluno da turma...
      if (err?.status && err.status < 500 && err.status !== 401) leave(); else setOffline(true);
    }), [activityId, onPing, leave]);

  const load = useCallback(async () => {
    const d = await getStudentActivity(activityId);
    setData(d);
    if (d.attempt) setAnswers(d.attempt.answers || {});
    return d;
  }, [activityId]);

  // Abertura. Se já havia começado, a página foi recarregada ou fechada: conta como saída.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    load().then(d => {
      if (!d.activity.exam || d.submission || d.activity.status !== 'open') { navigate(`/aluno/atividades/${activityId}`, { replace: true }); return; }
      if (d.attempt) {
        answersRef.current = d.attempt.answers || {};
        started.current = true;
        setPhase('out');
        if (d.attempt.status === 'locked') { setLocked(true); ping(null, false); } else ping('reload', false);
      }
    }).catch(err => setError(friendlyError(err, 'Prova indisponível.')));
  }, [load, activityId, navigate, ping]);

  // Batimento: guarda o rascunho e recebe liberação ou encerramento do professor.
  useEffect(() => {
    if (phase === 'start') return;
    const t = setInterval(() => ping(null, phaseRef.current === 'running'), PING_MS);
    return () => clearInterval(t);
  }, [phase, ping]);
  useEffect(() => {
    if (left === null) return;
    const t = setTimeout(() => setLeft(l => (l === null ? null : Math.max(0, l - 1))), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const report = useCallback((event: ExamEvent) => {
    if (phaseRef.current !== 'running' || Date.now() < graceUntil.current) return;
    setPhase('out');
    ping(event);
  }, [ping]);

  // Vigias da tela.
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) report('fullscreen'); };
    const onVis = () => { if (document.hidden) report('hidden'); };
    // Clicar na página renderizada (iframe) também tira o foco da janela; hasFocus() continua verdadeiro.
    const onBlur = () => setTimeout(() => { if (!document.hasFocus() && !document.hidden) report('blur'); }, 250);
    const onUnload = (e: BeforeUnloadEvent) => { if (started.current) e.preventDefault(); };
    const onPop = () => { if (started.current) window.history.pushState(null, '', window.location.href); };
    const onMenu = (e: Event) => { if (phaseRef.current === 'running') e.preventDefault(); };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('popstate', onPop);
    document.addEventListener('contextmenu', onMenu);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('contextmenu', onMenu);
    };
  }, [report]);

  // Colar só o que foi copiado aqui dentro.
  const blockPaste = data?.activity.exam_config?.block_paste ?? true;
  useEffect(() => {
    if (!blockPaste) return;
    let inside = '';
    const flat = (t: string) => t.replace(/\s+/g, '');
    const onCopy = () => { inside = flat(window.getSelection()?.toString() ?? ''); };
    const onPaste = (e: ClipboardEvent | DragEvent) => {
      const text = flat((e instanceof ClipboardEvent ? e.clipboardData : e.dataTransfer)?.getData('text/plain') ?? '');
      if (!text || inside.includes(text)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      toast({ title: 'Nesta prova não dá para colar conteúdo de fora.', variant: 'destructive' });
    };
    document.addEventListener('copy', onCopy, true);
    document.addEventListener('cut', onCopy, true);
    document.addEventListener('paste', onPaste, true);
    document.addEventListener('drop', onPaste, true);
    return () => {
      document.removeEventListener('copy', onCopy, true);
      document.removeEventListener('cut', onCopy, true);
      document.removeEventListener('paste', onPaste, true);
      document.removeEventListener('drop', onPaste, true);
    };
  }, [blockPaste, toast]);

  /** Precisa vir de um clique (exigência do navegador para a tela cheia). */
  const begin = async () => {
    setBusy(true);
    const full = await enterFullscreen();
    graceUntil.current = Date.now() + 1000;
    try {
      if (!started.current) {
        await startExam(activityId);
        started.current = true;
        window.history.pushState(null, '', window.location.href);
        await load();
      }
      setPhase('running');
      await ping(full ? null : 'nofullscreen');
    } catch (err) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      toast({ title: friendlyError(err, 'Não foi possível abrir a prova.'), variant: 'destructive' });
    } finally { setBusy(false); }
  };

  const submit = async () => {
    setConfirm(false);
    if (!data) return;
    setBusy(true);
    try {
      await submitActivity(activityId, await completeOutputs(data.questions, answersRef.current) as Answers);
      leave();
    } catch (err) { toast({ title: friendlyError(err, 'Não foi possível entregar.'), variant: 'destructive' }); } finally { setBusy(false); }
  };

  if (error) return <div className="grid min-h-screen place-items-center p-6 text-center"><div className="space-y-4"><p>{error}</p><Button asChild><Link to="/aluno">Voltar</Link></Button></div></div>;
  if (!data) return <div className="grid min-h-screen place-items-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;

  const { activity, questions } = data;
  const cfg = activity.exam_config ?? {};
  const paper = cfg.answer === 'paper';
  const answered = questions.filter(q => isAnswered(q, answers[q.id])).length;

  if (phase === 'start') {
    return (
      <div className="grid min-h-screen place-items-center bg-background bg-grid-pattern p-4">
        <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6">
          <ActivityHeaderBrand institution={data.institution} cls={data.class} />
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Modo prova</p>
          <h1 className="text-2xl font-extrabold">{activity.title}</h1>
          {activity.description && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{activity.description}</p>}
          <ul className="mt-5 list-disc space-y-1.5 pl-5 text-sm">
            <li>{data.question_count} questões{cfg.duration_min ? `, ${cfg.duration_min} minutos. O tempo não para.` : '.'}</li>
            <li>A tela fica cheia até o fim. Trocar de aba, de janela ou sair da tela cheia fica registrado para o professor{cfg.lock_on_exit !== false ? ' e bloqueia a prova até ele liberar' : ''}.</li>
            {paper
              ? <li>Aqui você só testa o código. A resposta que vale é a que você escrever na folha. O professor encerra a prova ao recolher.</li>
              : <li>Para entregar é preciso responder todas as questões. O que você escreve é salvo sozinho.</li>}
            {blockPaste && <li>Não dá para colar conteúdo de fora da prova.</li>}
          </ul>
          <div className="mt-6 flex gap-2">
            <Button asChild variant="ghost"><Link to="/aluno">Agora não</Link></Button>
            <Button className="flex-1 gap-2" disabled={busy} onClick={begin}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Maximize className="h-4 w-4" />} Começar a prova</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen select-none bg-background">
      <header className="surface-dark sticky top-0 z-30 border-b border-border">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
          <p className="min-w-0 flex-1 truncate font-display font-bold">{activity.title}</p>
          {offline && <span className="flex items-center gap-1 text-danger"><WifiOff className="h-4 w-4" /> Sem conexão</span>}
          {!paper && <span className="text-muted-foreground">{answered}/{questions.length} respondidas</span>}
          {left !== null && <span role="timer" className={`flex items-center gap-1 font-mono font-bold ${left < 300 ? 'text-danger' : 'text-primary'}`}><Clock className="h-4 w-4" /> {clock(left)}</span>}
        </div>
      </header>

      {/* Coberta: o conteúdo some da tela enquanto o aluno está fora. */}
      {phase === 'out' ? (
        <div role="alertdialog" aria-label="Você saiu da prova" className="fixed inset-0 z-40 grid place-items-center bg-[#313841] p-6 text-center text-white">
          <div className="max-w-md space-y-4">
            {locked ? <Lock className="mx-auto h-12 w-12 text-primary" /> : <ShieldAlert className="mx-auto h-12 w-12 text-primary" />}
            <h2 className="text-2xl font-bold">{locked ? 'Prova bloqueada' : 'Você saiu da tela da prova'}</h2>
            <p className="text-sm text-white/80">{locked ? 'A saída foi registrada. Chame o professor: assim que ele liberar, o botão para voltar aparece aqui. Suas respostas estão salvas.' : 'Suas respostas estão salvas. Volte para continuar de onde parou.'}</p>
            {locked ? <p className="flex items-center justify-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Aguardando liberação…</p>
              : <Button className="gap-2" disabled={busy} onClick={begin}><Maximize className="h-4 w-4" /> Voltar à prova</Button>}
          </div>
        </div>
      ) : (
        <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
          <div className="rounded-2xl border border-border bg-card p-5">
            <ActivityHeaderBrand institution={data.institution} cls={data.class} />
            {activity.description && <p className="whitespace-pre-line text-sm">{activity.description}</p>}
            {paper && <p className="mt-3 rounded-lg bg-secondary px-3 py-2 text-sm">Teste o código aqui e passe a resposta final para a folha. Só a folha será corrigida.</p>}
          </div>
          {questions.map((q, i) => (
            <StudentQuestion key={q.id} q={q} index={i} answer={answers[q.id]} paper={paper} onAnswer={a => setAnswers(prev => ({ ...prev, [q.id]: a }))} />
          ))}
          {paper ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">Terminou? Entregue a folha ao professor. Ele encerra a prova e a tela é liberada.</p>
          ) : (
            <div className="space-y-2 pb-6">
              <Button className="h-12 w-full gap-2 text-base" disabled={busy || answered < questions.length} onClick={() => setConfirm(true)}>
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />} Entregar prova
              </Button>
              {answered < questions.length && <p className="text-center text-xs text-muted-foreground">Faltam {questions.length - answered} para poder entregar.</p>}
            </div>
          )}
        </main>
      )}

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Entregar a prova?</AlertDialogTitle>
            <AlertDialogDescription>Depois de entregar não dá para mudar as respostas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Revisar</AlertDialogCancel>
            <AlertDialogAction onClick={submit}>Entregar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default StudentExamPage;
