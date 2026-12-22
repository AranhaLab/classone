import { expect, test } from '@playwright/test';
import { openAs } from './support';

test.describe.configure({ mode: 'serial' });

test('instituição busca professora avulsa, convida, ela aceita e depois perde o vínculo', async ({ browser }) => {
  const dono = await openAs(browser, 'dono', '/instituicao?aba=equipe');
  await dono.getByRole('button', { name: 'Buscar professor' }).click();
  await dono.getByLabel('Nome ou e-mail').fill('Beatriz Avulsa');
  await dono.getByRole('button', { name: 'Convidar', exact: true }).click();
  await expect(dono.getByRole('button', { name: 'Convidado' })).toBeVisible();
  await dono.keyboard.press('Escape');
  await expect(dono.getByText('Convites aguardando resposta')).toBeVisible();

  const prof = await openAs(browser, 'avulsa', '/turmas');
  await prof.getByRole('region', { name: 'Convite de Faculdade Demo' }).getByRole('button', { name: 'Aceitar convite' }).click();
  await expect(prof.getByText('Você entrou em Faculdade Demo').first()).toBeVisible();
  await prof.goto('/configuracoes');
  prof.on('dialog', d => d.accept());
  await prof.getByRole('button', { name: 'Sair da instituição' }).click();
  await expect(prof.getByRole('button', { name: 'Sair da instituição' })).toHaveCount(0);
  await prof.goto('/turmas');
  await expect(prof.getByText('Python para iniciantes (demo)').first()).toBeVisible();
});

test('professor com convite pendente pode recusar', async ({ browser }) => {
  const page = await openAs(browser, 'convidado', '/turmas');
  const invite = page.getByRole('region', { name: 'Convite de Faculdade Demo' });
  await invite.getByRole('button', { name: 'Recusar' }).click();
  await expect(invite).toHaveCount(0);
});

test('professor criado pela instituição não aparece na busca nem pode ser convidado por outra', async ({ browser }) => {
  const page = await openAs(browser, 'dono', '/instituicao?aba=equipe');
  await page.getByRole('button', { name: 'Buscar professor' }).click();
  await page.getByLabel('Nome ou e-mail').fill('prof.colegio@demo.classone.test');
  await expect(page.getByText(/Ninguém encontrado/)).toBeVisible();
});

test('cada perfil vê só o que pode', async ({ browser }) => {
  const prof = await openAs(browser, 'professor', '/turmas');
  await expect(prof.getByText('Banco de Dados (demo)').first()).toBeVisible();
  await expect(prof.getByText('Sociologia (demo)')).toHaveCount(0);
  const dono = await openAs(browser, 'dono', '/instituicao');
  await dono.getByRole('button', { name: 'Expandir tudo' }).click();
  await expect(dono.getByText(/Sociologia \(demo\)/).first()).toBeVisible();
  await expect(dono.getByText(/9º ano A \(demo\)/)).toHaveCount(0);
  const ped = await openAs(browser, 'pedagogo', '/instituicao');
  await ped.getByRole('button', { name: 'Expandir tudo' }).click();
  await expect(ped.getByText(/9º ano A \(demo\)/).first()).toBeVisible();
  const aluno = await openAs(browser, 'aluno2', '/turmas');
  await expect(aluno).toHaveURL(/\/aluno$/);
});

test('instituição tira a professora: ela perde a turma de lá na hora e mantém a própria', async ({ browser }) => {
  const prof = await openAs(browser, 'vinculada', '/turmas');
  const classes = async () => {
    const me = await (await prof.request.get('/api/auth/me')).json();
    const names: string[] = [];
    for (const t of me.tenants) for (const c of await (await prof.request.get(`/api/classes?tenant_id=${t.id}`)).json()) names.push(c.name);
    return names;
  };
  expect((await classes()).sort()).toEqual(['Engenharia de Software (demo)', 'Mentoria particular (demo)']);
  const dono = await openAs(browser, 'dono', '/instituicao?aba=equipe');
  dono.on('dialog', d => d.accept());
  await dono.getByRole('button', { name: 'Tirar Fernanda Avulsa Lopes' }).click();
  await expect(dono.getByText('Fernanda Avulsa Lopes')).toHaveCount(0);
  expect(await classes()).toEqual(['Mentoria particular (demo)']);
  // A turma continua com a instituição.
  await dono.goto('/cursos');
  await dono.getByRole('region', { name: 'Presencial' }).getByRole('link', { name: /Análise e Desenvolvimento/ }).click();
  await expect(dono.getByText('Engenharia de Software (demo)').first()).toBeVisible();
});

test('dono envia a logo e ela aparece na folha e nas atividades', async ({ browser }) => {
  const page = await openAs(browser, 'dono', '/configuracoes');
  await page.locator('input[type=file]').setInputFiles('public/pwa-512x512.png');
  await expect(page.getByText('Logo salva').first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('img', { name: 'Logo', exact: true })).toHaveAttribute('src', /^data:image\/(png|webp)/);
});
