import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { Check, X, Pencil } from 'lucide-react';
import { useState } from 'react';
import { getTeamStyle } from '@/lib/teamStyles';
import StatementFullscreenModal from './StatementFullscreenModal';

const AnsweringPhase = () => {
  const { game, submitAnswer } = useGame();
  const statement = game.statements[game.currentRound];
  const [editing, setEditing] = useState<Record<number, boolean>>({});

  return (
    <div className="space-y-4">
      <StatementFullscreenModal statement={statement} roundNumber={game.currentRound + 1}>
        <div className="rounded-xl bg-primary text-[#313841] p-6 text-center shadow-md">
          <p className="text-xs font-display font-semibold uppercase tracking-wider mb-2 opacity-75">
            Afirmação #{game.currentRound + 1}
          </p>
          <p className="text-lg font-medium leading-relaxed">
            "{statement.text}"
          </p>
        </div>
      </StatementFullscreenModal>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {game.teams.map((team, idx) => {
          const style = getTeamStyle(idx, game.teams[idx]?.color);
          const answered = game.currentAnswers[team.id] !== undefined && game.currentAnswers[team.id] !== null;
          const bet = game.currentBets[team.id] || 0;

          if (team.points <= 0) return null;

          return (
            <div key={team.id} className={`rounded-lg ${style.card} p-4 shadow-md`}>
              <div className="flex items-center justify-between mb-3">
                <p className={`font-display text-sm font-semibold`}>{team.name}</p>
                <span className="text-xs opacity-80">Aposta: {bet}</span>
              </div>
              {answered && !editing[team.id] ? (
                <div className="flex items-center justify-between gap-2">
                  <p className={`font-display text-sm font-semibold flex items-center gap-1`}>
                    {game.currentAnswers[team.id] ? (
                      <><Check className="w-4 h-4" /> Respondeu: Verdadeiro</>
                    ) : (
                      <><X className="w-4 h-4" /> Respondeu: Falso</>
                    )}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing(p => ({ ...p, [team.id]: true }))}
                    className="h-7 px-2 text-xs hover:bg-white/20 hover:text-current"
                  >
                    <Pencil className="w-3 h-3 mr-1" /> Editar
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { submitAnswer(team.id, true); setEditing(p => ({ ...p, [team.id]: false })); }}
                    className="flex-1 border-0 bg-white text-green-700 hover:bg-green-50 hover:text-green-800"
                  >
                    <Check className="w-4 h-4 mr-1" /> Verdadeiro
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { submitAnswer(team.id, false); setEditing(p => ({ ...p, [team.id]: false })); }}
                    className="flex-1 border-0 bg-white text-red-700 hover:bg-red-50 hover:text-red-800"
                  >
                    <X className="w-4 h-4 mr-1" /> Falso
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

export default AnsweringPhase;
