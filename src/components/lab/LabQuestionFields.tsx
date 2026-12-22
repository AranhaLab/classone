import { useState } from 'react';
import { CheckCircle2, Loader2, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import CodeEditor from '@/components/lab/LazyCodeEditor';
import { LabOutput, LabStructure } from '@/components/lab/LabOutput';
import { LAB_LANGS, Lab, LabLang, LabResult, canAutoGrade, hasSetup, newLab, runLab } from '@/lib/lab';

/** Montagem da questão de código pelo professor: base, código inicial e gabarito. */
const LabQuestionFields = ({ lab, onChange, disabled }: { lab: Lab; onChange: (l: Lab) => void; disabled?: boolean }) => {
  const [result, setResult] = useState<LabResult | null>(null);
  const [busy, setBusy] = useState(false);
  const info = LAB_LANGS[lab.lang];
  const set = (patch: Partial<Lab>) => onChange({ ...lab, ...patch });

  const generate = async () => {
    setBusy(true);
    try {
      const r = await runLab(lab, lab.solution ?? '');
      setResult(r);
      if (r.ok) set({ expected: r.output ?? '' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Linguagem</Label>
        <Select value={lab.lang} disabled={disabled} onValueChange={v => { onChange(newLab(v as LabLang)); setResult(null); }}>
          <SelectTrigger className="bg-background sm:w-64"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(LAB_LANGS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}</SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{info.help}</p>
      </div>

      {hasSetup(lab.lang) && (
        <div className="space-y-2">
          <Label>{lab.lang === 'sql' ? 'Tabelas e dados da questão' : 'Coleções da questão'}</Label>
          <CodeEditor value={lab.setup ?? ''} lang={lab.lang === 'sql' ? 'sql' : 'json'} readOnly={disabled} onChange={setup => set({ setup, expected: '' })} label="Base da questão" />
          <p className="text-xs text-muted-foreground">{info.setupHint} O aluno vê a estrutura e pode consultar.</p>
          <LabStructure key={lab.setup} lab={lab} />
        </div>
      )}

      <div className="space-y-2">
        <Label>Código inicial do aluno (opcional)</Label>
        <CodeEditor value={lab.starter ?? ''} lang={lab.lang} readOnly={disabled} minHeight="4rem" onChange={starter => set({ starter })} placeholder={info.starter} label="Código inicial" />
      </div>

      {canAutoGrade(lab.lang) ? (
        <div className="space-y-3 rounded-xl bg-secondary/50 p-4">
          <div>
            <Label>Resposta certa (gabarito)</Label>
            <p className="text-xs text-muted-foreground">Rode a sua solução: o resultado dela vira o gabarito e a correção fica automática. Sem gabarito, você corrige na mão. O aluno não vê isto.</p>
          </div>
          <CodeEditor value={lab.solution ?? ''} lang={lab.lang} readOnly={disabled} minHeight="4rem" onChange={solution => set({ solution, expected: '' })} label="Solução" />
          {hasSetup(lab.lang) && (
            <details className="text-sm" open={!!lab.check}>
              <summary className="cursor-pointer text-xs font-medium">A questão altera dados? Adicione uma consulta de conferência</summary>
              <div className="mt-2 space-y-1">
                <CodeEditor value={lab.check ?? ''} lang={lab.lang} readOnly={disabled} minHeight="3rem" onChange={check => set({ check, expected: '' })} label="Consulta de conferência" />
                <p className="text-xs text-muted-foreground">Roda depois do código do aluno; é o resultado dela que conta. Ex.: {lab.lang === 'sql' ? 'SELECT * FROM clientes ORDER BY id;' : 'db.clientes.find({}).sort({ _id: 1 })'}</p>
              </div>
            </details>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" className="gap-2 bg-transparent" disabled={disabled || busy || !lab.solution?.trim()} onClick={generate}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4 text-primary" />} Rodar e usar como gabarito
            </Button>
            <label className="flex items-center gap-2 text-xs"><Switch checked={!!lab.any_order} disabled={disabled} onCheckedChange={any_order => set({ any_order })} /> Aceitar linhas em qualquer ordem</label>
          </div>
          {result && <LabOutput result={result} />}
          {lab.expected
            ? <p className="flex items-center gap-1.5 text-xs font-medium text-success"><CheckCircle2 className="h-4 w-4" /> Correção automática ligada.</p>
            : lab.solution?.trim() && <p className="text-xs text-danger">Rode a solução para ligar a correção automática.</p>}
        </div>
      ) : (
        <div className="space-y-2">
          <Label>Exemplo de solução (opcional)</Label>
          <Textarea value={lab.solution ?? ''} disabled={disabled} onChange={e => set({ solution: e.target.value })} className="min-h-[80px] bg-background font-mono text-xs" />
        </div>
      )}
    </div>
  );
};

export default LabQuestionFields;
