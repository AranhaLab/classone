import { expect, test as setup } from '@playwright/test';
import { ROLES, type Role, demoPassword, statePath } from './support';

for (const [role, login] of Object.entries(ROLES)) {
  setup(`entrar como ${role}`, async ({ request }) => {
    const res = await request.post('/api/auth/login', { data: { login, password: demoPassword() } });
    expect(res.ok(), await res.text()).toBeTruthy();
    await request.storageState({ path: statePath(role as Role) });
  });
}
