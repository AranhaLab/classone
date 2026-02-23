import { useGame } from '@/context/GameContext';
import { Trophy } from 'lucide-react';

const teamStyles = [
  { border: 'border-team-1', text: 'text-team-1', glow: 'card-glow-team-1', textGlow: 'text-glow-team-1' },
  { border: 'border-team-2', text: 'text-team-2', glow: 'card-glow-team-2', textGlow: 'text-glow-team-2' },
  { border: 'border-team-3', text: 'text-team-3', glow: 'card-glow-team-3', textGlow: 'text-glow-team-3' },
  { border: 'border-team-4', text: 'text-team-4', glow: 'card-glow-team-4', textGlow: 'text-glow-team-4' },
];

const Scoreboard = () => {
  const { game } = useGame();
  const sorted = [...game.teams].sort((a, b) => b.points - a.points);

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {sorted.map((team, idx) => {
        const style = teamStyles[team.id - 1];
        return (
          <div
            key={team.id}
            className={`relative rounded-xl border-2 ${style.border} ${style.glow} bg-card p-4 text-center transition-all`}
          >
            {idx === 0 && game.phase !== 'setup' && (
              <Trophy className={`absolute top-2 right-2 w-4 h-4 ${style.text}`} />
            )}
            <p className={`font-display text-xs uppercase tracking-wider ${style.text} mb-1`}>
              {team.name}
            </p>
            <p className={`font-display text-3xl font-bold ${style.text} ${style.textGlow}`}>
              {team.points}
            </p>
            <p className="text-xs text-muted-foreground mt-1">pontos</p>
          </div>
        );
      })}
    </div>
  );
};

export default Scoreboard;
