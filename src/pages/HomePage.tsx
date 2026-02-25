import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { Plus, Sparkles, Play, Trash2, Loader2, Edit2 } from 'lucide-react';
import { fetchQuizzes, deleteQuiz, SavedQuiz } from '@/lib/quizService';
import { useToast } from '@/hooks/use-toast';

const HomePage = () => {
  const navigate = useNavigate();
  const { setStatements, startGame, updateTeamName } = useGame();
  const { toast } = useToast();
  const [quizzes, setQuizzes] = useState<SavedQuiz[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadQuizzes();
  }, []);

  const loadQuizzes = async () => {
    try {
      setLoading(true);
      const data = await fetchQuizzes();
      setQuizzes(data);
    } catch {
      toast({ title: 'Erro ao carregar quizzes', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handlePlay = (quiz: SavedQuiz) => {
    // Set team names
    quiz.team_names.forEach((name, idx) => {
      updateTeamName(idx + 1, name);
    });
    setStatements(quiz.statements);
    startGame();
    navigate('/game');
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

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-2">
            <span className="text-3xl">👨‍🏫</span>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-primary">
              Mestre Do Quiz
            </h1>
          </div>
          <p className="text-muted-foreground text-sm max-w-xl mx-auto">
            O propósito da plataforma é transformar o ambiente de aprendizagem em uma experiência dinâmica e interativa, por meio da gamificação de atividades teóricas. A cada conteúdo ministrado, o professor cria afirmações ou notícias, baseadas na matéria, que os alunos devem classificar como verdadeiras ou falsas. Essa abordagem estimula o pensamento crítico, reforça o conteúdo estudado e incentiva a participação ativa dos alunos, que acumulam pontos a cada acerto, gerando uma competição saudável e motivadora.
          </p>
        </div>

        {/* Features */}
        <div className="grid grid-cols-3 gap-3 text-center mb-8">
          {[
            { label: '4 Equipes', value: '🏆' },
            { label: 'Apostas', value: '🎲' },
            { label: 'Ranking', value: '📊' },
          ].map(f => (
            <div key={f.label} className="rounded-lg border border-border bg-card p-3">
              <span className="text-2xl">{f.value}</span>
              <p className="text-xs text-muted-foreground mt-1 font-display">{f.label}</p>
            </div>
          ))}
        </div>

        {/* Create new quiz */}
        <div className="flex justify-center mb-8">
          <Button
            size="lg"
            onClick={() => navigate('/setup')}
            className="font-display gap-2 px-10 py-6 text-base"
          >
            <Plus className="w-5 h-5" />
            Criar Novo Quiz
          </Button>
        </div>

        {/* Saved quizzes */}
        <div className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-display text-sm text-primary mb-4">Quizzes Salvos</h2>

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 text-primary animate-spin" />
            </div>
          ) : quizzes.length === 0 ? (
            <div className="text-center py-8">
              <Sparkles className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                Nenhum quiz salvo ainda. Crie o primeiro!
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {quizzes.map(quiz => (
                <div
                  key={quiz.id}
                  className="flex items-center justify-between p-4 rounded-lg bg-secondary/30 border border-border/50"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-sm text-foreground truncate">{quiz.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {quiz.statements.length} afirmações · {new Date(quiz.created_at).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <div className="flex gap-2 ml-3 shrink-0">
                    <Button
                      size="sm"
                      onClick={() => handlePlay(quiz)}
                      className="gap-1.5 font-display text-xs"
                    >
                      <Play className="w-3.5 h-3.5" /> Jogar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate('/setup', { state: { editQuiz: quiz } })}
                      className="h-9 w-9 p-0"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(quiz.id)}
                      className="text-muted-foreground hover:text-destructive h-9 w-9 p-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {/* Footer */}
        <div className="text-center mt-10 py-4 border-t border-border">
          <p className="text-xs text-muted-foreground">powered by <span className="font-semibold text-foreground">Vinicius Aranha</span></p>
        </div>
      </div>
    </div>
  );
};

export default HomePage;
