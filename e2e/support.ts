import { readFileSync } from 'node:fs';
import { type Browser, type Locator, type Page, expect } from '@playwright/test';

/** Contas da massa de testes (server/scripts/seed-demo.ts) usadas na suíte. */
export const ROLES = {
  dono: 'dono.faculdade@demo.classone.test',
  pedagogo: 'pedagogo.colegio@demo.classone.test',
  professor: 'prof.tecnologia@demo.classone.test',
  avulsa: 'avulso.busca@demo.classone.test',
  convidado: 'avulso.convite@demo.classone.test',
  vinculada: 'avulso.vinculado@demo.classone.test',
  /** Só em prova.spec.ts: abrir esta conta em outro lugar durante a prova bloqueia a prova. */
  aluno: 'DEMO01',
  aluno2: 'DEMO02',
  bloqueada: 'DEMO03',
  papel: 'DEMO05',
} as const;
export type Role = keyof typeof ROLES;

export const statePath = (role: Role) => `playwright/.auth/${role}.json`;
export const demoPassword = () => process.env.DEMO_PASSWORD ?? /^DEMO_PASSWORD=(.*)$/m.exec(readFileSync('.env', 'utf8'))?.[1] ?? '';

export async function openAs(browser: Browser, role: Role, path: string): Promise<Page> {
  const context = await browser.newContext({ storageState: statePath(role) });
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

/**
 * Clique que também funciona no WebKit do macOS 26, onde o clique por coordenada do Playwright
 * falha até em página em branco ("<html> intercepts pointer events"). Nos outros é o clique normal.
 */
export const tap = (l: Locator) => (l.page().context().browser()?.browserType().name() === 'webkit' ? l.dispatchEvent('click') : l.click());

/** Troca todo o conteúdo do editor de código. */
export async function writeCode(scope: Page | Locator, label: string | RegExp, code: string) {
  const editor = scope.getByRole('textbox', { name: label });
  await editor.focus();
  await editor.press('ControlOrMeta+a');
  const page = 'keyboard' in scope ? scope : scope.page();
  await page.keyboard.insertText(code);
}

export async function openActivity(page: Page, className: string, title: string) {
  await page.goto('/turmas');
  await page.getByRole('link', { name: className }).first().click();
  await page.getByRole('link', { name: new RegExp(title) }).first().click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}
