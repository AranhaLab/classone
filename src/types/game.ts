export interface Statement {
  id: number;
  text: string;
  isTrue: boolean;
  justification?: string;
  contentType?: 'text' | 'code';
}

export interface TeamRound {
  statementId: number;
  bet: number;
  answer: boolean; // what the team answered
  correct: boolean;
  pointsAfter: number;
}

export interface Team {
  id: number;
  name: string;
  /** Cor escolhida (índice da paleta); sem ela, a cor segue a posição. */
  color?: number;
  points: number;
  history: TeamRound[];
}

export interface GameState {
  teams: Team[];
  statements: Statement[];
  currentRound: number; // 0-indexed, -1 means not started
  phase: 'setup' | 'betting' | 'answering' | 'result' | 'finished';
  currentTeamIndex: number; // which team is acting (0-3)
  currentBets: Record<number, number>; // teamId -> bet amount for current round
  currentAnswers: Record<number, boolean | null>; // teamId -> answer for current round
  /** Partida ligada a uma turma (quiz ao vivo): as notas são lançadas no fim. */
  liveSessionId?: string | null;
  /** Pontos de cada equipe no início da partida (base para recalcular ao editar rodadas). */
  startPoints?: Record<number, number>;
  /** Editando uma rodada já jogada: para onde voltar ao terminar a correção. */
  editing?: {
    resumeRound: number;
    resumePhase: GameState['phase'];
    resumeBets: Record<number, number>;
    resumeAnswers: Record<number, boolean | null>;
    /** Histórico completo de cada equipe antes da edição. */
    fullHistory: Record<number, TeamRound[]>;
  } | null;
}
