import { expect, test } from '@playwright/test';
import { statePath, tap, writeCode } from './support';

test.use({ storageState: statePath('aluno2') });

test.beforeEach(async ({ page }) => { await page.goto('/aluno/laboratorio'); });
const out = 'Resultado';

test('SQL roda de verdade e mostra erro claro', async ({ page }) => {
  await tap(page.getByRole('button', { name: 'Rodar' }));
  await expect(page.getByLabel(out)).toContainText('Bruno', { timeout: 30_000 });
  await writeCode(page, 'Seu código', 'SELECT * FROM nao_existe');
  await tap(page.getByRole('button', { name: 'Rodar' }));
  await expect(page.getByLabel(out)).toContainText('does not exist');
  await tap(page.getByRole('button', { name: 'Ver tabelas' }));
  await expect(page.getByText(/id integer/)).toBeVisible();
});

test('MongoDB consulta coleções', async ({ page }) => {
  await tap(page.getByRole('tab', { name: 'MongoDB' }));
  await writeCode(page, 'Seu código', "db.clientes.aggregate([{ $group: { _id: null, total: { $sum: 1 } } }])");
  await tap(page.getByRole('button', { name: 'Rodar' }));
  await expect(page.getByLabel(out)).toContainText('"total": 2');
});

test('JavaScript lê entrada e laço infinito é interrompido', async ({ page }) => {
  await tap(page.getByRole('tab', { name: 'JavaScript', exact: true }));
  await writeCode(page, 'Seu código', "console.log('oi ' + prompt())");
  await page.getByLabel(/Entrada do programa/).fill('Ana');
  await tap(page.getByRole('button', { name: 'Rodar' }));
  await expect(page.getByLabel(out)).toContainText('oi Ana');
  await writeCode(page, 'Seu código', 'while (true) {}');
  await tap(page.getByRole('button', { name: 'Rodar' }));
  await expect(page.getByLabel(out)).toContainText(/tempo|segundos/i, { timeout: 30_000 });
});

test('Python executa', async ({ page }) => {
  await tap(page.getByRole('tab', { name: 'Python' }));
  await writeCode(page, 'Seu código', 'print(sum(range(5)))');
  await tap(page.getByRole('button', { name: 'Rodar' }));
  await expect(page.getByLabel(out)).toContainText('10', { timeout: 40_000 });
});

test('página web renderiza sem acesso ao sistema', async ({ page }) => {
  await tap(page.getByRole('tab', { name: 'HTML, CSS e JS' }));
  await writeCode(page, 'Seu código', "<h1>Minha página</h1><p id=x></p><script>try { document.getElementById('x').textContent = parent.document.title } catch { document.getElementById('x').textContent = 'isolado' }</script>");
  await tap(page.getByRole('button', { name: 'Renderizar' }));
  const frame = page.frameLocator('iframe[title="Página renderizada"]');
  await expect(frame.getByRole('heading', { name: 'Minha página' })).toBeVisible();
  await expect(frame.getByText('isolado')).toBeVisible();
});

test('código do aluno não alcança a API com a sessão', async ({ page }) => {
  await tap(page.getByRole('tab', { name: 'JavaScript', exact: true }));
  await writeCode(page, 'Seu código', `try { const r = await fetch('${new URL(page.url()).origin}/api/auth/me', { credentials: 'include' }); console.log('status', r.status, await r.text()); } catch (e) { console.log('bloqueado'); }`);
  await tap(page.getByRole('button', { name: 'Rodar' }));
  await expect(page.getByLabel(out)).toContainText('bloqueado');
});
