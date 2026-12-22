// Copia para public/lab/vendor as bibliotecas que rodam no laboratório (Postgres, Python e Mongo no navegador).
// Ficam no próprio domínio: a prova não depende de CDN. A pasta leva a versão no nome para o cache ser longo.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'public/lab/vendor');
const version = name => JSON.parse(readFileSync(path.join(root, 'node_modules', name, 'package.json'), 'utf8')).version;
const dirs = { pglite: `pglite-${version('@electric-sql/pglite')}`, pyodide: `pyodide-${version('pyodide')}`, mingo: `mingo-${version('mingo')}` };

const manifest = path.join(out, 'versions.js');
const text = `export default ${JSON.stringify(dirs)};\n`;
if (!(existsSync(manifest) && readFileSync(manifest, 'utf8') === text)) {
  rmSync(out, { recursive: true, force: true });
  const copy = (from, to, keep) => {
    mkdirSync(path.join(out, to), { recursive: true });
    for (const f of readdirSync(path.join(root, 'node_modules', from))) if (keep(f)) cpSync(path.join(root, 'node_modules', from, f), path.join(out, to, f));
  };
  copy('@electric-sql/pglite/dist', dirs.pglite, f => /^(index|initdb|pglite|chunk-.*)\.(js|wasm|data)$/.test(f));
  copy('pyodide', dirs.pyodide, f => /^(pyodide\.mjs|pyodide\.asm\.(mjs|wasm)|python_stdlib\.zip|pyodide-lock\.json)$/.test(f));
  await build({ stdin: { contents: "export * from 'mingo';", resolveDir: root }, bundle: true, format: 'esm', minify: true, outfile: path.join(out, dirs.mingo, 'mingo.js') });
  // Versões .br servidas prontas pela API (o Postgres cai de 16 MB para uns 4 MB).
  for (const dir of Object.values(dirs)) {
    for (const f of readdirSync(path.join(out, dir))) {
      const file = path.join(out, dir, f);
      if (/\.(wasm|js|mjs|data)$/.test(f)) writeFileSync(`${file}.br`, brotliCompressSync(readFileSync(file), { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }));
    }
  }
  writeFileSync(manifest, text);
}
