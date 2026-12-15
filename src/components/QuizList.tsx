import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit2, Loader2, Plus, Trash2, Trophy, User, Users, Play } from 'lucide-react';
import { OpenQuizSession, QuizMode, abandonQuizSession, createQuizSession, deleteQuizSession, fetchOpenQuizSessions } from '@/lib/liveQuizService';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/EmptyState';
import { useAuth } from '@/context/AuthContext';
import { useGame } from '@/context/GameContext';
import { useToast } from '@/hooks/use-toast';
import { SavedQuiz, deleteQuiz, fetchQuizzes } from '@/lib/quizService';
import { ClassRoom, friendlyError } from '@/lib/classService';

interface Props {
  classId?: string;
  classes?: ClassRoom[];
  /** Filtra pelo período da disciplina e usa como padrão no novo quiz. */
  period?: number | null;
}

const QuizList = ({ classId, classes = [], period }: Props) => {
  const navigate = useNavigate();
  const { tenant } = useAuth();
  const { game, startGame, loadTeams, setLiveSession, resetGame } = useGame();
  const [open, setOpen] = useState<OpenQuizSession[]>([]);
  const { toast } = useToast();
  const [quizzes, setQuizzes] = useState<SavedQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    setLoading(true);
    fetchQuizzes(tenant.id, classId)
      .then(list => setQuizzes(period ? list.filter(q => q.period === period) : list))
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar os quizzes.')))
      .finally(() => setLoading(false));
  }, [tenant?.id, classId, period]);

  useEffect(() => {
    if (tenant) fetchOpenQuizSessions(tenant.id, classId).then(setOpen).catch(() => {});
  }, [tenant?.id, classId]);

  // Partida por equipes salva neste navegador e ainda não terminada.
  const localGame = game.phase !== 'setup' && game.statements.length > 0 && (game.phase !== 'finished' || !!game.editing);
  // Quizzes ao vivo abertos no servidor. O por equipe em andamento que este navegador conduz já aparece no card local.
  const openShown = open.filter(s => !(localGame && s.id === game.liveSessionId));
  const resumable = (s: OpenQuizSession) => s.mode === 'individual' || s.status === 'lobby';

  const removeSession = async (s: OpenQuizSession) => {
    if (!confirm(`Excluir o quiz "${s.title}"? A sala/partida é cancelada e ninguém recebe nota.`)) return;
    try {
      await deleteQuizSession(s.id);
      setOpen(prev => prev.filter(x => x.id !== s.id));
      toast({ title: 'Quiz excluído' });
    } catch (err) {
      toast({ title: friendlyError(err, 'Não foi possível excluir'), variant: 'destructive' });
    }
  };

  const discardLocal = async () => {
    if (!confirm('Descartar a partida por equipes em andamento?')) return;
    const id = game.liveSessionId;
    resetGame();
    if (id) {
      await deleteQuizSession(id).catch(() => {});
      setOpen(prev => prev.filter(x => x.id !== id));
    }
  };

  const classById = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);

  const [opening, setOpening] = useState<string | null>(null);

  // Quiz da turma: abre a sala ao vivo (alunos entram pelo QR Code e recebem nota no fim).
  // Sem turma: o jogo por equipe roda só no telão, como antes.
  const handlePlay = async (quiz: SavedQuiz, mode: QuizMode) => {
    if (!quiz.class_id || !tenant) {
      loadTeams(quiz.team_names, quiz.team_colors);
      setLiveSession(null);
      startGame(quiz.statements);
      navigate('/game');
      return;
    }
    setOpening(`${quiz.id}:${mode}`);
    try {
      const session = await createQuizSession({
        tenant_id: tenant.id,
        class_id: quiz.class_id,
        quiz_id: quiz.id,
        title: quiz.title,
        mode,
        statements: quiz.statements,
        teams: mode === 'team' ? quiz.team_names : [],
        team_colors: quiz.team_colors,
        graded: quiz.graded,
        max_score: quiz.max_score,
        period: quiz.period,
      });
      if (mode === 'team') {
        loadTeams(quiz.team_names, quiz.team_colors);
        navigate(`/jogo/sala/${session.id}`);
      } else {
        navigate(`/quiz-ao-vivo/${session.id}`);
      }
    } catch (err) {
      toast({ title: friendlyError(err, 'Não foi possível abrir o quiz'), variant: 'destructive' });
    } finally {
      setOpening(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteQuiz(id);
      setQuizzes(prev => prev.filter(q => q.id !== id));
      toast({ title: 'Quiz excluído' });
    } catch {
      toast({ title: 'Erro ao excluir', variant: 'destructive' });
    }
  };

  const newQuiz = () => navigate(classId ? `/setup?turma=${classId}${period ? `&periodo=${period}` : ''}` : '/setup');

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>;
  if (error) return <EmptyState icon={Trophy} title="Quizzes indisponíveis" description={error} />;

  return (
    <div className="space-y-4">
      {(localGame || openShown.length > 0) && (
        <div className="space-y-2">
          {localGame && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-primary bg-card p-4">
              <Play className="h-5 w-5 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold">Partida por equipes em andamento</p>
                <p className="text-xs text-muted-foreground">Rodada {Math.max(1, game.currentRound + 1)} de {game.statements.length} · {game.teams.map(t => `${t.name} ${t.points}`).join(' · ')}</p>
              </div>
              <Button size="sm" onClick={() => navigate('/game')} className="gap-1"><Play className="h-3.5 w-3.5" /> Continuar</Button>
              <Button size="sm" variant="ghost" className="gap-1 text-danger hover:text-danger" onClick={discardLocal}>
                <Trash2 className="h-3.5 w-3.5" /> Excluir
              </Button>
            </div>
          )}
          {openShown.map(s => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-primary bg-card p-4">
              <Play className="h-5 w-5 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold">{s.title}</p>
                <p className="text-xs text-muted-foreground">
                  {s.mode === 'team' ? 'Por equipes' : 'Individual'} · {s.status === 'lobby' ? 'sala de espera aberta' : `em andamento, pergunta ${s.current_round + 1} de ${s.total_rounds}`}
                  {!classId && classById.get(s.class_id) ? ` · ${classById.get(s.class_id)!.name}` : ''}
                </p>
              </div>
              {resumable(s) ? (
                <Button size="sm" className="gap-1" onClick={() => navigate(s.mode === 'team' ? `/jogo/sala/${s.id}` : `/quiz-ao-vivo/${s.id}`)}>
                  <Play className="h-3.5 w-3.5" /> Continuar
                </Button>
              ) : (
                <span className="text-[11px] text-muted-foreground">aberta em outro navegador</span>
              )}
              {s.mode === 'individual' && s.status === 'running' && (
                <Button size="sm" variant="ghost" onClick={async () => {
                  if (!confirm('Encerrar este quiz agora? As notas são lançadas com as respostas dadas até aqui.')) return;
                  await abandonQuizSession(s.id).catch(() => {});
                  setOpen(prev => prev.filter(x => x.id !== s.id));
                }}>Encerrar</Button>
              )}
              <Button size="sm" variant="ghost" className="gap-1 text-danger hover:text-danger" onClick={() => removeSession(s)}>
                <Trash2 className="h-3.5 w-3.5" /> Excluir
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={newQuiz} className="gap-2"><Plus className="w-4 h-4" /> Novo quiz</Button>
      </div>

      {quizzes.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="Nenhum quiz salvo"
          description="Monte afirmações de verdadeiro ou falso, divida a turma em equipes e jogue com apostas em sala."
        />
      ) : (
        <div className="space-y-3">
          <p className="rounded-lg bg-secondary/60 px-4 py-3 text-xs text-muted-foreground">
            <strong className="text-foreground">Como começar:</strong> em <strong>Jogar em equipes</strong> abre a sala com o QR Code e o código de cada equipe;
            os alunos entram (ou você adiciona pelo nome/RA) e você clica em <strong>Começar partida</strong>.
            Em <strong>Jogar individual</strong>, cada aluno responde no próprio celular.
          </p>
          {quizzes.map(quiz => {
            const cls = quiz.class_id ? classById.get(quiz.class_id) : undefined;
            return (
              <div key={quiz.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
                <div className="flex-1 min-w-0">
                  <p className="font-display text-sm font-semibold truncate">{quiz.title}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {quiz.statements.length} afirmações · {new Date(quiz.created_at).toLocaleDateString('pt-BR')}
                    {!classId && <> · {cls ? cls.name : 'Sem turma'}</>}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button size="sm" onClick={() => handlePlay(quiz, 'team')} disabled={Boolean(opening)} className="gap-1.5 font-display text-xs">
                    {opening === `${quiz.id}:team` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Jogar em equipes
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handlePlay(quiz, 'individual')}
                    disabled={Boolean(opening) || !quiz.class_id}
                    title={quiz.class_id ? 'Cada aluno responde no celular' : 'Vincule o quiz a uma turma para jogar individual'}
                    className="gap-1.5 font-display text-xs bg-transparent hover:bg-secondary"
                  >
                    {opening === `${quiz.id}:individual` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <User className="w-3.5 h-3.5" />} Jogar individual
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate('/setup', { state: { editQuiz: quiz } })}
                    className="h-9 w-9 p-0 bg-transparent hover:bg-secondary"
                    aria-label="Editar quiz"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDelete(quiz.id)}
                    className="text-muted-foreground hover:text-destructive hover:bg-secondary h-9 w-9 p-0"
                    aria-label="Excluir quiz"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default QuizList;
