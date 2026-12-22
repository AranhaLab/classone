// Motores do laboratório. Entrada: { id, action: 'run' | 'schema', lab, code, stdin }.
// Saída: { ok, blocks, output }, onde `output` é o texto que o servidor compara com o gabarito.
import dirs from './vendor/versions.js';

const vendor = (dir, file) => new URL(`./vendor/${dir}/${file}`, import.meta.url).href;
const LIMIT = 20000;
const MAX_ROWS = 200;

const errorText = err => String(err?.message ?? err);
const fail = (err, before = []) => ({ ok: false, blocks: [...before, { type: 'error', text: errorText(err) }], output: null });

function collector() {
  let text = '';
  return {
    write: line => { if (text.length < LIMIT) text += (`${line}\n`).slice(0, LIMIT - text.length); },
    get text() { return text.replace(/\n$/, ''); },
  };
}

// ---------- SQL (PostgreSQL de verdade, em memória) ----------
let pgliteModule;
const cell = v => (v === null || v === undefined ? 'NULL' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const raw = v => v;
// Datas, números exatos e JSON aparecem como o Postgres escreve, sem conversão do JavaScript.
const parsers = Object.fromEntries([20, 114, 1082, 1083, 1114, 1184, 1700, 3802].map(oid => [oid, raw]));

async function withPg(setup, fn, ready) {
  pgliteModule ??= await import(vendor(dirs.pglite, 'index.js'));
  const db = await pgliteModule.PGlite.create({ parsers });
  try {
    if (setup?.trim()) await db.exec(setup);
    ready();
    return await fn(db);
  } finally {
    await db.close().catch(() => {});
  }
}
const toTable = r => ({ type: 'table', columns: r.fields.map(f => f.name), rows: r.rows.slice(0, MAX_ROWS).map(row => row.map(cell)), total: r.rows.length });
const tableText = r => r.rows.map(row => row.map(cell).join('\t')).join('\n').slice(0, LIMIT);

async function sql({ lab, code }, ready) {
  return withPg(lab.setup, async db => {
    const blocks = [];
    let output = '';
    try {
      const results = await db.exec(code, { rowMode: 'array' });
      for (const r of results) {
        if (r.fields.length) { blocks.push(toTable(r)); output = tableText(r); }
        else blocks.push({ type: 'text', text: `${r.command ?? 'Comando'} executado${r.affectedRows ? ` · ${r.affectedRows} linha(s)` : ''}.` });
      }
      if (lab.check?.trim()) {
        const last = (await db.exec(lab.check, { rowMode: 'array' })).filter(r => r.fields.length).at(-1);
        if (last) { blocks.push({ type: 'text', text: 'Conferência:' }, toTable(last)); output = tableText(last); }
      }
    } catch (err) {
      return fail(`ERRO: ${errorText(err)}${err?.hint ? `\nDica: ${err.hint}` : ''}`, blocks);
    }
    return { ok: true, blocks, output };
  }, ready);
}

async function sqlSchema({ lab }, ready) {
  return withPg(lab.setup, async db => {
    const cols = (await db.query(`SELECT c.table_name, c.column_name, c.data_type,
        EXISTS (SELECT 1 FROM information_schema.key_column_usage k JOIN information_schema.table_constraints t USING (constraint_name, table_schema)
          WHERE t.constraint_type = 'PRIMARY KEY' AND k.table_name = c.table_name AND k.column_name = c.column_name) AS pk
      FROM information_schema.columns c WHERE c.table_schema = 'public' ORDER BY c.table_name, c.ordinal_position`)).rows;
    const tables = [];
    for (const name of new Set(cols.map(c => c.table_name))) {
      const sample = (await db.exec(`SELECT * FROM "${name.replaceAll('"', '""')}" LIMIT 5`, { rowMode: 'array' }))[0];
      tables.push({ name, columns: cols.filter(c => c.table_name === name).map(c => ({ name: c.column_name, type: c.data_type, pk: c.pk })), sample: toTable(sample) });
    }
    return { ok: true, tables, blocks: [], output: null };
  }, ready);
}

// ---------- MongoDB (consultas e agregações com mingo) ----------
let mingo;
const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
function mongoDb(data) {
  let nextId = 1;
  const store = new Map(Object.entries(data).map(([k, v]) => [k, (Array.isArray(v) ? v : [v]).map(clone)]));
  const newId = () => (nextId++).toString(16).padStart(24, '0');
  const options = { collectionResolver: name => store.get(name) ?? [] };
  const collection = name => {
    const docs = () => { if (!store.has(name)) store.set(name, []); return store.get(name); };
    const matches = (filter = {}) => mingo.find(docs(), filter, {}, options).all();
    const remove = (filter, one) => {
      const found = one ? matches(filter).slice(0, 1) : matches(filter);
      store.set(name, docs().filter(d => !found.includes(d)));
      return { acknowledged: true, deletedCount: found.length };
    };
    const insert = list => list.map(d => { const doc = { _id: newId(), ...clone(d) }; docs().push(doc); return doc._id; });
    const upd = (fn, filter, change, o) => {
      const r = fn(docs(), filter ?? {}, change, {}, options);
      if (!r.matchedCount && o?.upsert) return { acknowledged: true, matchedCount: 0, modifiedCount: 0, insertedId: insert([{ ...filter, ...change.$set }])[0] };
      return { acknowledged: true, matchedCount: r.matchedCount, modifiedCount: r.modifiedCount };
    };
    return {
      find: (filter = {}, projection) => mingo.find(docs(), filter, projection ?? {}, options),
      findOne: (filter = {}, projection) => mingo.find(docs(), filter, projection ?? {}, options).limit(1).all()[0] ?? null,
      aggregate: (pipeline = []) => mingo.aggregate(docs(), pipeline, options),
      countDocuments: (filter = {}) => matches(filter).length,
      distinct: (field, filter = {}) => [...new Set(mingo.aggregate(docs(), [{ $match: filter }, { $unwind: `$${field}` }, { $group: { _id: `$${field}` } }], options).map(d => d._id))],
      insertOne: d => ({ acknowledged: true, insertedId: insert([d])[0] }),
      insertMany: l => ({ acknowledged: true, insertedIds: insert(l) }),
      updateOne: (f, c, o) => upd(mingo.updateOne, f, c, o),
      updateMany: (f, c, o) => upd(mingo.updateMany, f, c, o),
      deleteOne: f => remove(f, true),
      deleteMany: f => remove(f, false),
      drop: () => store.delete(name),
    };
  };
  return { store, db: new Proxy({}, { get: (_, k) => (k === 'getCollectionNames' ? () => [...store.keys()] : k === 'createCollection' ? n => { store.set(n, store.get(n) ?? []); return { ok: 1 }; } : k === 'getCollection' ? collection : collection(k)) }) };
}
const isCursor = v => v && typeof v === 'object' && typeof v.all === 'function' && typeof v.sort === 'function';
const mongoValue = v => (isCursor(v) ? v.all() : v);
const docText = v => (Array.isArray(v) ? v.map(d => JSON.stringify(d)).join('\n') : v === undefined ? '' : JSON.stringify(v));
const parseSetup = setup => { try { return setup?.trim() ? JSON.parse(setup) : {}; } catch { throw new Error('A base (JSON) da questão está inválida.'); } };

async function mongo({ lab, code }, ready) {
  mingo ??= await import(vendor(dirs.mingo, 'mingo.js'));
  const { db } = mongoDb(parseSetup(lab.setup));
  ready();
  const out = collector();
  self.db = db;
  self.print = self.printjson = v => out.write(typeof v === 'string' ? v : JSON.stringify(mongoValue(v), null, 2));
  const printed = () => (out.text ? [{ type: 'text', text: out.text }] : []);
  try {
    let value = mongoValue((0, eval)(code));
    const blocks = [...printed()];
    if (value !== undefined) blocks.push({ type: 'text', text: JSON.stringify(value, null, 2).slice(0, LIMIT) });
    if (lab.check?.trim()) {
      value = mongoValue((0, eval)(lab.check));
      blocks.push({ type: 'text', text: `Conferência:\n${JSON.stringify(value, null, 2).slice(0, LIMIT)}` });
    }
    return { ok: true, blocks, output: (docText(value) || out.text).slice(0, LIMIT) };
  } catch (err) {
    return fail(`${err?.name ?? 'Erro'}: ${errorText(err)}`, printed());
  }
}

async function mongoSchema({ lab }, ready) {
  const data = parseSetup(lab.setup);
  ready();
  return {
    ok: true, blocks: [], output: null,
    tables: Object.entries(data).map(([name, docs]) => ({ name, columns: [], total: docs.length, documents: JSON.stringify([].concat(docs).slice(0, 3), null, 2) })),
  };
}

// ---------- JavaScript ----------
const show = v => (typeof v === 'string' ? v : typeof v === 'function' ? v.toString() : v instanceof Error ? String(v) : typeof v === 'object' && v !== null ? JSON.stringify(v, null, 2) ?? String(v) : String(v));
async function javascript({ code, stdin }, ready) {
  const out = collector();
  const lines = String(stdin ?? '').split('\n');
  const write = (...a) => out.write(a.map(show).join(' '));
  const console = { log: write, info: write, warn: write, error: write, debug: write, table: v => write(v) };
  const input = () => lines.shift() ?? '';
  ready();
  const printed = () => (out.text ? [{ type: 'text', text: out.text }] : []);
  try {
    const AsyncFunction = (async () => {}).constructor;
    await new AsyncFunction('console', 'prompt', 'alert', code)(console, input, write);
    return { ok: true, blocks: printed(), output: out.text };
  } catch (err) {
    return fail(`${err?.name ?? 'Erro'}: ${errorText(err)}`, printed());
  }
}

// ---------- Python ----------
let py;
async function python({ code, stdin }, ready) {
  if (!py) {
    const { loadPyodide } = await import(vendor(dirs.pyodide, 'pyodide.mjs'));
    py = await loadPyodide({ indexURL: vendor(dirs.pyodide, '') });
  }
  const out = collector();
  const lines = String(stdin ?? '').split('\n');
  py.setStdout({ batched: out.write });
  py.setStderr({ batched: out.write });
  py.setStdin({ stdin: () => (lines.length ? lines.shift() : null) });
  ready();
  const printed = () => (out.text ? [{ type: 'text', text: out.text }] : []);
  const globals = py.runPython('dict(__name__="__main__", __builtins__=__builtins__)');
  try {
    await py.runPythonAsync(`${code}\n`, { globals, filename: 'programa.py' });
    py.runPython('import sys; sys.stdout.flush()');
    return { ok: true, blocks: printed(), output: out.text };
  } catch (err) {
    // Só interessa o trecho do programa do aluno, não as entranhas do interpretador.
    const text = errorText(err);
    const at = text.indexOf('  File "programa.py"');
    return fail(at >= 0 ? `Traceback:\n${text.slice(at)}` : text, printed());
  } finally {
    globals.destroy();
  }
}

const ENGINES = { sql, mongo, javascript, python };
const SCHEMAS = { sql: sqlSchema, mongo: mongoSchema };

export function start(scope) {
  scope.onmessage = async e => {
    const { id, action } = e.data;
    const ready = () => scope.postMessage({ id, phase: 'ready' });
    const engine = (action === 'schema' ? SCHEMAS : ENGINES)[e.data.lab?.lang];
    let result;
    try {
      result = engine ? await engine(e.data, ready) : fail('Linguagem não disponível.');
    } catch (err) {
      result = fail(`Erro ao preparar a questão: ${errorText(err)}`);
    }
    scope.postMessage({ id, ...result });
  };
}
