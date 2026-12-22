import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** Refaz a massa de testes antes da suíte. Só aceita banco local. */
export default function globalSetup() {
  const url = /^DATABASE_URL=(.*)$/m.exec(readFileSync('.env', 'utf8'))?.[1] ?? '';
  if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('Os testes e2e só rodam com DATABASE_URL em localhost.');
  execFileSync('node', ['--env-file=.env', 'server/scripts/seed-demo.ts'], { stdio: 'pipe' });
}
