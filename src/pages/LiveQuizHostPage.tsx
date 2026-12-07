import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft, ArrowRight, Check, Eye, Flag, Loader2, Maximize2, Play, Timer, Trophy, Users, X,
} from 'lucide-react';
import LateJoinRequests from '@/components/LateJoinRequests';
import AppHeader from '@/components/AppHeader';
import EmptyState from '@/components/EmptyState';
import QrFullscreen from '@/components/QrFullscreen';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { formatGrade, gradeTone } from '@/lib/grades';
import {
  QuizAnswer, QuizPlayer, QuizSession, SpeedRankRow, fetchQuizAnswers, fetchQuizLeaderboard, fetchQuizPlayers, fetchQuizSession,
  quizControl, quizJoinUrl, updateQuizSession, usePolling,
} from '@/lib/liveQuizService';
import SpeedRanking, { SpeedRules } from '@/components/SpeedRanking';

/** Telão do professor no quiz individual: pergunta na tela, alunos respondem no celular. */
const LiveQuizHostPage = () => {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [session, setSession] = useState<QuizSession | null>(null);
  const [allPlayers, setAllPlayers] = useState<QuizPlayer[]>([]);
  const players = useMemo(() => allPlayers.filter(p => !p.pending), [allPlayers]);
  const [answers, setAnswers] = useState<QuizAnswer[]>([]);
  const [board, setBoard] = useState<SpeedRankRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [projecting, setProjecting] = useState(false);
  const [now, setNow] = useState(Date.now());

  usePolling(async () => {
    try {
      const [s, p, a, b] = await Promise.all([
        fetchQuizSession(sessionId), fetchQuizPlayers(sessionId), fetchQuizAnswers(sessionId),
        fetchQuizLeaderboard(sessionId).catch(() => null),
      ]);
      setSession(s);
      setAllPlayers(p);
      setAnswers(a);
      if (b) setBoard(b);
    } catch {
      setError('Quiz não encontrado.');
    }
  }, 1500);

  // Relógio local para o cronômetro
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const secondsLeft = useMemo(() => {
    if (!session?.round_started_at) return session?.round_seconds ?? 60;
    const elapsed = (now - new Date(session.round_started_at).getTime()) / 1000;
    return Math.max(0, Math.ceil(session.round_seconds - elapsed));
  }, [session?.round_started_at, session?.round_seconds, now]);

  const act = async (action: 'start' | 'reveal' | 'next' | 'finish') => {
    if (!session) return;
    setBusy(true);
    try {
      setSession(await quizControl(session.id, action));
    } catch {
      toast({ title: 'Não foi possível atualizar o quiz', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  // Quantos dos jogadores (quem entrou na partida) já responderam a pergunta atual
  const answeredNow = session ? answers.filter(a => a.round === session.current_round).length : 0;
  const everyoneAnswered = players.length > 0 && answeredNow >= players.length;

  // Tempo esgotado ou todos os jogadores responderam: revela sozinho
  useEffect(() => {
    if (session?.status === 'running' && session.round_state === 'question' && (secondsLeft === 0 || everyoneAnswered) && !busy) act('reveal');
  }, [secondsLeft, everyoneAnswered, session?.status, session?.round_state]);

  if (error && !session) return <EmptyState icon={Users} title="Quiz indisponível" description={error} />;
  if (!session) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="w-7 h-7 text-primary animate-spin" /></div>;

  const total = session.statements.length;
  const round = session.current_round;
  const statement = session.statements[round];
  const roundAnswers = answers.filter(a => a.round === round);
  const isLast = round >= total - 1;
  const backTo = `/turmas/${session.class_id}?aba=gamificacao`;
  const url = quizJoinUrl(session.join_code);

  const setSetting = async (patch: { round_seconds?: number; max_score?: number }) => {
    setSession({ ...session, ...patch });
    await updateQuizSession(session.id, patch);
  };

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <AppHeader homeTo="/gamificacao" maxWidth="max-w-5xl">
        {session.status === 'running' && (
          <span className="hidden sm:inline font-display text-sm text-muted-foreground">
            Pergunta <span className="text-foreground">{round + 1}</span>/{total}
          </span>
        )}
        <Button variant="ghost" size="sm" onClick={() => navigate(backTo)} className="gap-1.5 text-xs hover:bg-secondary">
          <ArrowLeft className="w-4 h-4" /> Sair
        </Button>
      </AppHeader>

      {session.status === 'running' && (
        <LateJoinRequests sessionId={sessionId} players={allPlayers} onChange={() => fetchQuizPlayers(sessionId).then(setAllPlayers).catch(() => {})} />
      )}
      <div className="max-w-5xl mx-auto px-4 py-8">
        <p className="text-sm text-muted-foreground">Quiz individual</p>
        <h1 className="mb-6 font-display text-2xl md:text-3xl font-bold">{session.title}</h1>

        {/* ---------- Sala de espera ---------- */}
        {session.status === 'lobby' && (
          <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
            <div className="rounded-2xl border border-border bg-card p-6 text-center">
              <div className="mx-auto w-fit rounded-2xl bg-white p-4">
                <QRCodeSVG value={url} size={240} level="H" />
              </div>
              <p className="mt-4 font-mono text-3xl font-bold tracking-[0.3em] text-primary">{session.join_code}</p>
              <p className="text-xs text-muted-foreground">{url.replace(/^https?:\/\//, '')}</p>
              <Button variant="outline" className="mt-4 gap-2" onClick={() => setProjecting(true)}>
                <Maximize2 className="w-4 h-4" /> Projetar QR Code
              </Button>
            </div>
            <div className="space-y-4">
              <SpeedRules />
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="mb-3 flex items-center gap-2 font-display font-bold">
                  <Users className="w-5 h-5 text-primary" /> {players.length} aluno{players.length === 1 ? '' : 's'} pronto{players.length === 1 ? '' : 's'} para jogar
                </h2>
                <p className="mb-3 text-xs text-muted-foreground">
                  Só quem entrou pelo QR Code ou pelo código joga. A partida não espera quem não entrou: a pergunta é revelada quando todos estes responderem (ou o tempo acabar).
                </p>
                <div className="flex flex-wrap gap-2">
                  {players.map(p => (
                    <span key={p.user_id} className="rounded-full bg-secondary px-3 py-1 text-sm">{p.display_name}</span>
                  ))}
                  {players.length === 0 && <p className="text-sm text-muted-foreground">Aguardando os alunos escanearem o QR Code…</p>}
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-4 rounded-2xl border border-border bg-card p-5">
                <div className="space-y-1.5">
                  <Label htmlFor="q-seconds">Tempo por pergunta (s)</Label>
                  <Input id="q-seconds" type="number" min={10} max={600} value={session.round_seconds}
                    onChange={e => setSetting({ round_seconds: Math.min(600, Math.max(10, Number(e.target.value) || 60)) })}
                    className="w-28 bg-background" />
                </div>
                {session.graded === false ? (
                  <span className="self-end rounded-full bg-secondary px-3 py-1 text-xs">Sem nota (só diversão)</span>
                ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="q-max">Nota do 1º colocado</Label>
                  <Input id="q-max" type="number" min={1} step={0.5} value={session.max_score}
                    onChange={e => Number(e.target.value) > 0 && setSetting({ max_score: Number(e.target.value) })}
                    className="w-24 bg-background" />
                </div>
                )}
                <p className="flex-1 min-w-[12rem] text-xs text-muted-foreground">
                  {total} pergunta{total === 1 ? '' : 's'}. Só o 1º do ranking (pontos por velocidade) recebe a nota; os demais ficam com 0.
                </p>
                <Button size="lg" className="gap-2" onClick={() => act('start')} disabled={busy || players.length === 0 || total === 0}>
                  <Play className="w-4 h-4" /> Começar
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ---------- Rodada ---------- */}
        {session.status === 'running' && statement && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="rounded-full bg-secondary px-3 py-1 font-display text-sm">Pergunta {round + 1} de {total}</span>
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Users className="w-4 h-4" /> {roundAnswers.length}/{players.length} jogadores responderam
              </span>
            </div>
            {session.round_state === 'question' && (
              <div className="flex flex-wrap gap-1.5">
                {players.map(p => {
                  const done = roundAnswers.some(a => a.user_id === p.user_id);
                  return (
                    <span key={p.user_id} className={`rounded-full px-2.5 py-0.5 text-xs ${done ? 'bg-success text-white' : 'bg-secondary text-muted-foreground'}`}>
                      {done && <Check className="mr-1 inline w-3 h-3" />}{p.display_name.split(' ')[0]}
                    </span>
                  );
                })}
              </div>
            )}

            {session.round_state === 'question' ? (
              <>
                <div className="rounded-2xl bg-primary p-8 text-center text-[#313841] shadow-lg">
                  {statement.contentType === 'code' ? (
                    <pre className="mx-auto max-w-3xl overflow-x-auto whitespace-pre rounded-lg bg-white/90 p-4 text-left font-mono text-base"><code>{statement.text}</code></pre>
                  ) : (
                    <p className="text-2xl md:text-4xl font-bold leading-snug">{statement.text}</p>
                  )}
                  <p className="mt-6 text-sm font-semibold uppercase tracking-wider opacity-80">Verdadeiro ou falso? Responda no celular</p>
                </div>
                <div className={`flex items-center gap-4 rounded-2xl p-5 shadow-md ${secondsLeft <= 10 ? 'bg-red-600 text-white' : 'bg-card'}`}>
                  <Timer className="w-7 h-7 shrink-0" />
                  <span className="w-20 font-display text-4xl font-bold tabular-nums">{secondsLeft}s</span>
                  <Progress value={(secondsLeft / session.round_seconds) * 100} className="h-3 flex-1 bg-white/20" />
                  <Button onClick={() => act('reveal')} disabled={busy} className="gap-2">
                    <Eye className="w-4 h-4" /> Revelar agora
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className={`rounded-2xl p-8 text-center text-white shadow-lg ${statement.isTrue ? 'bg-green-600' : 'bg-red-600'}`}>
                  <p className="text-lg md:text-2xl font-medium opacity-95">{statement.contentType === 'code' ? 'Trecho de código' : `"${statement.text}"`}</p>
                  <div className={`mt-5 inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 font-display text-xl font-bold ${statement.isTrue ? 'text-green-700' : 'text-red-700'}`}>
                    {statement.isTrue ? <Check className="w-6 h-6" /> : <X className="w-6 h-6" />}
                    {statement.isTrue ? 'VERDADEIRO' : 'FALSO'}
                  </div>
                  {statement.justification && <p className="mx-auto mt-5 max-w-3xl text-base italic opacity-95">{statement.justification}</p>}
                </div>
                {(() => {
                  const right = roundAnswers.filter(a => a.answer === statement.isTrue).length;
                  const pct = players.length ? Math.round((right / players.length) * 100) : 0;
                  return (
                    <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-card p-5">
                      <p className="flex-1 text-sm">
                        <span className="font-display text-3xl font-bold text-success">{pct}%</span>{' '}
                        acertaram ({right} de {players.length})
                      </p>
                      {isLast ? (
                        <Button size="lg" onClick={() => act('finish')} disabled={busy} className="gap-2">
                          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Flag className="w-4 h-4" />} Encerrar e lançar notas
                        </Button>
                      ) : (
                        <Button size="lg" onClick={() => act('next')} disabled={busy} className="gap-2">
                          Próxima pergunta <ArrowRight className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  );
                })()}
              </>
            )}

          </div>
            <div className="lg:sticky lg:top-4 self-start space-y-4">
              <SpeedRanking rows={board} />
              <SpeedRules compact />
            </div>
          </div>
        )}

        {/* ---------- Fim ---------- */}
        {session.status === 'finished' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-card p-6 text-center">
              <Trophy className="mx-auto mb-2 w-10 h-10 text-primary" />
              <p className="font-display text-2xl font-bold">Quiz encerrado</p>
              <p className="text-sm text-muted-foreground">As notas já estão no quadro de notas da turma, no XP e no ranking.</p>
            </div>
            <SpeedRanking rows={board} total={total} maxScore={session.max_score} showGrade={session.graded !== false} />
            <div className="flex justify-center">
              <Button onClick={() => navigate(backTo)} className="gap-2"><ArrowLeft className="w-4 h-4" /> Voltar para a turma</Button>
            </div>
          </div>
        )}
      </div>

      {projecting && (
        <QrFullscreen url={url} code={session.join_code} title={session.title} subtitle="Escaneie para entrar no quiz" onClose={() => setProjecting(false)} />
      )}
    </div>
  );
};

export default LiveQuizHostPage;
