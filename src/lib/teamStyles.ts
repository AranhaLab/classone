// Dynamic team style helper — supports up to 8 teams, wraps with modulo.
// `card`: card de cor sólida da equipe, com texto claro ou escuro conforme o tom do fundo.
// `text`/`border`: cor da equipe para usar fora do card (ex.: cabeçalho do histórico).
const TEAM_STYLES = [
  { card: 'bg-team-solid-1 text-team-on-1', border: 'border-team-1', text: 'text-team-1' },
  { card: 'bg-team-solid-2 text-team-on-2', border: 'border-team-2', text: 'text-team-2' },
  { card: 'bg-team-solid-3 text-team-on-3', border: 'border-team-3', text: 'text-team-3' },
  { card: 'bg-team-solid-4 text-team-on-4', border: 'border-team-4', text: 'text-team-4' },
  { card: 'bg-team-solid-5 text-team-on-5', border: 'border-team-5', text: 'text-team-5' },
  { card: 'bg-team-solid-6 text-team-on-6', border: 'border-team-6', text: 'text-team-6' },
  { card: 'bg-team-solid-7 text-team-on-7', border: 'border-team-7', text: 'text-team-7' },
  { card: 'bg-team-solid-8 text-team-on-8', border: 'border-team-8', text: 'text-team-8' },
];

/** Estilo da equipe. `color` é a cor escolhida (índice da paleta); sem ela, usa a posição da equipe. */
export function getTeamStyle(index: number, color?: number | null) {
  const i = color ?? index;
  return TEAM_STYLES[((i % TEAM_STYLES.length) + TEAM_STYLES.length) % TEAM_STYLES.length];
}

/** Nome de cada cor da paleta (mesma ordem dos estilos). */
export const TEAM_COLOR_NAMES = ['Azul', 'Verde', 'Laranja', 'Vermelha', 'Roxa', 'Ciano', 'Coral', 'Dourada'];
export const TEAM_COLOR_COUNT = TEAM_STYLES.length;

/** Se o nome ainda é um nome padrão ("Equipe Azul"), troca pelo nome da nova cor. */
export function renameForColor(name: string, color: number) {
  return DEFAULT_TEAM_NAMES.includes(name) ? DEFAULT_TEAM_NAMES[color % DEFAULT_TEAM_NAMES.length] : name;
}

const DEFAULT_TEAM_NAMES = [
  'Equipe Azul', 'Equipe Verde', 'Equipe Laranja', 'Equipe Vermelha',
  'Equipe Roxa', 'Equipe Ciano', 'Equipe Coral', 'Equipe Dourada',
];

export function getDefaultTeamName(index: number) {
  return DEFAULT_TEAM_NAMES[index % DEFAULT_TEAM_NAMES.length];
}
