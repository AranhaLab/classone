import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LETTERS } from '@/components/StudentQuestion';
import { useAuth } from '@/context/AuthContext';
import { fetchTenant } from '@/lib/accountService';
import { Activity, ActivityQuestion, ClassRoom, fetchActivity, fetchClass, friendlyError } from '@/lib/classService';
import { formatGrade } from '@/lib/grades';
import { LAB_LANGS, LabTable, hasSetup, labSchema } from '@/lib/lab';

type Template = 'classico' | 'simples';
interface Options { template: Template; lines: number; sheet: boolean; key: boolean; structure: boolean }
const KEY = 'classone.impressao';
const read = (): Options => {
  const base: Options = { template: 'classico', lines: 8, sheet: false, key: false, structure: true };
  try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}'), key: false }; } catch { return base; }
};

const Field = ({ label, className = '' }: { label: string; className?: string }) => <span className={`flex items-end gap-1 ${className}`}>{label}: <span className="flex-1 border-b border-black/60" /></span>;

/** Folha da atividade ou prova com a logo, para imprimir ou salvar em PDF. */
const ActivityPrintPage = () => {
  const { classId = '', activityId = '' } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState<{ a: Activity; qs: ActivityQuestion[]; c: ClassRoom; inst: { name: string; logo: string | null } } | null>(null);
  const [tables, setTables] = useState<Record<string, LabTable[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [o, setO] = useState<Options>(read);
  const set = (p: Partial<Options>) => setO(v => ({ ...v, ...p }));
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(o)); }, [o]);

  useEffect(() => {
    (async () => {
      const [{ activity, questions }, c] = await Promise.all([fetchActivity(activityId), fetchClass(classId)]);
      setData({ a: activity, qs: questions, c, inst: await fetchTenant(c.tenant_id) });
      for (const q of questions) {
        if (q.kind === 'code' && q.lab && hasSetup(q.lab.lang)) {
          const r = await labSchema(q.lab);
          if (r.tables) setTables(t => ({ ...t, [q.id!]: r.tables! }));
        }
      }
    })().catch(err => setError(friendlyError(err, 'Não foi possível montar a folha.')));
  }, [activityId, classId]);

  if (error) return <p className="p-10 text-center">{error}</p>;
  if (!data) return <div className="grid min-h-screen place-items-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;
  const { a, qs, c, inst } = data;
  const choices = qs.map((q, i) => ({ q, i })).filter(x => x.q.kind !== 'code');

  return (
    <div className="min-h-screen bg-[#eeeeee] text-black print:bg-white">
      <div className="surface-dark sticky top-0 z-10 flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm print:hidden">
        <Link to={`/turmas/${classId}/atividades/${activityId}`} className="inline-flex items-center gap-1 hover:text-primary"><ArrowLeft className="h-4 w-4" /> Voltar</Link>
        <label className="flex items-center gap-2">Modelo
          <select value={o.template} onChange={e => set({ template: e.target.value as Template })} className="rounded-md border border-border bg-background px-2 py-1"><option value="classico">Clássico (cabeçalho em quadro)</option><option value="simples">Simples</option></select>
        </label>
        <label className="flex items-center gap-2">Linhas para código <input type="number" min={0} max={40} value={o.lines} onChange={e => set({ lines: Math.min(40, Math.max(0, Number(e.target.value))) })} className="w-16 rounded-md border border-border bg-background px-2 py-1" /></label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={o.structure} onChange={e => set({ structure: e.target.checked })} /> Tabelas da questão</label>
        {choices.length > 0 && <label className="flex items-center gap-1.5"><input type="checkbox" checked={o.sheet} onChange={e => set({ sheet: e.target.checked })} /> Folha de gabarito</label>}
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={o.key} onChange={e => set({ key: e.target.checked })} /> Respostas (professor)</label>
        <Button className="ml-auto gap-2" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimir ou salvar PDF</Button>
      </div>

      <article className="mx-auto my-6 max-w-[210mm] bg-white p-[14mm] text-[12pt] leading-snug shadow-lg print:m-0 print:max-w-none print:p-0 print:shadow-none">
        <header className={o.template === 'classico' ? 'border-2 border-black' : 'border-b-2 border-black pb-3'}>
          <div className={`flex items-center gap-4 ${o.template === 'classico' ? 'border-b-2 border-black p-3' : 'pb-3'}`}>
            {inst.logo && <img src={inst.logo} alt="" className="h-16 max-w-[45mm] object-contain" />}
            <div className="flex-1">
              <p className="font-bold">{inst.name}</p>
              <p className="text-[10.5pt]">{[c.segment, c.subject, c.name].filter(Boolean).join(' · ')}</p>
              <p className="text-[10.5pt]">Prof. {c.teacher_name ?? user?.full_name}</p>
            </div>
            <div className="text-right text-[10.5pt]"><p>Valor: {formatGrade(a.max_score)}</p><p>Data: {new Date(`${a.applied_on}T12:00:00`).toLocaleDateString('pt-BR')}</p></div>
          </div>
          <div className={`grid grid-cols-6 gap-x-4 gap-y-2 text-[10.5pt] ${o.template === 'classico' ? 'p-3' : ''}`}><Field label="Nome" className="col-span-4" /><Field label="RA" /><Field label="Nota" /></div>
        </header>
        <h1 className="my-4 text-center text-[15pt] font-bold">{a.title}{o.key && ' (respostas)'}</h1>
        {a.description && <p className="mb-4 whitespace-pre-line text-[11pt]">{a.description}</p>}

        <ol className="space-y-5">
          {qs.map((q, i) => (
            <li key={q.id} className="break-inside-avoid">
              <p className="whitespace-pre-line"><strong>{i + 1}.</strong> {q.prompt} <span className="text-[10pt]">({q.points} pt{q.points === 1 ? '' : 's'}{q.kind === 'code' && q.lab ? `, ${LAB_LANGS[q.lab.lang].short}` : ''})</span></p>
              {q.kind === 'code' && q.lab ? (
                <>
                  {o.structure && tables[q.id!]?.map(t => (
                    <p key={t.name} className="mt-1 font-mono text-[9.5pt]"><strong>{t.name}</strong>{t.columns.length ? ` (${t.columns.map(x => `${x.name} ${x.type}${x.pk ? ' PK' : ''}`).join(', ')})` : ''}{t.documents && <span className="block whitespace-pre-wrap">{t.documents}</span>}</p>
                  ))}
                  {q.lab.starter?.trim() && <pre className="mt-2 whitespace-pre-wrap border border-black/40 p-2 font-mono text-[10pt]">{q.lab.starter}</pre>}
                  {o.key ? <pre className="mt-2 whitespace-pre-wrap border border-black p-2 font-mono text-[10pt]">{q.lab.solution || 'Sem gabarito cadastrado.'}</pre>
                    : Array.from({ length: o.lines }, (_, l) => <div key={l} className="h-[8mm] border-b border-black/40" />)}
                </>
              ) : (
                <ul className="mt-1.5 space-y-1 pl-5">{q.options.map((op, oi) => <li key={oi} className={o.key && q.correct_index === oi ? 'font-bold underline' : ''}>({o.key && q.correct_index === oi ? 'X' : <>&nbsp;&nbsp;</>}) {LETTERS[oi]}. {op}</li>)}</ul>
              )}
            </li>
          ))}
        </ol>

        {o.sheet && choices.length > 0 && (
          <section className="mt-8 break-before-page">
            <h2 className="mb-2 text-center font-bold">Folha de gabarito</h2>
            <p className="mb-4 text-center text-[10pt]">Preencha todo o círculo da alternativa, com caneta azul ou preta.</p>
            <div className="mb-4 grid grid-cols-4 gap-4 text-[10.5pt]"><Field label="Nome" className="col-span-3" /><Field label="RA" /></div>
            <div className="columns-2 gap-10">
              {choices.map(({ q, i }) => (
                <div key={q.id} className="mb-2 flex break-inside-avoid items-center gap-2">
                  <span className="w-7 text-right font-bold">{i + 1}</span>
                  {q.options.map((_, oi) => <span key={oi} className={`grid h-6 w-6 place-items-center rounded-full border border-black text-[9pt] [print-color-adjust:exact] ${o.key && q.correct_index === oi ? 'bg-black text-white' : ''}`}>{LETTERS[oi]}</span>)}
                </div>
              ))}
            </div>
          </section>
        )}
      </article>
      <style>{'@page { size: A4; margin: 14mm; }'}</style>
    </div>
  );
};

export default ActivityPrintPage;
