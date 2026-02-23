import { useNavigate } from 'react-router-dom';
import { Database, Plus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

const HomePage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background bg-grid-pattern flex items-center justify-center">
      <div className="max-w-lg mx-auto px-4 text-center space-y-8">
        {/* Logo / Brand */}
        <div className="space-y-4">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-primary/10 border border-primary/30 mb-2">
            <Database className="w-10 h-10 text-primary" />
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-primary text-glow-primary">
            DB Quiz
          </h1>
          <p className="text-muted-foreground text-sm md:text-base max-w-sm mx-auto leading-relaxed">
            Gamificação interativa para aulas de Banco de Dados. 
            Crie quizzes, divida a turma em equipes e teste o conhecimento!
          </p>
        </div>

        {/* Features */}
        <div className="grid grid-cols-3 gap-3 text-center">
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

        {/* CTA */}
        <Button
          size="lg"
          onClick={() => navigate('/setup')}
          className="font-display gap-2 px-10 py-6 text-base"
        >
          <Plus className="w-5 h-5" />
          Criar Novo Quiz
        </Button>

        <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="w-3 h-3" />
          <span>Configure afirmações, nomeie equipes e comece a jogar</span>
        </div>
      </div>
    </div>
  );
};

export default HomePage;
