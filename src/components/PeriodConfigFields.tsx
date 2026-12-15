import { Label } from '@/components/ui/label';
import { PERIOD_DEFAULT_COUNT, PERIOD_KIND_LABEL, PeriodKind, periodList, periodName } from '@/lib/periods';

/** Campos "Divisão da disciplina": tipo (bimestre, trimestre...) e quantidade. */
const PeriodConfigFields = ({ kind, count, onChange }: {
  kind: PeriodKind | null;
  count: number | null;
  onChange: (kind: PeriodKind | null, count: number | null) => void;
}) => {
  const sel = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground';
  return (
    <div className="space-y-2">
      <Label>Divisão da disciplina</Label>
      <div className="grid grid-cols-3 gap-3">
        <select className={`${sel} col-span-2`} value={kind ?? ''} aria-label="Tipo de divisão"
          onChange={e => {
            const k = (e.target.value || null) as PeriodKind | null;
            onChange(k, k ? count ?? PERIOD_DEFAULT_COUNT[k] : null);
          }}>
          <option value="">Sem divisão</option>
          {(Object.keys(PERIOD_KIND_LABEL) as PeriodKind[]).map(k => <option key={k} value={k}>{PERIOD_KIND_LABEL[k].many}</option>)}
        </select>
        <select className={sel} value={count ?? ''} disabled={!kind} aria-label="Quantidade"
          onChange={e => onChange(kind, Number(e.target.value))}>
          {!kind && <option value="">—</option>}
          {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <p className="text-xs text-muted-foreground">
        {kind && count
          ? `Atividades, quizzes e notas ficam separados em: ${periodList({ period_kind: kind, period_count: count }).map(n => periodName({ period_kind: kind, period_count: count }, n)).join(', ')}.`
          : 'Ex.: semestre dividido em 2 trimestres → Trimestres, 2.'}
      </p>
    </div>
  );
};

export default PeriodConfigFields;
