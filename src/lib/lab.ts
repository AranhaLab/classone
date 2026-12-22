/** Laboratório: linguagens, tipos e execução isolada (public/lab). */
export type LabLang = 'sql' | 'mongo' | 'javascript' | 'python' | 'web';

export interface Lab {
  lang: LabLang;
  /** Base da questão: SQL de criação das tabelas ou JSON das coleções. */
  setup?: string;
  /** Código inicial que o aluno recebe. */
  starter?: string;
  /** Consulta rodada depois do código do aluno (para INSERT, UPDATE, CREATE...). */
  check?: string;
  /** Só o professor (e o aluno, depois de corrigido). */
  solution?: string;
  expected?: string;
  any_order?: boolean;
}

export interface CodeAnswer { code: string; output: string | null }

export type LabBlock =
  | { type: 'text'; text: string }
  | { type: 'error'; text: string }
  | { type: 'table'; columns: string[]; rows: string[][]; total: number };

export interface LabTable {
  name: string;
  columns: { name: string; type: string; pk: boolean }[];
  sample?: { columns: string[]; rows: string[][] };
  documents?: string;
  total?: number;
}

export interface LabResult { ok: boolean; blocks: LabBlock[]; output: string | null; tables?: LabTable[] }

export const LAB_LANGS: Record<LabLang, { label: string; short: string; help: string; setup?: string; setupHint?: string; starter: string }> = {
  sql: {
    label: 'SQL (PostgreSQL)', short: 'SQL', help: 'Banco relacional de verdade: consultas, junções, criação de tabelas.',
    setup: "CREATE TABLE clientes (\n  id SERIAL PRIMARY KEY,\n  nome TEXT NOT NULL,\n  cidade TEXT\n);\n\nINSERT INTO clientes (nome, cidade) VALUES\n  ('Ana', 'Maringá'),\n  ('Bruno', 'Cianorte'),\n  ('Carla', 'Maringá');",
    setupHint: 'SQL que cria as tabelas e os dados. Roda antes do código do aluno, sempre do zero.',
    starter: 'SELECT * FROM clientes;',
  },
  mongo: {
    label: 'MongoDB', short: 'Mongo', help: 'Coleções e documentos: find, aggregate, insert, update e delete.',
    setup: '{\n  "clientes": [\n    { "_id": 1, "nome": "Ana", "cidade": "Maringá" },\n    { "_id": 2, "nome": "Bruno", "cidade": "Cianorte" }\n  ]\n}',
    setupHint: 'JSON com as coleções: { "colecao": [ documentos ] }.',
    starter: 'db.clientes.find({})',
  },
  python: { label: 'Python', short: 'Python', help: 'Python 3 com entrada (input) e saída (print).', starter: "print('Olá, turma!')" },
  javascript: { label: 'JavaScript', short: 'JS', help: 'Lógica com console.log; prompt() lê a entrada.', starter: "console.log('Olá, turma!');" },
  web: { label: 'HTML, CSS e JS', short: 'Web', help: 'Página renderizada na hora. A correção é do professor.', starter: '<h1>Olá, turma!</h1>\n\n<style>\n  h1 { color: #ea9216; }\n</style>\n' },
};
export const hasSetup = (lang: LabLang) => lang === 'sql' || lang === 'mongo';
export const hasInput = (lang: LabLang) => lang === 'python' || lang === 'javascript';
/** Página web é avaliada olhando; as outras têm saída que dá para comparar. */
export const canAutoGrade = (lang: LabLang) => lang !== 'web';

export const newLab = (lang: LabLang): Lab => ({ lang, setup: LAB_LANGS[lang].setup ?? '', starter: '', check: '', solution: '', expected: '', any_order: false });

// ---------- Execução ----------
let frame: HTMLIFrameElement | null = null;
let loaded: Promise<void> | null = null;
let seq = 0;
const waiting = new Map<number, (r: LabResult) => void>();

function boot(): Promise<void> {
  if (loaded && frame?.isConnected) return loaded;
  frame = document.createElement('iframe');
  // Sem allow-same-origin: o código roda sem sessão, sem API e sem acesso à página.
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.display = 'none';
  frame.src = '/lab/runner.html';
  const mine = frame;
  loaded = new Promise(resolve => {
    window.addEventListener('message', e => {
      if (e.source !== mine.contentWindow || !e.data?.lab) return;
      if (e.data.loaded) { resolve(); return; }
      const done = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      done?.(e.data as LabResult);
    });
  });
  document.body.appendChild(frame);
  return loaded;
}

// Uma execução por vez: o motor é compartilhado pela página inteira.
let queue: Promise<unknown> = Promise.resolve();
function send(message: Record<string, unknown>): Promise<LabResult> {
  const job = queue.then(async () => {
    await boot();
    const id = ++seq;
    return new Promise<LabResult>(resolve => {
      waiting.set(id, resolve);
      frame!.contentWindow!.postMessage({ ...message, id }, '*');
    });
  });
  queue = job.catch(() => {});
  return job;
}

const publicLab = ({ lang, setup, check }: Lab) => ({ lang, setup, check });
export const runLab = (lab: Lab, code: string, stdin = '') => send({ action: 'run', lab: publicLab(lab), code, stdin });
export const labSchema = (lab: Lab) => send({ action: 'schema', lab: publicLab(lab) });

/** Garante a saída de cada resposta de código antes de entregar (se o aluno mudou o código e não rodou). */
export async function completeOutputs<T>(questions: { id: string; kind?: string; lab?: Lab | null }[], answers: Record<string, T | CodeAnswer>) {
  const next = { ...answers };
  for (const q of questions) {
    const a = next[q.id] as CodeAnswer | undefined;
    if (q.kind !== 'code' || !q.lab || !canAutoGrade(q.lab.lang) || !a?.code?.trim() || a.output !== null) continue;
    next[q.id] = { code: a.code, output: (await runLab(q.lab, a.code)).output ?? '' };
  }
  return next;
}
