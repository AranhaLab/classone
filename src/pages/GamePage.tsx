import { useCallback, useEffect, useState } from 'react';
import LateJoinRequests from '@/components/LateJoinRequests';
import { QuizPlayer, fetchQuizPlayers, usePolling } from '@/lib/liveQuizService';
import { useNavigate } from 'react-router-dom';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import RankingPanel from '@/components/RankingPanel';
import BettingPhase from '@/components/BettingPhase';
import AnsweringPhase from '@/components/AnsweringPhase';
import ResultPhase from '@/components/ResultPhase';
import GameHistory from '@/components/GameHistory';
import CountdownTimer from '@/components/CountdownTimer';
import { ClipboardCheck, RotateCcw, Home } from 'lucide-react';
import AppHeader from '@/components/AppHeader';

const GamePage = () => {
  const navigate = useNavigate();
  const { game, resetGame } = useGame();
  const [players, setPlayers] = useState<QuizPlayer[]>([]);
  const loadPlayers = useCallback(() => {
    if (game.liveSessionId) fetchQuizPlayers(game.liveSessionId).then(setPlayers).catch(() => {});
  }, [game.liveSessionId]);
  // Quiz da turma: verifica se chegou aluno atrasado pedindo para entrar.
  usePolling(loadPlayers, 4000, !!game.liveSessionId);

  useEffect(() => {
    if (game.phase === 'setup' || game.statements.length === 0) navigate('/gamificacao');
    if (game.phase === 'finished') navigate('/results');
  }, [game.phase, game.statements.length, navigate]);

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <AppHeader homeTo="/gamificacao">
        <div className="hidden sm:block font-display text-sm text-muted-foreground">
          Rodada <span className="text-foreground">{game.currentRound + 1}</span>
          <span className="text-muted-foreground">/{game.statements.length}</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-xs hover:bg-secondary"
          onClick={() => navigate('/gamificacao')}
        >
          <Home className="w-3.5 h-3.5" /> Início
        </Button>
        <Button
          size="sm"
          className="font-display gap-1.5 text-xs"
          onClick={() => { resetGame(); navigate('/gamificacao'); }}
        >
          <RotateCcw className="w-3.5 h-3.5" /> Novo Jogo
        </Button>
      </AppHeader>
      {game.liveSessionId && (
        <LateJoinRequests sessionId={game.liveSessionId} players={players} teams={game.teams} onChange={loadPlayers} />
      )}
      <div className="max-w-6xl mx-auto px-4 py-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <p className="sm:hidden mb-3 text-center font-display text-sm text-muted-foreground">
            Rodada <span className="text-foreground">{game.currentRound + 1}</span>/{game.statements.length}
          </p>

          {/* Progress */}
          <div className="w-full h-1 bg-secondary rounded-full mb-6 overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${((game.currentRound) / game.statements.length) * 100}%` }}
            />
          </div>

          {/* Timer + Current Phase */}
          {(game.phase === 'betting' || game.phase === 'answering') && !game.editing && (
            <div className="mb-4">
              <CountdownTimer />
            </div>
          )}

          <div className="mb-6">
            {game.phase === 'betting' && <BettingPhase key={`${game.currentRound}-${game.editing ? 'e' : 'n'}`} />}
            {game.phase === 'answering' && <AnsweringPhase />}
            {game.phase === 'result' && <ResultPhase />}
          </div>

          <div className="hidden lg:block">
            <GameHistory />
          </div>
        </div>

        {/* Ranking: na lateral no computador, abaixo da partida no celular */}
        <div className="lg:sticky lg:top-4 self-start">
          <RankingPanel />
        </div>

        <div className="lg:hidden">
          <GameHistory />
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-4">
        {/* Footer */}
        <div className="text-center mt-10 py-4 border-t border-border">
          <p className="text-xs text-muted-foreground">powered by <span className="font-semibold text-foreground">Vinicius Aranha</span></p>
        </div>
      </div>
    </div>
  );
};

export default GamePage;
