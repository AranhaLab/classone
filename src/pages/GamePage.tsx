import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import Scoreboard from '@/components/Scoreboard';
import BettingPhase from '@/components/BettingPhase';
import AnsweringPhase from '@/components/AnsweringPhase';
import ResultPhase from '@/components/ResultPhase';
import GameHistory from '@/components/GameHistory';
import CountdownTimer from '@/components/CountdownTimer';
import { ClipboardCheck, RotateCcw, Home } from 'lucide-react';

const GamePage = () => {
  const navigate = useNavigate();
  const { game, resetGame } = useGame();

  useEffect(() => {
    if (game.phase === 'setup' || game.statements.length === 0) navigate('/');
    if (game.phase === 'finished') navigate('/results');
  }, [game.phase, game.statements.length, navigate]);

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <div className="max-w-3xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <span className="text-lg">👨‍🏫</span>
            <h1 className="font-display text-lg text-primary">Mestre Do Quiz</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="font-display text-sm text-muted-foreground">
              Rodada <span className="text-foreground">{game.currentRound + 1}</span>
              <span className="text-muted-foreground">/{game.statements.length}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => navigate('/')}
            >
              <Home className="w-3.5 h-3.5" /> Início
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="font-display gap-1.5 text-xs"
              onClick={() => { resetGame(); navigate('/'); }}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Novo Jogo
            </Button>
          </div>
        </div>

        {/* Progress */}
        <div className="w-full h-1 bg-secondary rounded-full mb-6 overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${((game.currentRound) / game.statements.length) * 100}%` }}
          />
        </div>

        {/* Scoreboard */}
        <div className="mb-6">
          <Scoreboard />
        </div>

        {/* Timer + Current Phase */}
        {(game.phase === 'betting' || game.phase === 'answering') && (
          <div className="mb-4">
            <CountdownTimer />
          </div>
        )}

        <div className="mb-6">
          {game.phase === 'betting' && <BettingPhase />}
          {game.phase === 'answering' && <AnsweringPhase />}
          {game.phase === 'result' && <ResultPhase />}
        </div>

        {/* History */}
        <GameHistory />
        {/* Footer */}
        <div className="text-center mt-10 py-4 border-t border-border">
          <p className="text-xs text-muted-foreground">powered by <span className="font-semibold text-foreground">Vinicius Aranha</span></p>
        </div>
      </div>
    </div>
  );
};

export default GamePage;
