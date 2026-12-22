import { useState } from 'react';
import { Database, Loader2, Table2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Lab, LabResult, hasSetup, labSchema } from '@/lib/lab';

const Grid = ({ columns, rows }: { columns: string[]; rows: string[][] }) => (
  <div className="overflow-x-auto rounded-lg border border-white/15">
    <table className="w-full text-left font-mono text-xs">
      <thead className="bg-white/10"><tr>{columns.map((c, i) => <th key={i} className="px-2.5 py-1.5 font-semibold">{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={i} className="border-t border-white/10">{r.map((v, j) => <td key={j} className={`whitespace-pre px-2.5 py-1 ${v === 'NULL' ? 'text-white/40' : ''}`}>{v}</td>)}</tr>)}
        {rows.length === 0 && <tr><td colSpan={columns.length} className="px-2.5 py-2 text-white/50">Nenhuma linha.</td></tr>}
      </tbody>
    </table>
  </div>
);

/** Saída da execução: tabelas, texto e erros. */
export const LabOutput = ({ result }: { result: LabResult }) => (
  <div role="status" aria-label="Resultado" className="space-y-2 rounded-xl bg-[#21252b] p-3 text-white">
    {result.blocks.map((b, i) => b.type === 'table' ? (
      <div key={i} className="space-y-1">
        <Grid columns={b.columns} rows={b.rows} />
        <p className="text-[11px] text-white/60">{b.total} linha{b.total === 1 ? '' : 's'}{b.total > b.rows.length ? ` (mostrando ${b.rows.length})` : ''}</p>
      </div>
    ) : (
      <pre key={i} className={`max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-xs ${b.type === 'error' ? 'text-red-300' : ''}`}>{b.text}</pre>
    ))}
    {result.blocks.length === 0 && <p className="text-xs text-white/60">Executou sem mostrar nada.</p>}
  </div>
);

/** Estrutura das tabelas/coleções da questão, para o aluno consultar. */
export const LabStructure = ({ lab }: { lab: Lab }) => {
  const [data, setData] = useState<LabResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  if (!hasSetup(lab.lang) || !lab.setup?.trim()) return null;
  const toggle = async () => {
    setOpen(v => !v);
    if (data?.ok || open) return;
    setBusy(true);
    try { setData(await labSchema(lab)); } finally { setBusy(false); }
  };
  return (
    <div>
      <Button type="button" size="sm" variant="outline" className="gap-2 bg-transparent" aria-expanded={open} onClick={toggle}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4 text-primary" />} {open ? 'Esconder estrutura' : lab.lang === 'sql' ? 'Ver tabelas' : 'Ver coleções'}
      </Button>
      {open && data && !data.ok && <div className="mt-2"><LabOutput result={data} /></div>}
      {open && data?.tables && (
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          {data.tables.map(t => (
            <div key={t.name} className="min-w-0 space-y-2 rounded-xl bg-[#21252b] p-3 text-white">
              <p className="flex items-center gap-2 font-mono text-sm font-bold"><Table2 className="h-4 w-4 text-primary" /> {t.name}</p>
              {t.columns.length > 0 && <p className="font-mono text-[11px] leading-relaxed text-white/75">{t.columns.map(c => `${c.pk ? '🔑 ' : ''}${c.name} ${c.type}`).join(' · ')}</p>}
              {t.sample && <Grid columns={t.sample.columns} rows={t.sample.rows} />}
              {t.documents && <pre className="max-h-56 overflow-auto font-mono text-xs">{t.documents}</pre>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
