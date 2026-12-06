import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Context } from 'hono';
import { asOwner, type Db } from './db.ts';

const secretText = process.env.JWT_SECRET;
if (!secretText || secretText.length < 32) throw new Error('JWT_SECRET precisa ter pelo menos 32 caracteres');
const secret = new TextEncoder().encode(secretText);

export const COOKIE = 'classone_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 dias

export interface AppUser {
  id: string;
  email: string | null;
  ra: string | null;
  full_name: string;
  account_type: 'teacher' | 'student';
  terms_version?: string | null;
  terms_accepted_at?: string | null;
}

/** RA em maiúsculas, só letras, números, ponto, hífen e sublinhado. */
export const normalizeRa = (value: string) => String(value || '').toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 20);

export const checkPassword = (password: string, hash: string) => bcrypt.compare(String(password || ''), hash);

export const hashPassword = (password: string) => bcrypt.hash(password, 10);

export async function startSession(c: Context, userId: string) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId)
    .setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret);
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: (c.req.header('x-forwarded-proto') || new URL(c.req.url).protocol.replace(':', '')) === 'https',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export const endSession = (c: Context) => deleteCookie(c, COOKIE, { path: '/' });

/** Id do usuário do cookie de sessão (ou null). */
export async function sessionUserId(c: Context): Promise<string | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

const USER_COLUMNS = 'id, email, ra, full_name, account_type, terms_version, terms_accepted_at';

/** Versão atual dos Termos de Uso e da Política de Privacidade (igual a src/lib/legal.ts). */
export const TERMS_VERSION = '2026-12-06';

export const findUser = (db: Db, id: string) =>
  db.query<AppUser>(`SELECT ${USER_COLUMNS} FROM app.users WHERE id = $1`, [id]).then(r => r.rows[0] ?? null);

/** Login aceita e-mail (professor) ou RA (aluno). */
export async function checkLogin(login: string, password: string): Promise<AppUser | null> {
  const value = String(login || '').trim();
  return asOwner(async db => {
    const { rows } = value.includes('@')
      ? await db.query(`SELECT ${USER_COLUMNS}, password_hash FROM app.users WHERE lower(email) = lower($1)`, [value])
      : await db.query(`SELECT ${USER_COLUMNS}, password_hash FROM app.users WHERE ra = $1`, [normalizeRa(value)]);
    const row = rows[0];
    if (!row || !(await bcrypt.compare(String(password || ''), row.password_hash))) return null;
    delete row.password_hash;
    return row as AppUser;
  });
}

export async function createUser(db: Db, input: { email?: string | null; ra?: string | null; full_name: string; account_type: 'teacher' | 'student'; password: string; terms_version?: string | null }) {
  const { rows } = await db.query<AppUser>(
    `INSERT INTO app.users (email, ra, full_name, account_type, password_hash, terms_version, terms_accepted_at)
     VALUES ($1, $2, $3, $4, $5, $6::text, CASE WHEN $6::text IS NULL THEN NULL ELSE now() END) RETURNING ${USER_COLUMNS}`,
    [input.email?.trim().toLowerCase() || null, input.ra || null, input.full_name.trim(), input.account_type, await hashPassword(input.password), input.terms_version ?? null],
  );
  return rows[0];
}
