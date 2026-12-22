import { expect, test } from '@playwright/test';
import { openActivity, openAs, writeCode } from './support';

test.describe.configure({ mode: 'serial' });

test('prova na tela: sair bloqueia, professor libera, só entrega completa', async ({ browser }) => {
  const prof = await openAs(browser, 'professor', '/turmas');
  await openActivity(prof, 'Banco de Dados', 'Prova prática de SQL');
  const alice = prof.getByRole('listitem', { name: 'Alice Martins' });
  await expect(prof.getByRole('listitem', { name: 'Camila Duarte' })).toContainText('Bloqueado');

  const page = await openAs(browser, 'aluno', '/aluno');
  await page.getByRole('link', { name: /Prova prática de SQL/ }).click();
  await page.getByRole('button', { name: 'Começar a prova' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await expect(page.getByRole('button', { name: 'Entregar prova' })).toBeDisabled();
  await page.getByRole('button', { name: 'HAVING' }).click();
  await expect(alice).toContainText('1/3 respondidas');

  // Sair da tela cheia cobre e bloqueia.
  await page.evaluate(() => document.exitFullscreen());
  const cover = page.getByRole('alertdialog', { name: 'Você saiu da prova' });
  await expect(cover).toContainText('Prova bloqueada');
  await expect(page.getByRole('button', { name: 'HAVING' })).toHaveCount(0);
  // Outra página da área do aluno volta para a prova.
  page.on('dialog', d => d.accept());
  const redirected = page.waitForResponse('**/api/me/exam');
  await page.goto('/aluno/conta');
  await redirected;
  await expect(page).toHaveURL(/\/aluno\/prova\//);
  await expect(cover).toContainText('Prova bloqueada');

  await alice.getByRole('button', { name: 'Liberar' }).click();
  await page.getByRole('button', { name: 'Voltar à prova' }).click();
  await expect(page.getByRole('button', { name: 'HAVING' })).toHaveAttribute('aria-pressed', 'true');

  const q = (n: number) => page.getByRole('region', { name: `Pergunta ${n}` });
  await writeCode(q(2), /Código da pergunta 2/, "SELECT nome, cidade FROM clientes WHERE cidade = 'Maringá' ORDER BY nome");
  await writeCode(q(3), /Código da pergunta 3/, 'SELECT 1');
  await page.getByRole('button', { name: 'Entregar prova' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Entregar' }).click();
  await expect(page.getByText(/A nota e a correção aparecem quando o professor encerrar/)).toBeVisible({ timeout: 30_000 });
  await expect(alice).toContainText('Entregou');

  // Encerrar recolhe quem ainda fazia (Camila) e mostra a nota.
  prof.on('dialog', d => d.accept());
  await prof.getByRole('button', { name: 'Encerrar prova' }).click();
  await expect(prof.getByRole('listitem', { name: 'Camila Duarte' })).toContainText('Entregou');
  await page.reload();
  await expect(q(2).getByText('2 de 2')).toBeVisible();
  await expect(q(3).getByText('0 de 3')).toBeVisible();
});

test('prova no papel: aluno testa, não entrega; professor encerra e lança pontos', async ({ browser }) => {
  const page = await openAs(browser, 'papel', '/aluno');
  await page.getByRole('link', { name: /Prova de SQL no papel/ }).click();
  await page.getByRole('button', { name: 'Começar a prova' }).click();
  await expect(page.getByText(/Só a folha será corrigida/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entregar prova' })).toHaveCount(0);

  const prof = await openAs(browser, 'professor', '/turmas');
  prof.on('dialog', d => d.accept());
  await openActivity(prof, 'Banco de Dados', 'Prova de SQL no papel');
  await prof.getByRole('listitem', { name: 'Elisa Campos' }).getByRole('button', { name: 'Encerrar' }).click();
  await expect(page).toHaveURL(/\/aluno\/atividades\//);
  await prof.getByRole('tab', { name: /Resultados/ }).click();
  await prof.getByRole('button', { name: 'Corrigir' }).click();
  await prof.getByLabel(/Pontos \(de 2\)/).fill('2');
  await prof.getByLabel(/Pontos \(de 3\)/).fill('1.5');
  await prof.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(prof.getByRole('row', { name: /Elisa Campos/ })).toContainText('7');
});
