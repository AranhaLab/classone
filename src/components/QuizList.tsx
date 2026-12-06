import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit2, Loader2, Plus, Trash2, Trophy, User, Users, Play } from 'lucide-react';
import { QuizMode, createQuizSession } from '@/lib/liveQuizService';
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
}

const QuizList = ({ classId, classes = [] }: Props) => {
  const navigate = useNavigate();
  const { tenant } = useAuth();
  const { startGame, loadTeams, setLiveSession } = useGame();
  const { toast } = useToast();
  const [quizzes, setQuizzes] = useState<SavedQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    setLoading(true);
    fetchQuizzes(tenant.id, classId)
      .then(setQuizzes)
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar os quizzes.')))
      .finally(() => setLoading(false));
  }, [tenant?.id, classId]);

  const classById = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);

  const [opening, setOpening] = useState<string | null>(null);

  // Quiz da turma: abre a sala ao vivo (alunos entram pelo QR Code e recebem nota no fim).
  // Sem turma: o jogo por equipe roda só no telão, como antes.
  const handlePlay = async (quiz: SavedQuiz, mode: QuizMode) => {
    if (!quiz.class_id || !tenant) {
      loadTeams(quiz.team_names);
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
      });
      if (mode === 'team') {
        loadTeams(quiz.team_names);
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

  const newQuiz = () => navigate(classId ? `/setup?turma=${classId}` : '/setup');

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>;
  if (error) return <EmptyState icon={Trophy} title="Quizzes indisponíveis" description={error} />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          { label: 'Por equipe', value: '🏆' },
          { label: 'Individual', value: '📱' },
          { label: 'Vira nota', value: '📊' },
        ].map(f => (
          <div key={f.label} className="rounded-lg border border-border bg-card p-3">
            <span className="text-2xl">{f.value}</span>
            <p className="text-xs text-muted-foreground mt-1 font-display">{f.label}</p>
          </div>
        ))}
      </div>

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
