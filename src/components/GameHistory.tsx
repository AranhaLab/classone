import { useGame } from '@/context/GameContext';
import { ScrollArea } from '@/components/ui/scroll-area';

const teamStyles = [
  { text: 'text-team-1' },
  { text: 'text-team-2' },
  { text: 'text-team-3' },
  { text: 'text-team-4' },
];

const GameHistory = () => {
  const { game } = useGame();
  
  const rounds = game.teams[0]?.history.length || 0;
  if (rounds === 0) return null;

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="font-display text-sm text-primary mb-3">Histórico</h3>
      <ScrollArea className="max-h-60">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-muted-foreground">
              <th className="text-left py-1">#</th>
              {game.teams.map(t => (
                <th key={t.id} className={`text-center py-1 ${teamStyles[t.id - 1].text}`}>
                  {t.name.split(' ')[1]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rounds }).map((_, i) => (
              <tr key={i} className="border-t border-border/50">
                <td className="py-1 text-muted-foreground">{i + 1}</td>
                {game.teams.map(team => {
                  const h = team.history[i];
                  return (
                    <td key={team.id} className="text-center py-1">
                      <span className={h.correct ? 'text-green-400' : 'text-red-400'}>
                        {h.correct ? '+' : '-'}{h.bet}
                      </span>
                      <span className="text-muted-foreground ml-1">({h.pointsAfter})</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    </div>
  );
};

export default GameHistory;
