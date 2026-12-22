import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { ExamConfig } from '@/lib/classService';

interface Props { exam: boolean; config: ExamConfig; onChange: (exam: boolean, config: ExamConfig) => void; disabled?: boolean }

export const DEFAULT_EXAM: ExamConfig = { answer: 'platform', duration_min: null, lock_on_exit: true, block_paste: true };

/** Liga o modo prova e escolhe as regras. */
const ExamConfigFields = ({ exam, config, onChange, disabled }: Props) => {
  const set = (patch: Partial<ExamConfig>) => onChange(exam, { ...config, ...patch });
  return (
    <div className="space-y-3 rounded-xl bg-secondary/50 p-3">
      <label className="flex items-center justify-between gap-2 text-sm font-semibold">Modo prova <Switch aria-label="Modo prova" checked={exam} disabled={disabled} onCheckedChange={v => onChange(v, v && !config.answer ? DEFAULT_EXAM : config)} /></label>
      {exam && (
        <>
          <div role="radiogroup" aria-label="Onde o aluno responde" className="space-y-1.5">
            {([['platform', 'Responde e entrega aqui'], ['paper', 'Testa aqui e escreve na folha']] as const).map(([v, l]) => (
              <label key={v} className="flex items-center gap-2 text-sm"><input type="radio" name="exam-answer" disabled={disabled} checked={(config.answer ?? 'platform') === v} onChange={() => set({ answer: v })} className="h-4 w-4 accent-[#ea9216]" /> {l}</label>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="exam-min" className="text-xs">Duração em minutos (vazio = sem limite)</Label>
            <Input id="exam-min" type="number" min={1} max={600} value={config.duration_min ?? ''} onChange={e => set({ duration_min: e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : null })} className="h-8 w-20 bg-background text-center" />
          </div>
          <label className="flex items-center justify-between gap-2 text-xs">Sair da tela bloqueia até eu liberar <Switch checked={config.lock_on_exit !== false} onCheckedChange={lock_on_exit => set({ lock_on_exit })} /></label>
          <label className="flex items-center justify-between gap-2 text-xs">Impedir colar conteúdo de fora <Switch checked={config.block_paste !== false} onCheckedChange={block_paste => set({ block_paste })} /></label>
          <p className="text-[11px] text-muted-foreground">O navegador não consegue impedir a saída à força: o sistema cobre a prova, registra e avisa você.</p>
        </>
      )}
    </div>
  );
};

export default ExamConfigFields;
