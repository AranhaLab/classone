import { Check, Palette } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TEAM_COLOR_COUNT, TEAM_COLOR_NAMES, getTeamStyle } from '@/lib/teamStyles';

/** Botão que abre a paleta de cores da equipe. Cores já usadas por outra equipe aparecem marcadas. */
const TeamColorPicker = ({ value, used = [], onChange, className = '' }: {
  value: number;
  used?: number[];
  onChange: (color: number) => void;
  className?: string;
}) => (
  <Popover>
    <PopoverTrigger asChild>
      <button type="button" aria-label="Trocar a cor da equipe" title="Trocar cor"
        className={`inline-grid h-6 w-6 place-items-center rounded-full bg-black/15 hover:bg-black/30 ${className}`}>
        <Palette className="h-3.5 w-3.5" />
      </button>
    </PopoverTrigger>
    <PopoverContent className="w-56 bg-background p-3 text-foreground">
      <p className="mb-2 text-xs font-semibold">Cor da equipe</p>
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: TEAM_COLOR_COUNT }, (_, c) => {
          const taken = c !== value && used.includes(c);
          return (
            <button key={c} type="button" onClick={() => onChange(c)} title={`${TEAM_COLOR_NAMES[c]}${taken ? ' (já usada)' : ''}`}
              aria-label={TEAM_COLOR_NAMES[c]} aria-pressed={c === value}
              className={`relative grid h-10 place-items-center rounded-lg ${getTeamStyle(c).card} ${c === value ? 'ring-2 ring-foreground ring-offset-2' : ''} ${taken ? 'opacity-40' : ''}`}>
              {c === value && <Check className="h-4 w-4" />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">Nome padrão ("Equipe Azul") acompanha a cor.</p>
    </PopoverContent>
  </Popover>
);

export default TeamColorPicker;
