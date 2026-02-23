import React, { createContext, useContext, useState, useCallback } from 'react';
import { GameState, Statement, Team } from '@/types/game';

const DEFAULT_TEAMS: Team[] = [
  { id: 1, name: 'Equipe Azul', points: 100, history: [] },
  { id: 2, name: 'Equipe Verde', points: 100, history: [] },
  { id: 3, name: 'Equipe Laranja', points: 100, history: [] },
  { id: 4, name: 'Equipe Vermelha', points: 100, history: [] },
];

interface GameContextType {
  game: GameState;
  setStatements: (s: Statement[]) => void;
  startGame: () => void;
  placeBet: (teamId: number, amount: number) => void;
  submitAnswer: (teamId: number, answer: boolean) => void;
  revealResult: () => void;
  nextRound: () => void;
  resetGame: () => void;
  updateTeamName: (teamId: number, name: string) => void;
}

const GameContext = createContext<GameContextType | null>(null);

export const useGame = () => {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
};

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [game, setGame] = useState<GameState>({
    teams: DEFAULT_TEAMS.map(t => ({ ...t })),
    statements: [],
    currentRound: -1,
    phase: 'setup',
    currentTeamIndex: 0,
    currentBets: {},
    currentAnswers: {},
  });

  const setStatements = useCallback((statements: Statement[]) => {
    setGame(prev => ({ ...prev, statements }));
  }, []);

  const startGame = useCallback(() => {
    setGame(prev => ({
      ...prev,
      currentRound: 0,
      phase: 'betting',
      currentBets: {},
      currentAnswers: {},
      teams: prev.teams.map(t => ({ ...t, points: 100, history: [] })),
    }));
  }, []);

  const placeBet = useCallback((teamId: number, amount: number) => {
    setGame(prev => {
      const newBets = { ...prev.currentBets, [teamId]: amount };
      const allBetsPlaced = prev.teams.every(t => newBets[t.id] !== undefined);
      return {
        ...prev,
        currentBets: newBets,
        phase: allBetsPlaced ? 'answering' : 'betting',
      };
    });
  }, []);

  const submitAnswer = useCallback((teamId: number, answer: boolean) => {
    setGame(prev => {
      const newAnswers = { ...prev.currentAnswers, [teamId]: answer };
      const allAnswered = prev.teams.every(t => newAnswers[t.id] !== null && newAnswers[t.id] !== undefined);
      return {
        ...prev,
        currentAnswers: newAnswers,
        phase: allAnswered ? 'result' : 'answering',
      };
    });
  }, []);

  const revealResult = useCallback(() => {
    // This is called to process results - we actually process in nextRound
  }, []);

  const nextRound = useCallback(() => {
    setGame(prev => {
      const statement = prev.statements[prev.currentRound];
      const updatedTeams = prev.teams.map(team => {
        const bet = prev.currentBets[team.id] || 0;
        const answer = prev.currentAnswers[team.id];
        const correct = answer === statement.isTrue;
        const pointChange = correct ? bet : -bet;
        const newPoints = Math.max(0, team.points + pointChange);
        return {
          ...team,
          points: newPoints,
          history: [...team.history, {
            statementId: statement.id,
            bet,
            answer: answer!,
            correct,
            pointsAfter: newPoints,
          }],
        };
      });

      const nextRound = prev.currentRound + 1;
      const isFinished = nextRound >= prev.statements.length;

      return {
        ...prev,
        teams: updatedTeams,
        currentRound: nextRound,
        phase: isFinished ? 'finished' : 'betting',
        currentBets: {},
        currentAnswers: {},
      };
    });
  }, []);

  const resetGame = useCallback(() => {
    setGame(prev => ({
      ...prev,
      teams: DEFAULT_TEAMS.map(t => ({ ...t })),
      currentRound: -1,
      phase: 'setup',
      currentBets: {},
      currentAnswers: {},
    }));
  }, []);

  const updateTeamName = useCallback((teamId: number, name: string) => {
    setGame(prev => ({
      ...prev,
      teams: prev.teams.map(t => t.id === teamId ? { ...t, name } : t),
    }));
  }, []);

  return (
    <GameContext.Provider value={{
      game, setStatements, startGame, placeBet, submitAnswer,
      revealResult, nextRound, resetGame, updateTeamName,
    }}>
      {children}
    </GameContext.Provider>
  );
};
