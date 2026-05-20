import { useState } from 'react';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Coins, Check, X, Pencil } from 'lucide-react';
import { getTeamStyle } from '@/lib/teamStyles';
import StatementFullscreenModal from './StatementFullscreenModal';

const BettingPhase = () => {
  const { game, placeBet, submitAnswer } = useGame();
  const [bets, setBets] = useState<Record<number, string>>({});
  const [editingAnswer, setEditingAnswer] = useState<Record<number, boolean>>({});

  const handleBet = (teamId: number) => {
    const amount = parseInt(bets[teamId] || '0');
    const team = game.teams.find(t => t.id === teamId)!;
    if (amount >= 1 && amount <= team.points) {
      placeBet(teamId, amount);
    }
  };

  return (
    <div className="space-y-4">
      <StatementFullscreenModal
        statement={game.statements[game.currentRound]}
        roundNumber={game.currentRound + 1}
      >
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 text-center">
          <p className="text-xs text-primary font-display uppercase tracking-wider mb-2">
            Afirmação #{game.currentRound + 1}
          </p>
          {game.statements[game.currentRound].contentType === 'code' ? (
            <pre className="text-left text-sm font-mono bg-background/60 border border-border rounded-md p-3 overflow-x-auto whitespace-pre">
              <code>{game.statements[game.currentRound].text}</code>
            </pre>
          ) : (
            <p className="text-lg font-medium text-foreground leading-relaxed">
              "{game.statements[game.currentRound].text}"
            </p>
          )}
        </div>
      </StatementFullscreenModal>

      <div className="text-center">
        <h2 className="font-display text-xl text-primary mb-1">
          Apostas & Respostas
        </h2>
        <p className="text-sm text-muted-foreground">
          Cada equipe define sua aposta e responde Verdadeiro ou Falso
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {game.teams.map((team, idx) => {
          const style = getTeamStyle(idx);
          const hasBet = game.currentBets[team.id] !== undefined;
          const answer = game.currentAnswers[team.id];
          const hasAnswered = answer !== undefined && answer !== null;

          if (team.points <= 0) return (
            <div key={team.id} className={`rounded-lg border ${style.border} ${style.bg} p-4 opacity-50`}>
              <p className={`font-display text-sm ${style.text}`}>{team.name}</p>
              <p className="text-xs text-muted-foreground">Eliminada (0 pontos)</p>
            </div>
          );

          return (
            <div key={team.id} className={`rounded-lg border ${style.border} ${style.bg} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <p className={`font-display text-sm ${style.text}`}>{team.name}</p>
                <span className="text-xs text-muted-foreground">{team.points} pts</span>
              </div>

              {/* Aposta */}
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-display mb-1">Aposta</p>
                {hasBet ? (
                  <div className="flex items-center gap-2">
                    <Coins className={`w-4 h-4 ${style.text}`} />
                    <span className={`font-display font-bold ${style.text}`}>
                      {game.currentBets[team.id]} pontos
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
                    <Button size="sm" onClick={() => handleBet(team.id)} className="shrink-0">
                      Apostar
                    </Button>
                  </div>
                )}
              </div>

              {/* Resposta */}
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-display mb-1">Resposta</p>
                {hasAnswered && !editingAnswer[team.id] ? (
                  <div className="flex items-center justify-between gap-2">
                    <p className={`font-display text-sm ${style.text} flex items-center gap-1`}>
                      {answer ? (
                        <><Check className="w-4 h-4" /> Verdadeiro</>
                      ) : (
                        <><X className="w-4 h-4" /> Falso</>
                      )}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingAnswer(p => ({ ...p, [team.id]: true }))}
                      className="h-7 px-2 text-xs"
                    >
                      <Pencil className="w-3 h-3 mr-1" /> Editar
                    </Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { submitAnswer(team.id, true); setEditingAnswer(p => ({ ...p, [team.id]: false })); }}
                      className="flex-1 border-green-500/50 text-green-400 hover:bg-green-500/10"
                    >
                      <Check className="w-4 h-4 mr-1" /> Verdadeiro
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { submitAnswer(team.id, false); setEditingAnswer(p => ({ ...p, [team.id]: false })); }}
                      className="flex-1 border-red-500/50 text-red-400 hover:bg-red-500/10"
                    >
                      <X className="w-4 h-4 mr-1" /> Falso
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default BettingPhase;
