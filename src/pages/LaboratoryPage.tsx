import { useEffect, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import TeacherLayout from '@/components/TeacherLayout';
import StudentShell from '@/components/StudentShell';
import LabRunner from '@/components/lab/LabRunner';
import { LabStructure } from '@/components/lab/LabOutput';
import CodeEditor from '@/components/lab/LazyCodeEditor';
import { LAB_LANGS, Lab, LabLang, hasSetup } from '@/lib/lab';

const KEY = 'classone.lab';
const initial = (lang: LabLang) => ({ setup: LAB_LANGS[lang].setup ?? '', code: LAB_LANGS[lang].starter });
const saved = (): Partial<Record<LabLang, { setup: string; code: string }>> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };

/** Laboratório livre: praticar qualquer linguagem, colar um código e rodar. Fica salvo no navegador. */
const Playground = () => {
  const [lang, setLang] = useState<LabLang>('sql');
  const [work, setWork] = useState(saved);
  const cur = work[lang] ?? initial(lang);
  const lab: Lab = { lang, setup: cur.setup, starter: LAB_LANGS[lang].starter };
  const set = (patch: Partial<typeof cur>) => setWork(w => ({ ...w, [lang]: { ...(w[lang] ?? initial(lang)), ...patch } }));
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(work)); }, [work]);

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Linguagem" className="surface-dark flex w-fit max-w-full flex-wrap gap-1 rounded-xl p-1">
        {(Object.keys(LAB_LANGS) as LabLang[]).map(l => (
          <button key={l} role="tab" aria-selected={l === lang} onClick={() => setLang(l)} className={`rounded-lg px-3 py-2 text-sm font-medium ${l === lang ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{LAB_LANGS[l].label}</button>
        ))}
      </div>
      <div key={lang} className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">{LAB_LANGS[lang].help}</p>
        {hasSetup(lang) && (
          <details>
            <summary className="cursor-pointer text-sm font-semibold">{lang === 'sql' ? 'Editar tabelas e dados' : 'Editar coleções'}</summary>
            <div className="mt-2"><CodeEditor value={cur.setup} lang={lang === 'sql' ? 'sql' : 'json'} onChange={setup => set({ setup })} label="Base de dados" /></div>
          </details>
        )}
        <LabStructure key={cur.setup} lab={lab} />
        <LabRunner lab={lab} code={cur.code} structure={false} onChange={code => set({ code })} />
      </div>
    </div>
  );
};

export const TeacherLaboratoryPage = () => (
  <TeacherLayout title="Laboratório" subtitle="Teste códigos e consultas. Para virar exercício, crie uma atividade numa turma da área de Tecnologia.">
    <Playground />
  </TeacherLayout>
);

export const StudentLaboratoryPage = () => (
  <StudentShell>
    <h1 className="flex items-center gap-2 text-2xl font-bold"><FlaskConical className="h-6 w-6 text-primary" /> Laboratório</h1>
    <p className="mb-5 mt-1 text-sm text-muted-foreground">Pratique à vontade: nada aqui vale nota nem é enviado ao professor.</p>
    <Playground />
  </StudentShell>
);
