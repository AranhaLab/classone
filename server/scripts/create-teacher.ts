/**
 * Cria (ou atualiza a senha de) um professor e o vincula a uma instituição.
 *
 *   node server/scripts/create-teacher.ts <email> "<Nome completo>" [slug-da-instituicao] [owner|admin|member]
 *
 * A senha é pedida no terminal (ou vem de TEACHER_PASSWORD). A instituição
 * padrão é "classone", criada pela migração 0002.
 */
import { createInterface } from 'node:readline/promises';
import { pool } from '../src/db.ts';
import { hashPassword } from '../src/auth.ts';
import { migrate } from '../src/migrate.ts';

const [email, fullName, slug = 'classone', role = 'owner'] = process.argv.slice(2);
if (!email || !email.includes('@') || !fullName) {
  console.error('Uso: node server/scripts/create-teacher.ts <email> "<Nome completo>" [slug] [owner|admin|member]');
  process.exit(1);
}

let password = process.env.TEACHER_PASSWORD;
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = await rl.question('Senha do professor (mín. 8 caracteres): ');
  rl.close();
}
if (!password || password.length < 8) {
  console.error('Senha curta demais.');
  process.exit(1);
}

await migrate();
const client = await pool.connect();
try {
  await client.query('BEGIN');
  const tenant = (await client.query('SELECT id, name FROM tenants WHERE slug = $1', [slug])).rows[0];
  if (!tenant) throw new Error(`Instituição "${slug}" não existe.`);
  const hash = await hashPassword(password);
  const user = (await client.query(
    `INSERT INTO app.users (email, full_name, account_type, password_hash) VALUES (lower($1), $2, 'teacher', $3)
     ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, password_hash = EXCLUDED.password_hash, account_type = 'teacher'
     RETURNING id`, [email.trim(), fullName.trim(), hash])).rows[0];
  await client.query(
    `INSERT INTO tenant_members (tenant_id, user_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = EXCLUDED.role`, [tenant.id, user.id, role]);
  await client.query('COMMIT');
  console.log(`Professor ${email} pronto na instituição "${tenant.name}" (${role}).`);
} catch (err) {
  await client.query('ROLLBACK');
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
