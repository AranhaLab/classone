import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
/** Testes de ponta a ponta contra o build de produção (API + dist), com a massa de testes no banco local. */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  // Os arquivos rodam em paralelo no mesmo banco: a conta que faz prova não é usada em outros arquivos.
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: `http://localhost:${PORT}`, locale: 'pt-BR', trace: 'retain-on-failure', serviceWorkers: 'block' },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, dependencies: ['setup'], testIgnore: /mobile\.spec\.ts/ },
    // O laboratório roda no navegador do aluno: confere também Firefox e Safari.
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, dependencies: ['setup'], testMatch: /laboratorio\.spec\.ts/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, dependencies: ['setup'], testMatch: /laboratorio\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, dependencies: ['setup'], testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: 'npm run build && node --env-file=.env server/src/index.ts',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/health`,
    timeout: 180_000,
    // E2E_REUSE=1: usa o servidor que já está na porta 3100 (sem refazer o build).
    reuseExistingServer: !!process.env.E2E_REUSE,
  },
});
