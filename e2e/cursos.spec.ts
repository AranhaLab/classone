import { expect, test } from '@playwright/test';
import { openAs } from './support';

const FAC = 'de300000-0000-4000-8000-000000000201';
const COL = 'de300000-0000-4000-8000-000000000202';

test('faculdade: painel abre curso e mostra as disciplinas, com EAD separado', async ({ browser }) => {
  const page = await openAs(browser, 'dono', '/instituicao');
  await expect(page.getByRole('navigation', { name: 'Principal' }).first().getByRole('link', { name: 'Cursos' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Principal' }).first().getByRole('link', { name: 'Turmas' })).toHaveCount(0);
  const law = page.getByRole('region', { name: 'Presencial' }).getByRole('button', { name: /Direito/ });
  await expect(page.getByRole('link', { name: 'Sociologia' })).toHaveCount(0);
  await law.click();
  await expect(page.getByRole('link', { name: 'Sociologia' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Banco de Dados' })).toHaveCount(0);
  await page.getByRole('region', { name: 'EAD' }).getByRole('button', { name: /Análise/ }).click();
  await expect(page.getByRole('link', { name: 'Redes de Computadores' })).toBeVisible();
});

test('escola: séries em ordem, por etapa', async ({ browser }) => {
  const page = await openAs(browser, 'pedagogo', '/cursos');
  await expect(page.getByRole('heading', { name: 'Séries' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ensino médio' }).getByRole('link')).toHaveText([/^1º ano/, /^2º ano/, /^3º ano/]);
  // Pedagogo só consulta.
  await expect(page.getByRole('button', { name: 'Nova série' })).toHaveCount(0);
  await page.getByRole('link', { name: /9º ano/ }).click();
  await expect(page.getByRole('region', { name: 'Obrigatória' }).getByText('9º ano A (demo)')).toBeVisible();
});

test('gestão cria curso EAD, cria turma dentro, renomeia e não exclui com turma', async ({ browser }) => {
  const page = await openAs(browser, 'dono', '/cursos');
  await page.getByRole('button', { name: 'Novo curso' }).click();
  await page.getByLabel('Nome').fill('Pedagogia Teste');
  await page.getByRole('combobox', { name: 'Modalidade' }).click();
  await page.getByRole('option', { name: 'EAD' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { name: 'Pedagogia Teste' })).toBeVisible();

  await page.getByRole('button', { name: 'Nova turma' }).click();
  await expect(page.getByRole('combobox', { name: 'Curso' })).toContainText('Pedagogia Teste');
  await page.getByLabel('Nome da turma').fill('Didática 1');
  await page.getByRole('combobox', { name: 'Categoria da disciplina' }).click();
  await page.getByRole('option', { name: 'Eletiva' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Criar turma' }).click();
  await page.getByRole('link', { name: 'Pedagogia Teste' }).click();
  await expect(page.getByRole('region', { name: 'Eletiva' }).getByText('Didática 1')).toBeVisible();

  page.on('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Editar curso' }).click();
  await page.getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByText(/Ainda há turmas aqui/).first()).toBeVisible();
  await page.getByLabel('Nome').fill('Pedagogia Renomeada');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { name: 'Pedagogia Renomeada' })).toBeVisible();
});

test('curso é isolado por instituição e por cargo', async ({ browser }) => {
  const prof = await openAs(browser, 'professor', '/cursos');
  await expect(prof).toHaveURL(/\/turmas$/);
  expect((await prof.request.post('/api/courses', { data: { tenant_id: FAC, name: 'Invasão' } })).status()).toBe(403);
  expect(await (await prof.request.get(`/api/courses?tenant_id=${COL}`)).json()).toEqual([]);

  const ped = await openAs(browser, 'pedagogo', '/instituicao');
  const other = (await (await ped.request.get(`/api/courses?tenant_id=${COL}`)).json())[0];
  const dono = await openAs(browser, 'dono', '/instituicao');
  expect((await dono.request.post('/api/classes', { data: { tenant_id: FAC, name: 'X', school_year: 2026, course_id: other.id } })).status()).toBe(400);
  expect((await dono.request.patch(`/api/courses/${other.id}`, { data: { tenant_id: FAC, name: 'Y' } })).status()).toBe(404);
  expect((await dono.request.delete(`/api/courses/${other.id}?tenant_id=${FAC}`)).status()).toBe(404);
});
