import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '@/context/GameContext';
import GameHistory from '@/components/GameHistory';
import { Button } from '@/components/ui/button';
import { Trophy, Medal, RotateCcw, ClipboardCheck } from 'lucide-react';

const teamStyles = [
  { text: 'text-team-1', glow: 'text-glow-team-1', border: 'border-team-1', cardGlow: 'card-glow-team-1' },
  { text: 'text-team-2', glow: 'text-glow-team-2', border: 'border-team-2', cardGlow: 'card-glow-team-2' },
  { text: 'text-team-3', glow: 'text-glow-team-3', border: 'border-team-3', cardGlow: 'card-glow-team-3' },
  { text: 'text-team-4', glow: 'text-glow-team-4', border: 'border-team-4', cardGlow: 'card-glow-team-4' },
];

const podiumIcons = [
  <Trophy className="w-8 h-8 text-yellow-400" />,
  <Medal className="w-6 h-6 text-gray-300" />,
  <Medal className="w-5 h-5 text-amber-600" />,
];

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
          <h1 className="font-display text-3xl text-primary text-glow-primary mb-2">
            Resultado Final
          </h1>
          <p className="text-muted-foreground text-sm">
            {game.statements.length} rodadas completadas
          </p>
        </div>

        {/* Winner */}
        <div className={`rounded-2xl border-2 ${teamStyles[sorted[0].id - 1].border} ${teamStyles[sorted[0].id - 1].cardGlow} bg-card p-8 text-center mb-6`}>
          <Trophy className="w-12 h-12 text-yellow-400 mx-auto mb-3" />
          <h2 className={`font-display text-2xl font-bold ${teamStyles[sorted[0].id - 1].text} ${teamStyles[sorted[0].id - 1].glow} mb-1`}>
            {sorted[0].name}
          </h2>
          <p className={`font-display text-4xl font-bold ${teamStyles[sorted[0].id - 1].text}`}>
            {sorted[0].points} pontos
          </p>
          <p className="text-sm text-muted-foreground mt-2">🏆 Campeã!</p>
        </div>

        {/* Other positions */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {sorted.slice(1).map((team, idx) => {
            const style = teamStyles[team.id - 1];
            return (
              <div key={team.id} className={`rounded-xl border ${style.border} bg-card p-4 text-center`}>
                <div className="mb-2">{podiumIcons[idx + 1]}</div>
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
      </div>
    </div>
  );
};

export default ResultsPage;
