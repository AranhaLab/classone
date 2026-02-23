// Dynamic team style helper — supports up to 8 teams, wraps with modulo
const TEAM_STYLES = [
  { bg: 'bg-team-1/10', border: 'border-team-1', text: 'text-team-1' },
  { bg: 'bg-team-2/10', border: 'border-team-2', text: 'text-team-2' },
  { bg: 'bg-team-3/10', border: 'border-team-3', text: 'text-team-3' },
  { bg: 'bg-team-4/10', border: 'border-team-4', text: 'text-team-4' },
  { bg: 'bg-team-5/10', border: 'border-team-5', text: 'text-team-5' },
  { bg: 'bg-team-6/10', border: 'border-team-6', text: 'text-team-6' },
  { bg: 'bg-team-7/10', border: 'border-team-7', text: 'text-team-7' },
  { bg: 'bg-team-8/10', border: 'border-team-8', text: 'text-team-8' },
];

export function getTeamStyle(index: number) {
  return TEAM_STYLES[index % TEAM_STYLES.length];
}

const DEFAULT_TEAM_NAMES = [
  'Equipe Azul', 'Equipe Verde', 'Equipe Laranja', 'Equipe Vermelha',
  'Equipe Roxa', 'Equipe Ciano', 'Equipe Coral', 'Equipe Dourada',
];

export function getDefaultTeamName(index: number) {
  return DEFAULT_TEAM_NAMES[index % DEFAULT_TEAM_NAMES.length];
}
