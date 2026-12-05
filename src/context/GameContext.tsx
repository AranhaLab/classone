import React, { createContext, useContext, useState, useCallback } from 'react';
import { GameState, Statement, Team } from '@/types/game';
import { getDefaultTeamName } from '@/lib/teamStyles';

const createDefaultTeams = (count: number): Team[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: getDefaultTeamName(i),
    points: 100,
    history: [],
  }));

interface GameContextType {
  game: GameState;
  setStatements: (s: Statement[]) => void;
  startGame: (statements?: Statement[]) => void;
  placeBet: (teamId: number, amount: number) => void;
  submitAnswer: (teamId: number, answer: boolean) => void;
  revealResult: () => void;
  nextRound: () => void;
  resetGame: () => void;
  updateTeamName: (teamId: number, name: string) => void;
  updateTeamPoints: (teamId: number, points: number) => void;
  addTeam: () => void;
  removeTeam: (teamId: number) => void;
  editAnswers: () => void;
  /** Liga a partida a uma sessão de quiz da turma (ou desliga com null). */
  setLiveSession: (id: string | null) => void;
  /** Recria as equipes com estes nomes (mantém pontos iniciais de 100). */
  loadTeams: (names: string[]) => void;
}

const GameContext = createContext<GameContextType | null>(null);

export const useGame = () => {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
};

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [game, setGame] = useState<GameState>({
    teams: createDefaultTeams(4),
    statements: [],
    currentRound: -1,
    phase: 'setup',
    currentTeamIndex: 0,
    currentBets: {},
    currentAnswers: {},
    liveSessionId: null,
  });

  const setStatements = useCallback((statements: Statement[]) => {
    setGame(prev => ({ ...prev, statements }));
  }, []);

  const startGame = useCallback((statements?: Statement[]) => {
    setGame(prev => ({
      ...prev,
      statements: statements && statements.length > 0 ? statements : prev.statements,
      currentRound: 0,
      phase: 'betting',
      currentBets: {},
      currentAnswers: {},
      teams: prev.teams.map(t => ({ ...t, history: [] })),
    }));
  }, []);

  const placeBet = useCallback((teamId: number, amount: number) => {
    setGame(prev => {
      const newBets = { ...prev.currentBets, [teamId]: amount };
      return { ...prev, currentBets: newBets };
    });
  }, []);

  const submitAnswer = useCallback((teamId: number, answer: boolean) => {
    setGame(prev => {
      const newAnswers = { ...prev.currentAnswers, [teamId]: answer };
      return { ...prev, currentAnswers: newAnswers };
    });
  }, []);

  // Só mostra a resposta quando o professor clicar em "Exibir resposta".
  const revealResult = useCallback(() => {
    setGame(prev => {
      const activeTeams = prev.teams.filter(t => t.points > 0);
      const allComplete = activeTeams.every(
        t => prev.currentBets[t.id] !== undefined &&
             prev.currentAnswers[t.id] !== undefined &&
             prev.currentAnswers[t.id] !== null
      );
      return allComplete ? { ...prev, phase: 'result' } : prev;
    });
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
      const teamsWithPoints = updatedTeams.filter(t => t.points > 0);
      const isFinished =
        nextRound >= prev.statements.length ||
        teamsWithPoints.length <= 1;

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
      liveSessionId: null,
      teams: createDefaultTeams(4),
      currentRound: -1,
      phase: 'setup',
      currentBets: {},
      currentAnswers: {},
    }));
  }, []);

  const setLiveSession = useCallback((id: string | null) => {
    setGame(prev => ({ ...prev, liveSessionId: id }));
  }, []);

  const loadTeams = useCallback((names: string[]) => {
    if (names.length < 2) return;
    setGame(prev => ({
      ...prev,
      teams: names.slice(0, 8).map((name, i) => ({ id: i + 1, name: name || getDefaultTeamName(i), points: 100, history: [] })),
    }));
  }, []);

  const editAnswers = useCallback(() => {
    setGame(prev => ({ ...prev, phase: 'betting' }));
  }, []);

  const updateTeamName = useCallback((teamId: number, name: string) => {
    setGame(prev => ({
      ...prev,
      teams: prev.teams.map(t => t.id === teamId ? { ...t, name } : t),
    }));
  }, []);

  const updateTeamPoints = useCallback((teamId: number, points: number) => {
    setGame(prev => ({
      ...prev,
      teams: prev.teams.map(t => t.id === teamId ? { ...t, points: Math.max(1, points) } : t),
    }));
  }, []);

  const addTeam = useCallback(() => {
    setGame(prev => {
      if (prev.teams.length >= 8) return prev;
      const newId = Math.max(0, ...prev.teams.map(t => t.id)) + 1;
      const newTeam: Team = {
        id: newId,
        name: getDefaultTeamName(prev.teams.length),
        points: 100,
        history: [],
      };
      return { ...prev, teams: [...prev.teams, newTeam] };
    });
  }, []);

  const removeTeam = useCallback((teamId: number) => {
    setGame(prev => {
      if (prev.teams.length <= 2) return prev;
      return { ...prev, teams: prev.teams.filter(t => t.id !== teamId) };
    });
  }, []);

  return (
    <GameContext.Provider value={{
      game, setStatements, startGame, placeBet, submitAnswer,
      revealResult, nextRound, resetGame, updateTeamName, updateTeamPoints, addTeam, removeTeam,
      editAnswers, setLiveSession, loadTeams,
    }}>
      {children}
    </GameContext.Provider>
  );
};
