import { useId, useMemo, useState } from 'react';
import { Loader2, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import CodeEditor from '@/components/lab/LazyCodeEditor';
import { LabOutput, LabStructure } from '@/components/lab/LabOutput';
import { Lab, LabResult, hasInput, runLab } from '@/lib/lab';

interface Props {
  lab: Lab;
  code: string;
  /** `output` null = o código mudou depois da última execução. */
  onChange: (code: string, output: string | null) => void;
  readOnly?: boolean;
  /** Mostra as tabelas/coleções da questão. */
  structure?: boolean;
  label?: string;
}

/** Página do aluno num iframe próprio, sem acesso ao sistema. */
const WebPreview = ({ code }: { code: string }) => (
  <iframe title="Página renderizada" sandbox="allow-scripts" srcDoc={code} className="h-80 w-full rounded-xl border border-border bg-white" />
);

/** Editor + botão Rodar + resultado. Usado no laboratório livre, nas atividades, na prova e na correção. */
const LabRunner = ({ lab, code, onChange, readOnly, structure = true, label }: Props) => {
  const [stdin, setStdin] = useState('');
  const [result, setResult] = useState<LabResult | null>(null);
  const [page, setPage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const web = lab.lang === 'web';
  const input = useMemo(() => hasInput(lab.lang) && /input\s*\(|prompt\s*\(/.test(code), [lab.lang, code]);

  const run = async () => {
    if (busy || !code.trim()) return;
    if (web) { setPage(code); return; }
    setBusy(true);
    try {
      const r = await runLab(lab, code, stdin);
      setResult(r);
      if (!readOnly) onChange(code, r.output ?? '');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-w-0 space-y-3">
      {structure && <LabStructure lab={lab} />}
      <CodeEditor value={code} lang={lab.lang} readOnly={readOnly} onChange={v => onChange(v, null)} onRun={run} label={label ?? 'Seu código'} />
      {input && (
        <div className="space-y-1">
          <Label htmlFor={inputId} className="text-xs">Entrada do programa (uma linha por leitura)</Label>
          <Textarea id={inputId} value={stdin} onChange={e => setStdin(e.target.value)} className="min-h-[52px] bg-background font-mono text-sm" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={run} disabled={busy || !code.trim()} className="gap-2">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} {web ? 'Renderizar' : 'Rodar'}
        </Button>
        {!readOnly && lab.starter && code !== lab.starter && (
          <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-xs hover:bg-secondary" onClick={() => onChange(lab.starter!, null)}><RotateCcw className="h-3.5 w-3.5" /> Código inicial</Button>
        )}
        <span className="text-[11px] text-muted-foreground">Ctrl/Cmd + Enter também roda.</span>
      </div>
      {web ? page !== null && <WebPreview code={page} /> : result && <LabOutput result={result} />}
    </div>
  );
};

export default LabRunner;
