import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PeriodConfig, hasPeriods, periodList, periodName } from '@/lib/periods';

const NONE = 'none';

interface Props {
  classRoom: PeriodConfig | null | undefined;
  value: number | null;
  onChange: (period: number | null) => void;
  className?: string;
}

/** Escolha do período da disciplina (some se a turma não for dividida). */
const PeriodSelect = ({ classRoom, value, onChange, className }: Props) => {
  if (!hasPeriods(classRoom)) return null;
  return (
    <div className={`space-y-2 ${className ?? ''}`}>
      <Label className="text-xs text-muted-foreground">Período</Label>
      <Select value={value ? String(value) : NONE} onValueChange={v => onChange(v === NONE ? null : Number(v))}>
        <SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Sem período</SelectItem>
          {periodList(classRoom).map(n => <SelectItem key={n} value={String(n)}>{periodName(classRoom, n)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
};

export default PeriodSelect;
