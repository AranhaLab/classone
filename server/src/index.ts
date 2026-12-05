import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { migrate } from './migrate.ts';
import { pool } from './db.ts';
import { api } from './routes.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = path.relative(process.cwd(), path.join(root, 'dist')) || '.';

const app = new Hono();

app.get('/health', async c => {
  await pool.query('SELECT 1');
  return c.json({ ok: true });
});

app.route('/api', api);

// Front (build do Vite). Arquivos com hash: cache longo; o resto: no-cache (PWA atualiza).
app.use('/assets/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'public, max-age=31536000, immutable');
});
app.use('*', serveStatic({
  root: dist,
  onFound: (p, c) => {
    if (!p.includes('/assets/')) c.header('Cache-Control', 'no-cache');
  },
}));

// SPA: qualquer outra rota devolve o index.html (react-router).
let indexHtml: string | null = null;
app.get('*', async c => {
  indexHtml ??= await readFile(path.join(root, 'dist/index.html'), 'utf8').catch(() => null);
  if (!indexHtml) return c.text('Front não compilado: rode npm run build', 503);
  c.header('Cache-Control', 'no-cache');
  return c.html(indexHtml);
});

await migrate();

const port = Number(process.env.PORT || 3000);
serve({ fetch: app.fetch, port }, () => console.log(`Class One ouvindo na porta ${port}`));
