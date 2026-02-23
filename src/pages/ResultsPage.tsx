import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '@/context/GameContext';
import GameHistory from '@/components/GameHistory';
import { Button } from '@/components/ui/button';
import { Trophy, Medal, RotateCcw, ClipboardCheck } from 'lucide-react';
import { getTeamStyle } from '@/lib/teamStyles';

const ResultsPage = () => {
  const navigate = useNavigate();
  const { game, resetGame } = useGame();

  useEffect(() => {
    if (game.phase !== 'finished') navigate('/');
  }, [game.phase, navigate]);

  const sorted = [...game.teams].sort((a, b) => b.points - a.points);

  const handleRestart = () => {
    resetGame();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-background bg-grid-pattern flex items-center justify-center">
      <div className="max-w-2xl mx-auto px-4 py-8 w-full">
        <div className="text-center mb-8">
          <ClipboardCheck className="w-8 h-8 text-primary mx-auto mb-2" />
          <h1 className="font-display text-3xl text-primary mb-2">
            Resultado Final
          </h1>
          <p className="text-muted-foreground text-sm">
            {game.statements.length} rodadas completadas
          </p>
        </div>

        {/* Winner */}
        {sorted.length > 0 && (() => {
          const winnerIdx = game.teams.findIndex(t => t.id === sorted[0].id);
          const winnerStyle = getTeamStyle(winnerIdx);
          return (
            <div className={`rounded-2xl border-2 ${winnerStyle.border} bg-card p-8 text-center mb-6`}>
              <Trophy className="w-12 h-12 text-yellow-400 mx-auto mb-3" />
              <h2 className={`font-display text-2xl font-bold ${winnerStyle.text} mb-1`}>
                {sorted[0].name}
              </h2>
              <p className={`font-display text-4xl font-bold ${winnerStyle.text}`}>
                {sorted[0].points} pontos
              </p>
              <p className="text-sm text-muted-foreground mt-2">🏆 Campeã!</p>
            </div>
          );
        })()}

        {/* Other positions */}
        <div className={`grid gap-3 mb-6 ${sorted.length - 1 <= 3 ? 'grid-cols-3' : 'grid-cols-2 md:grid-cols-4'}`}>
          {sorted.slice(1).map((team, idx) => {
            const teamIdx = game.teams.findIndex(t => t.id === team.id);
            const style = getTeamStyle(teamIdx);
            return (
              <div key={team.id} className={`rounded-xl border ${style.border} bg-card p-4 text-center`}>
                <div className="mb-2">
                  {idx === 0 && <Medal className="w-6 h-6 text-gray-300 mx-auto" />}
                  {idx === 1 && <Medal className="w-5 h-5 text-amber-600 mx-auto" />}
                  {idx >= 2 && <span className="text-muted-foreground text-sm">{idx + 2}º</span>}
                </div>
                <p className={`font-display text-xs ${style.text} mb-1`}>{team.name}</p>
                <p className={`font-display text-xl font-bold ${style.text}`}>{team.points}</p>
                <p className="text-xs text-muted-foreground">{idx + 2}º lugar</p>
              </div>
            );
          })}
        </div>

        <GameHistory />

        <div className="flex justify-center mt-6">
          <Button onClick={handleRestart} size="lg" variant="outline" className="font-display gap-2">
            <RotateCcw className="w-4 h-4" /> Novo Jogo
          </Button>
        </div>

        {/* Footer */}
        <div className="text-center mt-10 py-4 border-t border-border">
          <p className="text-xs text-muted-foreground">powered by <span className="font-semibold text-foreground">Vinicius Aranha</span></p>
        </div>
      </div>
    </div>
  );
};

export default ResultsPage;
