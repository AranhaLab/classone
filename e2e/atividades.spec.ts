import { expect, test } from '@playwright/test';
import { openActivity, openAs, writeCode } from './support';

test('aluno resolve a lista de SQL e recebe 10 na hora', async ({ browser }) => {
  const page = await openAs(browser, 'aluno2', '/aluno');
  await page.getByRole('link', { name: /Lista de SQL/ }).click();
  await expect(page.getByAltText('Logo de Faculdade Demo')).toBeVisible();
  const q = (n: number) => page.getByRole('region', { name: `Pergunta ${n}` });
  await writeCode(q(1), /Código da pergunta 1/, "SELECT nome, cidade FROM clientes WHERE cidade = 'Maringá' ORDER BY nome");
  await q(1).getByRole('button', { name: 'Rodar' }).click();
  await expect(q(1).getByLabel('Resultado')).toContainText('Carla', { timeout: 30_000 });
  // As outras duas são entregues sem rodar: o sistema roda antes de enviar.
  await writeCode(q(2), /Código da pergunta 2/, 'SELECT nome, SUM(valor) t FROM clientes JOIN pedidos ON cliente_id = clientes.id GROUP BY nome ORDER BY t DESC');
  await writeCode(q(3), /Código da pergunta 3/, 'CREATE TABLE produtos (id INT PRIMARY KEY, nome TEXT, preco NUMERIC)');
  await page.getByRole('button', { name: 'Enviar respostas' }).click();
  await expect(q(1).getByText('2 de 2')).toBeVisible({ timeout: 30_000 });
  await expect(q(2).getByText('3 de 3')).toBeVisible();
  await expect(q(3).getByText('3 de 3')).toBeVisible();
});

test('professor corrige a página web e o aluno vê a nota', async ({ browser }) => {
  const prof = await openAs(browser, 'professor', '/turmas');
  await openActivity(prof, 'Programação', 'Página de apresentação');
  await prof.getByRole('button', { name: 'Corrigir' }).click();
  await prof.getByRole('button', { name: 'Renderizar' }).click();
  await expect(prof.frameLocator('iframe[title="Página renderizada"]').getByRole('heading', { name: 'Bruno Farias' })).toBeVisible();
  await prof.getByLabel(/Pontos \(de 10\)/).fill('8,5');
  await prof.getByLabel('Comentário para o aluno').fill('Bom começo');
  await prof.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(prof.getByRole('button', { name: 'Ver correção' })).toBeVisible();
  const aluno = await openAs(browser, 'aluno2', '/aluno');
  await aluno.getByRole('link', { name: /Página de apresentação/ }).click();
  await expect(aluno.getByText('Bom começo')).toBeVisible();
  await expect(aluno.getByText('8.5 de 10')).toBeVisible();
});

test('professor cria questão de SQL com gabarito gerado', async ({ browser }) => {
  const page = await openAs(browser, 'professor', '/turmas');
  await page.getByRole('link', { name: 'Banco de Dados' }).first().click();
  await page.getByRole('link', { name: /Nova atividade/ }).or(page.getByRole('button', { name: /Nova atividade/ })).first().click();
  await page.getByLabel(/Título/).fill('Criada no teste');
  await page.getByRole('button', { name: 'Código ou banco de dados' }).click();
  await page.getByPlaceholder(/pergunta|enunciado/i).last().fill('Conte os clientes');
  await writeCode(page, 'Solução', 'SELECT count(*) FROM clientes');
  await page.getByRole('button', { name: 'Rodar e usar como gabarito' }).click();
  await expect(page.getByText('Correção automática ligada.')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /Salvar|Publicar|Criar/ }).first().click();
  await expect(page).toHaveURL(/atividades(\/[0-9a-f-]{36}|$)/);
});

test('folha impressa sai com logo, linhas e gabarito só para o professor', async ({ browser }) => {
  const page = await openAs(browser, 'professor', '/turmas');
  await openActivity(page, 'Banco de Dados', 'Prova prática de SQL');
  await page.getByRole('tab', { name: 'Perguntas' }).click();
  await page.getByRole('link', { name: 'Imprimir' }).click();
  await expect(page.getByRole('article').getByText('Faculdade Demo')).toBeVisible();
  await expect(page.getByRole('article').getByText(/cidade text/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('ORDER BY nome;')).toHaveCount(0);
  await page.getByLabel('Respostas (professor)').check();
  await expect(page.getByText(/ORDER BY nome;/)).toBeVisible();
  await page.getByLabel('Folha de gabarito').check();
  await expect(page.getByRole('heading', { name: 'Folha de gabarito' })).toBeVisible();
});
