/**
 * Marca (ou desmarca) uma conta como gestor da plataforma (vê /plataforma com todas as instituições).
 *
 *   node server/scripts/set-platform-admin.ts <email> [off]
 */
import { pool } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';

const [email, flag] = process.argv.slice(2);
if (!email || !email.includes('@')) {
  console.error('Uso: node server/scripts/set-platform-admin.ts <email> [off]');
  process.exit(1);
}
await migrate();
const r = await pool.query('UPDATE app.users SET platform_admin = $2 WHERE lower(email) = lower($1) RETURNING full_name', [email.trim(), flag !== 'off']);
console.log(r.rowCount ? `${r.rows[0].full_name}: gestor da plataforma ${flag === 'off' ? 'desligado' : 'ligado'}.` : 'Conta não encontrada.');
await pool.end();
