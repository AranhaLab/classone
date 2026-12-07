import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { Check, X, ArrowRight, Pencil, Eye } from 'lucide-react';
import StatementFullscreenModal from './StatementFullscreenModal';
import AnswerRevealModal from './AnswerRevealModal';
import { getTeamStyle } from '@/lib/teamStyles';

const ResultPhase = () => {
  const { game, nextRound, editAnswers } = useGame();
  const statement = game.statements[game.currentRound];
  const isLast = game.currentRound >= game.statements.length - 1;
  // Abre sozinho ao clicar em "Exibir resposta" (entrada nesta fase).
  const [revealOpen, setRevealOpen] = useState(true);

  return (
    <div className="space-y-4">
      <AnswerRevealModal
        open={revealOpen}
        onOpenChange={setRevealOpen}
        statement={statement}
        roundNumber={game.currentRound + 1}
      />
      <StatementFullscreenModal
        statement={statement}
        roundNumber={game.currentRound + 1}
        showAnswer
        showJustification
      >
        <div className={`rounded-xl p-6 text-center text-white shadow-md ${
          statement.isTrue ? "bg-green-600" : "bg-red-600"
        }`}>
          <p className="text-xs font-display font-semibold uppercase tracking-wider mb-2 text-white/80">
            Afirmação #{game.currentRound + 1}
          </p>
          {statement.contentType === 'code' ? (
            <pre className="text-left text-sm font-mono bg-white/90 text-[#313841] rounded-md p-3 overflow-x-auto whitespace-pre mb-3">
              <code>{statement.text}</code>
            </pre>
          ) : (
            <p className="text-lg font-medium mb-3">"{statement.text}"</p>
          )}
          <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white font-display text-sm font-bold ${
            statement.isTrue ? "text-green-700" : "text-red-700"
          }`}>
            {statement.isTrue ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
            {statement.isTrue ? 'VERDADEIRO' : 'FALSO'}
          </div>
          {statement.justification && statement.justification.trim().length > 0 && (
            <p className="mt-4 text-sm text-white/90 italic max-w-2xl mx-auto">
              {statement.justification}
            </p>
          )}
        </div>
      </StatementFullscreenModal>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {game.teams.map((team, idx) => {
          const style = getTeamStyle(idx, game.teams[idx]?.color);
          const bet = game.currentBets[team.id] || 0;
          const answer = game.currentAnswers[team.id];
          const correct = answer === statement.isTrue;

          if (team.points <= 0 && bet === 0) return null;

          return (
            <div key={team.id} className={`rounded-lg ${style.card} p-4 shadow-md`}>
              <p className="font-display text-sm font-semibold mb-2">{team.name}</p>
              <div className="flex items-center justify-between">
                <span className="text-sm opacity-85">
                  Apostou {bet} → {answer ? 'Verdadeiro' : 'Falso'}
                </span>
                <span className={`rounded-full bg-white px-3 py-0.5 font-display font-bold ${correct ? 'text-green-700' : 'text-red-700'}`}>
                  {correct ? `+${bet}` : `-${bet}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-center gap-2 pt-2">
        <Button onClick={() => setRevealOpen(true)} variant="outline" size="lg" className="font-display gap-2">
          <Eye className="w-4 h-4" /> Ver resposta
        </Button>
        <Button onClick={editAnswers} variant="outline" size="lg" className="font-display gap-2">
          <Pencil className="w-4 h-4" /> Editar Respostas
        </Button>
        <Button onClick={nextRound} size="lg" className="font-display gap-2">
          {game.editing ? 'Salvar correção' : isLast ? 'Ver Resultado Final' : 'Próxima Rodada'}
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

export default ResultPhase;
