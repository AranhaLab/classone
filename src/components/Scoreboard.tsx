import { useGame } from '@/context/GameContext';
import { Trophy } from 'lucide-react';
import { getTeamStyle } from '@/lib/teamStyles';

const Scoreboard = () => {
  const { game } = useGame();
  const sorted = [...game.teams].sort((a, b) => b.points - a.points);

  return (
    <div className={`grid gap-3 ${game.teams.length <= 4 ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2 md:grid-cols-4 lg:grid-cols-4'}`}>
      {sorted.map((team, idx) => {
        const teamIdx = game.teams.findIndex(t => t.id === team.id);
        const style = getTeamStyle(teamIdx);
        return (
          <div
            key={team.id}
            className={`relative rounded-xl border-2 ${style.border} bg-card p-4 text-center transition-all`}
          >
            {idx === 0 && game.phase !== 'setup' && (
              <Trophy className={`absolute top-2 right-2 w-4 h-4 ${style.text}`} />
            )}
            <p className={`font-display text-xs uppercase tracking-wider ${style.text} mb-1`}>
              {team.name}
            </p>
            <p className={`font-display text-3xl font-bold ${style.text}`}>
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
