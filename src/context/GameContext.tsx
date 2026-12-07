import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { GameState, Statement, Team, TeamRound } from '@/types/game';
import { getDefaultTeamName, renameForColor } from '@/lib/teamStyles';

/** Recalcula pontos e acertos do histórico a partir dos pontos iniciais. */
function replay(teams: Team[], statements: Statement[], startPoints: Record<number, number>): Team[] {
  return teams.map(team => {
    let points = startPoints[team.id] ?? 100;
    const history = team.history.map((h, i) => {
      const statement = statements[i];
      const correct = h.answer === statement?.isTrue;
      points = Math.max(0, points + (correct ? h.bet : -h.bet));
      return { ...h, correct, pointsAfter: points };
    });
    return { ...team, points, history };
  });
}

const createDefaultTeams = (count: number): Team[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    color: i,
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
  /** Volta para uma rodada já jogada para corrigir aposta e resposta. */
  editRound: (round: number) => void;
  /** Desiste da correção e volta para onde a partida estava. */
  cancelEditRound: () => void;
  /** Liga a partida a uma sessão de quiz da turma (ou desliga com null). */
  setLiveSession: (id: string | null) => void;
  /** Recria as equipes com estes nomes (mantém pontos iniciais de 100). */
  loadTeams: (names: string[], colors?: (number | null | undefined)[]) => void;
  updateTeamColor: (teamId: number, color: number) => void;
}

const GameContext = createContext<GameContextType | null>(null);

export const useGame = () => {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
};

/** Onde a partida por equipes fica salva no navegador. */
export const GAME_STORAGE_KEY = 'classone.game';

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // A partida fica salva no navegador: recarregar a página ou sair e voltar continua de onde parou.
  // Só zera ao clicar em "Novo jogo" (resetGame).
  const [game, setGame] = useState<GameState>(() => {
    const blank: GameState = {
      teams: createDefaultTeams(4),
      statements: [],
      currentRound: -1,
      phase: 'setup',
      currentTeamIndex: 0,
      currentBets: {},
      currentAnswers: {},
      liveSessionId: null,
    };
    try {
      const saved = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) || 'null');
      return saved && Array.isArray(saved.teams) && Array.isArray(saved.statements) ? { ...blank, ...saved } : blank;
    } catch {
      return blank;
    }
  });

  useEffect(() => {
    try { localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(game)); } catch { /* cheio ou bloqueado */ }
  }, [game]);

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
      startPoints: Object.fromEntries(prev.teams.map(t => [t.id, t.points])),
      editing: null,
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
      // Terminou de corrigir uma rodada antiga: grava e recalcula tudo, depois volta.
      if (prev.editing) {
        const ed = prev.editing;
        const r = prev.currentRound;
        const statement = prev.statements[r];
        const merged = prev.teams.map(team => {
          const full = ed.fullHistory[team.id] || [];
          const bet = prev.currentBets[team.id] || 0;
          const answer = prev.currentAnswers[team.id] ?? full[r]?.answer ?? false;
          const entry: TeamRound = { statementId: statement.id, bet, answer, correct: false, pointsAfter: 0 };
          return { ...team, history: [...full.slice(0, r), entry, ...full.slice(r + 1)] };
        });
        const teams = replay(merged, prev.statements, prev.startPoints || {});
        const stillPlaying = teams.filter(t => t.points > 0).length > 1;
        const finished = ed.resumePhase === 'finished' || ed.resumeRound >= prev.statements.length || !stillPlaying;
        return {
          ...prev,
          teams,
          editing: null,
          currentRound: ed.resumeRound,
          phase: finished ? 'finished' : ed.resumePhase === 'result' ? 'betting' : ed.resumePhase,
          currentBets: ed.resumeBets,
          currentAnswers: ed.resumeAnswers,
        };
      }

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

  const editRound = useCallback((round: number) => {
    setGame(prev => {
      const played = prev.teams[0]?.history.length || 0;
      if (round < 0 || round >= played) return prev;
      // Se já estava corrigindo, parte do estado original.
      const base = prev.editing
        ? { round: prev.editing.resumeRound, phase: prev.editing.resumePhase, bets: prev.editing.resumeBets, answers: prev.editing.resumeAnswers, full: prev.editing.fullHistory }
        : { round: prev.currentRound, phase: prev.phase, bets: prev.currentBets, answers: prev.currentAnswers, full: Object.fromEntries(prev.teams.map(t => [t.id, t.history])) };
      // Equipes com os pontos de antes da rodada escolhida.
      const truncated = replay(
        prev.teams.map(t => ({ ...t, history: (base.full[t.id] || []).slice(0, round) })),
        prev.statements,
        prev.startPoints || {},
      );
      const bets: Record<number, number> = {};
      const answers: Record<number, boolean | null> = {};
      prev.teams.forEach(t => {
        const h = (base.full[t.id] || [])[round];
        if (h) { bets[t.id] = h.bet; answers[t.id] = h.answer; }
      });
      return {
        ...prev,
        teams: truncated,
        currentRound: round,
        phase: 'betting',
        currentBets: bets,
        currentAnswers: answers,
        editing: { resumeRound: base.round, resumePhase: base.phase, resumeBets: base.bets, resumeAnswers: base.answers, fullHistory: base.full },
      };
    });
  }, []);

  const cancelEditRound = useCallback(() => {
    setGame(prev => {
      if (!prev.editing) return prev;
      const ed = prev.editing;
      const teams = replay(prev.teams.map(t => ({ ...t, history: ed.fullHistory[t.id] || [] })), prev.statements, prev.startPoints || {});
      return { ...prev, teams, editing: null, currentRound: ed.resumeRound, phase: ed.resumePhase, currentBets: ed.resumeBets, currentAnswers: ed.resumeAnswers };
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
      editing: null,
    }));
  }, []);

  const setLiveSession = useCallback((id: string | null) => {
    setGame(prev => ({ ...prev, liveSessionId: id }));
  }, []);

  const loadTeams = useCallback((names: string[], colors?: (number | null | undefined)[]) => {
    if (names.length < 2) return;
    setGame(prev => ({
      ...prev,
      teams: names.slice(0, 8).map((name, i) => ({ id: i + 1, name: name || getDefaultTeamName(i), color: colors?.[i] ?? i, points: 100, history: [] })),
    }));
  }, []);

  const updateTeamColor = useCallback((teamId: number, color: number) => {
    setGame(prev => ({
      ...prev,
      teams: prev.teams.map(t => (t.id === teamId ? { ...t, color, name: renameForColor(t.name, color) } : t)),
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
      const used = new Set(prev.teams.map((t, i) => t.color ?? i));
      const color = [0, 1, 2, 3, 4, 5, 6, 7].find(c => !used.has(c)) ?? prev.teams.length;
      const newTeam: Team = {
        id: newId,
        color,
        name: getDefaultTeamName(color),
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
      revealResult, nextRound, resetGame, updateTeamName, updateTeamColor, updateTeamPoints, addTeam, removeTeam,
      editAnswers, editRound, cancelEditRound, setLiveSession, loadTeams,
    }}>
      {children}
    </GameContext.Provider>
  );
};
