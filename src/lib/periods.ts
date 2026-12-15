/** Divisão da disciplina (turma) em períodos: 1º Trimestre, 2º Trimestre... */
export type PeriodKind = 'bimestre' | 'trimestre' | 'semestre' | 'modulo' | 'etapa';

export const PERIOD_KIND_LABEL: Record<PeriodKind, { one: string; many: string }> = {
  bimestre: { one: 'Bimestre', many: 'Bimestres' },
  trimestre: { one: 'Trimestre', many: 'Trimestres' },
  semestre: { one: 'Semestre', many: 'Semestres' },
  modulo: { one: 'Módulo', many: 'Módulos' },
  etapa: { one: 'Etapa', many: 'Etapas' },
};

/** Sugestão de quantidade ao escolher o tipo. */
export const PERIOD_DEFAULT_COUNT: Record<PeriodKind, number> = { bimestre: 4, trimestre: 2, semestre: 2, modulo: 2, etapa: 3 };

export interface PeriodConfig { period_kind?: PeriodKind | null; period_count?: number | null }

export const hasPeriods = (c: PeriodConfig | null | undefined): c is { period_kind: PeriodKind; period_count: number } =>
  !!c?.period_kind && !!c.period_count && c.period_count > 0;

export const periodName = (c: PeriodConfig, n: number) =>
  hasPeriods(c) ? `${n}º ${PERIOD_KIND_LABEL[c.period_kind].one}` : `Período ${n}`;

export const periodList = (c: PeriodConfig | null | undefined) =>
  hasPeriods(c) ? Array.from({ length: c.period_count }, (_, i) => i + 1) : [];

/** Resumo da divisão: "2 Trimestres". */
export const periodSummary = (c: PeriodConfig | null | undefined) =>
  hasPeriods(c) ? `${c.period_count} ${c.period_count === 1 ? PERIOD_KIND_LABEL[c.period_kind].one : PERIOD_KIND_LABEL[c.period_kind].many}` : 'Sem divisão';
