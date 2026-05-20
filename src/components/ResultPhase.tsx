import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { Check, X, ArrowRight, Pencil } from 'lucide-react';
import StatementFullscreenModal from './StatementFullscreenModal';

const teamStyles = [
  { text: 'text-team-1', bg: 'bg-team-1/10', border: 'border-team-1' },
  { text: 'text-team-2', bg: 'bg-team-2/10', border: 'border-team-2' },
  { text: 'text-team-3', bg: 'bg-team-3/10', border: 'border-team-3' },
  { text: 'text-team-4', bg: 'bg-team-4/10', border: 'border-team-4' },
];

const ResultPhase = () => {
  const { game, nextRound, editAnswers } = useGame();
  const statement = game.statements[game.currentRound];
  const isLast = game.currentRound >= game.statements.length - 1;

  return (
    <div className="space-y-4">
      <StatementFullscreenModal
        statement={statement}
        roundNumber={game.currentRound + 1}
        showAnswer
        showJustification
      >
        <div className={`rounded-xl border p-6 text-center ${
          statement.isTrue 
            ? 'border-green-500/50 bg-green-500/10' 
            : 'border-red-500/50 bg-red-500/10'
        }`}>
          <p className="text-xs font-display uppercase tracking-wider mb-2 text-muted-foreground">
            Afirmação #{game.currentRound + 1}
          </p>
          {statement.contentType === 'code' ? (
            <pre className="text-left text-sm font-mono bg-background/60 border border-border rounded-md p-3 overflow-x-auto whitespace-pre mb-3">
              <code>{statement.text}</code>
            </pre>
          ) : (
            <p className="text-lg font-medium text-foreground mb-3">"{statement.text}"</p>
          )}
          <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-display text-sm ${
            statement.isTrue 
              ? 'bg-green-500/20 text-green-400' 
              : 'bg-red-500/20 text-red-400'
          }`}>
            {statement.isTrue ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
            {statement.isTrue ? 'VERDADEIRO' : 'FALSO'}
          </div>
          {statement.justification && statement.justification.trim().length > 0 && (
            <p className="mt-4 text-sm text-muted-foreground italic max-w-2xl mx-auto">
              {statement.justification}
            </p>
          )}
        </div>
      </StatementFullscreenModal>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {game.teams.map(team => {
          const style = teamStyles[team.id - 1];
          const bet = game.currentBets[team.id] || 0;
          const answer = game.currentAnswers[team.id];
          const correct = answer === statement.isTrue;

          if (team.points <= 0 && bet === 0) return null;

          return (
            <div key={team.id} className={`rounded-lg border ${style.border} ${style.bg} p-4`}>
              <p className={`font-display text-sm ${style.text} mb-2`}>{team.name}</p>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  Apostou {bet} → {answer ? 'Verdadeiro' : 'Falso'}
                </span>
                <span className={`font-display font-bold ${correct ? 'text-green-400' : 'text-red-400'}`}>
                  {correct ? `+${bet}` : `-${bet}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-center gap-2 pt-2">
        <Button onClick={editAnswers} variant="outline" size="lg" className="font-display gap-2">
          <Pencil className="w-4 h-4" /> Editar Respostas
        </Button>
        <Button onClick={nextRound} size="lg" className="font-display gap-2">
          {isLast ? 'Ver Resultado Final' : 'Próxima Rodada'}
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

export default ResultPhase;
