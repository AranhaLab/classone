import { useState } from 'react';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Coins, Check, X, Pencil, Eye, Undo2, History } from 'lucide-react';
import { getTeamStyle } from '@/lib/teamStyles';
import StatementFullscreenModal from './StatementFullscreenModal';

const BettingPhase = () => {
  const { game, placeBet, submitAnswer, revealResult, editRound, cancelEditRound } = useGame();
  const activeTeams = game.teams.filter(t => t.points > 0);
  const readyCount = activeTeams.filter(
    t => game.currentBets[t.id] !== undefined && game.currentAnswers[t.id] !== undefined && game.currentAnswers[t.id] !== null,
  ).length;
  const allReady = activeTeams.length > 0 && readyCount === activeTeams.length;
  const [bets, setBets] = useState<Record<number, string>>(
    () => Object.fromEntries(Object.entries(game.currentBets).map(([k, v]) => [k, String(v)])),
  );
  const [editingBet, setEditingBet] = useState<Record<number, boolean>>({});
  const played = game.teams[0]?.history.length || 0;
  const canGoBack = game.currentRound > 0 && game.currentRound - 1 < played;
  const [editingAnswer, setEditingAnswer] = useState<Record<number, boolean>>({});

  const handleBet = (teamId: number) => {
    const amount = parseInt(bets[teamId] || '0');
    const team = game.teams.find(t => t.id === teamId)!;
    if (amount >= 1 && amount <= team.points) {
      placeBet(teamId, amount);
      setEditingBet(p => ({ ...p, [teamId]: false }));
    }
  };

  return (
    <div className="space-y-4">
      {game.editing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-primary bg-primary/10 px-4 py-3 text-sm">
          <span className="flex items-center gap-2 font-medium">
            <History className="w-4 h-4 text-primary" /> Corrigindo a rodada {game.currentRound + 1}. Ajuste a aposta e a resposta e exiba a resposta para salvar.
          </span>
          <Button size="sm" variant="outline" onClick={cancelEditRound}>Cancelar correção</Button>
        </div>
      )}
      <StatementFullscreenModal
        statement={game.statements[game.currentRound]}
        roundNumber={game.currentRound + 1}
      >
        <div className="rounded-xl bg-primary text-[#313841] p-6 text-center shadow-md">
          <p className="text-xs font-display font-semibold uppercase tracking-wider mb-2 opacity-75">
            Afirmação #{game.currentRound + 1}
          </p>
          {game.statements[game.currentRound].contentType === 'code' ? (
            <pre className="text-left text-sm font-mono bg-white/90 text-[#313841] rounded-md p-3 overflow-x-auto whitespace-pre">
              <code>{game.statements[game.currentRound].text}</code>
            </pre>
          ) : (
            <p className="text-lg font-medium leading-relaxed">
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
          const style = getTeamStyle(idx, game.teams[idx]?.color);
          const hasBet = game.currentBets[team.id] !== undefined;
          const answer = game.currentAnswers[team.id];
          const hasAnswered = answer !== undefined && answer !== null;

          if (team.points <= 0) return (
            <div key={team.id} className={`rounded-lg ${style.card} p-4 shadow-md opacity-50`}>
              <p className={`font-display text-sm font-semibold`}>{team.name}</p>
              <p className="text-xs opacity-80">Eliminada (0 pontos)</p>
            </div>
          );

          return (
            <div key={team.id} className={`rounded-lg ${style.card} p-4 shadow-md space-y-3`}>
              <div className="flex items-center justify-between">
                <p className={`font-display text-sm font-semibold`}>{team.name}</p>
                <span className="text-xs opacity-80">{team.points} pts</span>
              </div>

              {/* Aposta */}
              <div>
                <p className="text-[10px] uppercase tracking-wider opacity-75 font-display mb-1">Aposta</p>
                {hasBet && !editingBet[team.id] ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Coins className={`w-4 h-4`} />
                      <span className={`font-display font-bold`}>
                        {game.currentBets[team.id]} pontos
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setBets(p => ({ ...p, [team.id]: String(game.currentBets[team.id]) }));
                        setEditingBet(p => ({ ...p, [team.id]: true }));
                      }}
                      className="h-7 px-2 text-xs hover:bg-white/20 hover:text-current"
                    >
                      <Pencil className="w-3 h-3 mr-1" /> Editar
                    </Button>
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
                      onKeyDown={e => { if (e.key === 'Enter') handleBet(team.id); }}
                      className="h-9 border-0 bg-white text-[#313841] placeholder:text-[#3a4750]/60"
                    />
                    <Button size="sm" onClick={() => handleBet(team.id)} className="shrink-0 bg-[#313841] text-white hover:bg-[#3a4750]">
                      {hasBet ? 'Salvar' : 'Apostar'}
                    </Button>
                  </div>
                )}
              </div>

              {/* Resposta */}
              <div>
                <p className="text-[10px] uppercase tracking-wider opacity-75 font-display mb-1">Resposta</p>
                {hasAnswered && !editingAnswer[team.id] ? (
                  <div className="flex items-center justify-between gap-2">
                    <p className={`font-display text-sm font-semibold flex items-center gap-1`}>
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
                      onClick={() => { submitAnswer(team.id, true); setEditingAnswer(p => ({ ...p, [team.id]: false })); }}
                      className="flex-1 border-0 bg-white text-green-700 hover:bg-green-50 hover:text-green-800"
                    >
                      <Check className="w-4 h-4 mr-1" /> Verdadeiro
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { submitAnswer(team.id, false); setEditingAnswer(p => ({ ...p, [team.id]: false })); }}
                      className="flex-1 border-0 bg-white text-red-700 hover:bg-red-50 hover:text-red-800"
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

      <div className="flex flex-col items-center gap-2 pt-2">
        <Button
          size="lg"
          onClick={revealResult}
          disabled={!allReady}
          className="font-display gap-2 px-10"
        >
          <Eye className="w-5 h-5" /> Exibir resposta
        </Button>
        {canGoBack && (
          <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground" onClick={() => editRound(game.currentRound - 1)}>
            <Undo2 className="w-4 h-4" /> Voltar e corrigir a rodada {game.currentRound}
          </Button>
        )}
        <p className="text-xs text-muted-foreground">
          {allReady
            ? 'Todas as equipes apostaram e responderam.'
            : `${readyCount} de ${activeTeams.length} equipes prontas (aposta + resposta).`}
        </p>
      </div>
    </div>
  );
};

export default BettingPhase;
