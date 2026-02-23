import { useState } from 'react';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Coins } from 'lucide-react';

const teamStyles = [
  { bg: 'bg-team-1/10', border: 'border-team-1', text: 'text-team-1' },
  { bg: 'bg-team-2/10', border: 'border-team-2', text: 'text-team-2' },
  { bg: 'bg-team-3/10', border: 'border-team-3', text: 'text-team-3' },
  { bg: 'bg-team-4/10', border: 'border-team-4', text: 'text-team-4' },
];

const BettingPhase = () => {
  const { game, placeBet } = useGame();
  const [bets, setBets] = useState<Record<number, string>>({});

  const handleBet = (teamId: number) => {
    const amount = parseInt(bets[teamId] || '0');
    const team = game.teams.find(t => t.id === teamId)!;
    if (amount >= 1 && amount <= team.points) {
      placeBet(teamId, amount);
    }
  };

  return (
    <div className="space-y-4">
      {/* Show the statement */}
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 text-center">
        <p className="text-xs text-primary font-display uppercase tracking-wider mb-2">
          Afirmação #{game.currentRound + 1}
        </p>
        <p className="text-lg font-medium text-foreground leading-relaxed">
          "{game.statements[game.currentRound].text}"
        </p>
      </div>

      <div className="text-center">
        <h2 className="font-display text-xl text-primary text-glow-primary mb-1">
          Fase de Apostas
        </h2>
        <p className="text-sm text-muted-foreground">
          Cada equipe deve apostar seus pontos
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {game.teams.map(team => {
          const style = teamStyles[team.id - 1];
          const hasBet = game.currentBets[team.id] !== undefined;

          if (team.points <= 0) return (
            <div key={team.id} className={`rounded-lg border ${style.border} ${style.bg} p-4 opacity-50`}>
              <p className={`font-display text-sm ${style.text}`}>{team.name}</p>
              <p className="text-xs text-muted-foreground">Eliminada (0 pontos)</p>
            </div>
          );

          return (
            <div key={team.id} className={`rounded-lg border ${style.border} ${style.bg} p-4`}>
              <div className="flex items-center justify-between mb-2">
                <p className={`font-display text-sm ${style.text}`}>{team.name}</p>
                <span className="text-xs text-muted-foreground">{team.points} pts</span>
              </div>
              {hasBet ? (
                <div className="flex items-center gap-2">
                  <Coins className={`w-4 h-4 ${style.text}`} />
                  <span className={`font-display font-bold ${style.text}`}>
                    {game.currentBets[team.id]} pontos apostados
                  </span>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={team.points}
                    placeholder={`1 - ${team.points}`}
                    value={bets[team.id] || ''}
                    onChange={e => setBets(prev => ({ ...prev, [team.id]: e.target.value }))}
                    className="h-9 bg-background/50"
                  />
                  <Button
                    size="sm"
                    onClick={() => handleBet(team.id)}
                    className="shrink-0"
                  >
                    Apostar
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default BettingPhase;
