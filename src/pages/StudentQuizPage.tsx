import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, Loader2, LogOut, Trophy, X, XCircle } from 'lucide-react';
import ClassOneLogo from '@/components/ClassOneLogo';
import StudentAuthForm from '@/components/StudentAuthForm';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { formatGrade, gradeTone } from '@/lib/grades';
import {
  QuizPreview, StudentQuizState, getQuizByCode, getQuizState, joinQuizSession, quizErrorMessage, sendQuizAnswer, usePolling, parseQuizCode, fetchQuizLeaderboard, SpeedRankRow } from '@/lib/liveQuizService';
import SpeedRanking, { SpeedRules } from '@/components/SpeedRanking';
import { getTeamStyle } from '@/lib/teamStyles';

/**
 * Tela do aluno no quiz ao vivo (/q/:code).
 * Por equipe: entra na equipe do QR Code e acompanha pelo telão (o impostor é segredo do professor).
 * Individual: só os botões de resposta; a pergunta aparece no telão do professor.
 */
const StudentQuizView = () => {
  const { code: rawCode = '' } = useParams();
  const [search] = useSearchParams();
  // Código da equipe (ABC123-2) ou link antigo com ?equipe=2
  const parsed = parseQuizCode(rawCode);
  const code = parsed.code;
  const teamParam = parsed.teamIdx !== null ? String(parsed.teamIdx + 1) : search.get('equipe');
  const { session: auth, role, loading: authLoading, signOut } = useAuth();

  const [preview, setPreview] = useState<QuizPreview | null | undefined>(undefined);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [state, setState] = useState<StudentQuizState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [sending, setSending] = useState(false);
  const [localLeft, setLocalLeft] = useState(0);
  const tried = useRef(false);
  const [board, setBoard] = useState<SpeedRankRow[]>([]);
  const boardKey = useRef('');

  useEffect(() => {
    getQuizByCode(code).then(setPreview).catch(() => setPreview(null));
  }, [code]);

  const join = async (teamIdx: number | null) => {
    setJoining(true);
    setError(null);
    try {
      setSessionId(await joinQuizSession(code, teamIdx));
    } catch (err) {
      setError(quizErrorMessage(err, 'Não foi possível entrar no quiz.'));
    } finally {
      setJoining(false);
    }
  };

  // Logado como aluno: entra sozinho (equipe do QR Code, se houver)
  useEffect(() => {
    if (!preview || !auth || authLoading || role === 'teacher' || tried.current) return;
    const teamIdx = teamParam ? Number(teamParam) - 1 : null;
    if (preview.mode === 'team' && (teamIdx === null || Number.isNaN(teamIdx))) {
      // Pode já estar numa equipe: tenta sem equipe; se falhar, mostra a escolha
      tried.current = true;
      join(null);
      return;
    }
    tried.current = true;
    join(teamIdx);
  }, [preview, auth, authLoading, role]);

  usePolling(async () => {
    if (!sessionId) return;
    const s = await getQuizState(sessionId);
    setState(s);
    setLocalLeft(s.seconds_left);
    // Ranking (individual): atualiza quando uma pergunta é revelada ou o quiz termina.
    const key = `${s.status}:${s.current_round}:${s.round_state}`;
    if (s.mode === 'individual' && key !== boardKey.current && (s.round_state === 'revealed' || s.status === 'finished')) {
      boardKey.current = key;
      fetchQuizLeaderboard(sessionId).then(setBoard).catch(() => {});
    }
  }, 1500, Boolean(sessionId));

  // Cronômetro local entre uma atualização e outra
  useEffect(() => {
    const t = setInterval(() => setLocalLeft(v => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  const answer = async (value: boolean) => {
    if (!sessionId) return;
    setSending(true);
    try {
      await sendQuizAnswer(sessionId, value);
      setState(s => (s ? { ...s, my_answer: value } : s));
    } catch (err) {
      setError(quizErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const shell = (content: React.ReactNode, wide = false) => (
    <div className="min-h-screen bg-background bg-grid-pattern flex flex-col items-center px-5 py-8">
      <ClassOneLogo size="md" className="mb-6" />
      <div className={`w-full ${wide ? 'max-w-md' : 'max-w-sm'}`}>{content}</div>
      {auth && role === 'student' && (
        <Link to="/aluno" className="mt-6 text-sm text-muted-foreground hover:text-primary">Ir para minha área</Link>
      )}
    </div>
  );

  const card = (content: React.ReactNode) => (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-xl shadow-[#313841]/10">{content}</div>
  );

  if (preview === undefined || authLoading) {
    return shell(<div className="flex justify-center py-16"><Loader2 className="w-7 h-7 text-primary animate-spin" /></div>);
  }
  if (preview === null) {
    return shell(card(<p className="text-center text-sm">Quiz não encontrado. Confira o QR Code ou o código.</p>));
  }

  const quizHeader = (
    <div className="rounded-xl bg-secondary/60 p-4">
      <p className="text-xs text-muted-foreground">{preview.subject || preview.class_name} · {preview.mode === 'team' ? 'Quiz por equipe' : 'Quiz individual'}</p>
      <p className="font-display text-lg font-bold">{preview.title}</p>
      {preview.mode === 'team' && teamParam && preview.teams[Number(teamParam) - 1] && (
        <p className="text-sm">Equipe: <span className="font-semibold">{preview.teams[Number(teamParam) - 1].name}</span></p>
      )}
    </div>
  );

  if (!auth) {
    return shell(card(<StudentAuthForm header={quizHeader} onAuthenticated={() => { tried.current = false; }} />));
  }

  if (role === 'teacher') {
    return shell(card(
      <div className="space-y-4">
        {quizHeader}
        <p className="text-sm text-muted-foreground">Você está conectado como professor. Para responder como aluno, saia primeiro.</p>
        <Button variant="outline" className="w-full gap-2" onClick={() => signOut()}><LogOut className="w-4 h-4" /> Sair</Button>
      </div>,
    ));
  }

  // Ainda não entrou: escolha de equipe (modo equipe sem equipe no QR) ou erro
  if (!sessionId) {
    if (joining) return shell(card(<div className="flex justify-center py-10"><Loader2 className="w-7 h-7 text-primary animate-spin" /></div>));
    return shell(card(
      <div className="space-y-4">
        {quizHeader}
        {error && <p className="text-sm text-danger">{error}</p>}
        {preview.mode === 'team' ? (
          <>
            <p className="text-sm font-semibold">Escolha sua equipe</p>
            <div className="grid grid-cols-2 gap-2">
              {preview.teams.map(t => (
                <button key={t.idx} onClick={() => join(t.idx)} className={`rounded-xl p-4 font-display font-bold shadow ${getTeamStyle(t.idx, t.color).card}`}>
                  {t.name}
                </button>
              ))}
            </div>
          </>
        ) : (
          <Button className="w-full" onClick={() => join(null)}>Entrar no quiz</Button>
        )}
      </div>,
    ));
  }

  if (!state) return shell(card(<div className="flex justify-center py-10"><Loader2 className="w-7 h-7 text-primary animate-spin" /></div>));

  // ---------- Resultado ----------
  const resultBlock = state.result && (
    <div className="text-center">
      <Trophy className="mx-auto mb-2 w-10 h-10 text-primary" />
      <p className="text-sm text-muted-foreground">Sua nota</p>
      <p className={`font-display text-5xl font-extrabold ${gradeTone((state.result.score / state.result.max_score) * 10)}`}>
        {formatGrade(state.result.score)}<span className="text-lg text-muted-foreground">/{formatGrade(state.result.max_score)}</span>
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{state.result.correct} de {state.result.total} acertos · já está nas suas notas</p>
    </div>
  );

  // ---------- Chegou atrasado: aguarda o professor aceitar ----------
  if (state.me.pending && state.status !== 'finished') {
    return shell(card(
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
        <p className="font-display text-xl font-bold">O quiz já começou</p>
        <p className="text-sm text-muted-foreground">
          Pedimos ao professor para liberar sua entrada.{state.mode === 'team' ? ' Quando ele aceitar, o sistema escolhe sua equipe.' : ' Quando ele aceitar, você responde a partir da pergunta atual.'}
        </p>
      </div>,
    ));
  }

  // ---------- Por equipe ----------
  if (state.mode === 'team') {
    const team = state.me.team_idx !== null ? state.teams[state.me.team_idx] : null;
    return shell(
      <div className="space-y-4">
        {team && (
          <div className={`rounded-2xl p-6 text-center shadow-lg ${getTeamStyle(team.idx, team.color).card}`}>
            <p className="text-sm opacity-80">Você está na</p>
            <p className="font-display text-3xl font-extrabold">{team.name}</p>
            <p className="mt-1 text-sm opacity-80">{state.me.display_name}</p>
          </div>
        )}
        {card(
          state.status === 'finished' ? (resultBlock || <p className="text-center text-sm text-muted-foreground">Partida encerrada. As notas aparecem assim que o professor finalizar.</p>)
            : state.status === 'running' ? <p className="text-center text-sm">Partida em andamento. Acompanhe as perguntas no telão com sua equipe.</p>
            : <p className="flex items-center justify-center gap-2 text-center text-sm"><Loader2 className="w-4 h-4 animate-spin text-primary" /> Aguardando o professor começar…</p>,
        )}
      </div>,
    );
  }

  // ---------- Individual ----------
  if (state.status === 'lobby') {
    return shell(<div className="space-y-4">{card(
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <CheckCircle2 className="w-12 h-12 text-success" />
        <p className="font-display text-xl font-bold">Você está dentro!</p>
        <p className="text-sm text-muted-foreground">{state.title} · aguarde o professor começar.</p>
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
      </div>,
    )}<SpeedRules /></div>, true);
  }

  if (state.status === 'finished') {
    return shell(
      <div className="space-y-4">
        {card(resultBlock || <p className="text-center text-sm">Quiz encerrado. Lançando notas…</p>)}
        <SpeedRanking rows={board} highlight={auth?.user.id} />
      </div>,
      true,
    );
  }

  const timeUp = localLeft <= 0;
  const revealed = state.round_state === 'revealed' && state.reveal;
  const gotIt = revealed && state.my_answer !== null && state.my_answer === state.reveal!.is_true;

  return shell(
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="rounded-full bg-secondary px-3 py-1 font-display">Pergunta {state.current_round + 1}/{state.total_rounds}</span>
        <span className="text-muted-foreground">{state.my_correct} acerto{state.my_correct === 1 ? '' : 's'}</span>
      </div>

      {revealed ? (
        <div className={`rounded-2xl p-6 text-center text-white shadow-lg ${gotIt ? 'bg-green-600' : 'bg-red-600'}`}>
          {gotIt ? <CheckCircle2 className="mx-auto w-14 h-14" /> : <XCircle className="mx-auto w-14 h-14" />}
          <p className="mt-2 font-display text-2xl font-extrabold">
            {state.my_answer === null ? 'Sem resposta' : gotIt ? 'Você acertou!' : 'Não foi dessa vez'}
          </p>
          <p className="mt-1 text-sm opacity-90">Resposta correta: <strong>{state.reveal!.is_true ? 'VERDADEIRO' : 'FALSO'}</strong></p>
          {state.reveal!.justification && <p className="mt-3 text-sm italic opacity-90">{state.reveal!.justification}</p>}
          <p className="mt-4 text-xs opacity-80">Aguarde a próxima pergunta…</p>
        </div>
      ) : null}
      {revealed ? (
        <SpeedRanking rows={board} highlight={auth?.user.id} />
      ) : (
        <>
          <div className={`rounded-2xl p-4 text-center shadow ${localLeft <= 10 ? 'bg-red-600 text-white' : 'bg-card'}`}>
            <p className="text-xs uppercase tracking-wider opacity-80">Olhe a pergunta no telão</p>
            <p className="font-display text-4xl font-bold tabular-nums">{timeUp ? 'Tempo!' : `${localLeft}s`}</p>
          </div>
          <div className="grid gap-3">
            {[true, false].map(v => {
              const selected = state.my_answer === v;
              return (
                <button
                  key={String(v)}
                  disabled={sending || timeUp || state.my_answer !== null}
                  onClick={() => answer(v)}
                  aria-pressed={selected}
                  className={`flex h-24 items-center justify-center gap-3 rounded-2xl font-display text-2xl font-extrabold text-white shadow-lg transition-transform active:scale-95 disabled:opacity-60 ${
                    v ? 'bg-green-600' : 'bg-red-600'
                  } ${selected ? 'ring-4 ring-[#313841] ring-offset-2' : state.my_answer !== null ? 'opacity-50' : ''}`}
                >
                  {v ? <Check className="w-8 h-8" /> : <X className="w-8 h-8" />}
                  {v ? 'VERDADEIRO' : 'FALSO'}
                </button>
              );
            })}
          </div>
          <p className="text-center text-xs text-muted-foreground">
            {state.my_answer !== null ? 'Resposta enviada! Aguarde a revelação.' : 'Escolha rápido: quem acerta mais rápido ganha mais pontos no ranking.'}
          </p>
          {error && <p className="text-center text-sm text-danger">{error}</p>}
        </>
      )}
    </div>,
    true,
  );
};

// Outro código ou equipe na URL (ex.: novo QR lido no app) = partida nova, sem reaproveitar estado.
const StudentQuizPage = () => {
  const { code = '' } = useParams();
  const [search] = useSearchParams();
  return <StudentQuizView key={`${code}:${search.get('equipe') ?? ''}`} />;
};

export default StudentQuizPage;
