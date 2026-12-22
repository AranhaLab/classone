import { expect, test } from '@playwright/test';
import { openAs } from './support';

test('áreas principais não estouram a largura do celular', async ({ browser }) => {
  for (const [role, paths] of [['professor', ['/turmas', '/laboratorio', '/configuracoes']], ['aluno2', ['/aluno', '/aluno/laboratorio']], ['dono', ['/instituicao', '/cursos']]] as const) {
    for (const path of paths) {
      const page = await openAs(browser, role, path);
      await expect(page.getByRole('main').or(page.getByRole('heading')).first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(1);
      await page.context().close();
    }
  }
});
