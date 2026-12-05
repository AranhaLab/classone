import pg from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL não definida');

export const pool = new pg.Pool({ connectionString, max: Number(process.env.DB_POOL_MAX || 10) });

// NUMERIC e BIGINT chegam como texto; o front já converte com Number().
// DATE fica como texto 'YYYY-MM-DD' (sem fuso).
pg.types.setTypeParser(1082, (v: string) => v);

export type Db = pg.PoolClient;

/**
 * Executa `fn` numa transação com o papel e o usuário da requisição.
 * As políticas de RLS do banco usam app.uid(), preenchido aqui.
 */
export async function withUser<T>(userId: string | null, fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(userId ? 'SET LOCAL ROLE app_user' : 'SET LOCAL ROLE app_anon');
    await client.query("SELECT set_config('app.user_id', $1, true)", [userId ?? '']);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Acesso como dono do banco (sem RLS): só para autenticação e scripts. */
export async function asOwner<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}
