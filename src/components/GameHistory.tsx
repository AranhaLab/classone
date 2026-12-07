import { useGame } from '@/context/GameContext';
import { ScrollArea } from '@/components/ui/scroll-area';
import { getTeamStyle } from '@/lib/teamStyles';
import { Pencil } from 'lucide-react';

const GameHistory = ({ editable = true }: { editable?: boolean }) => {
  const { game, editRound } = useGame();
  
  // Durante a correção, o histórico completo fica guardado em game.editing.
  const historyOf = (teamId: number, own: typeof game.teams[number]['history']) => game.editing?.fullHistory[teamId] ?? own;
  const rounds = game.teams[0] ? historyOf(game.teams[0].id, game.teams[0].history).length : 0;
  if (rounds === 0) return null;

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="font-display text-sm text-primary mb-3">Histórico</h3>
      <ScrollArea className="max-h-60">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-muted-foreground">
              <th className="text-left py-1">#</th>
              {game.teams.map((t, idx) => (
                <th key={t.id} className={`text-center py-1 ${getTeamStyle(idx, game.teams[idx]?.color).text}`}>
                  {t.name.split(' ').slice(-1)[0]}
                </th>
              ))}
              {editable && <th />}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rounds }).map((_, i) => (
              <tr key={i} className="border-t border-border/50">
                <td className="py-1 text-muted-foreground">{i + 1}</td>
                {game.teams.map((team, idx) => {
                  const h = historyOf(team.id, team.history)[i];
                  if (!h) return <td key={team.id} />;
                  return (
                    <td key={team.id} className="text-center py-1">
                      <span className={h.correct ? 'text-success' : 'text-danger'}>
                        {h.correct ? '+' : '-'}{h.bet}
                      </span>
                      <span className="text-muted-foreground ml-1">({h.pointsAfter})</span>
                    </td>
                  );
                })}
                {editable && (
                  <td className="text-right py-1">
                    <button
                      type="button"
                      onClick={() => editRound(i)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground"
                      title={`Corrigir a rodada ${i + 1}`}
                    >
                      <Pencil className="w-3 h-3" /> Corrigir
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    </div>
  );
};

export default GameHistory;
