import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { api } from '@/lib/api';
import { normalizeRa } from '@/lib/studentAuth';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  /** faculdade, universidade, escola, colegio, curso, outro ou independente (professor avulso). */
  kind?: string;
  /** Cargo: owner (super admin), admin (gestor), diretor, coordenador... member = professor. */
  role: string;
  weekly_hours?: string | null;
  teaches?: boolean;
}

/** teacher = membro de alguma instituição; student = só matriculado em turmas. */
export type AppRole = 'teacher' | 'student' | 'none';

export interface AppUser {
  id: string;
  email: string | null;
  ra: string | null;
  full_name: string;
  account_type: 'teacher' | 'student';
  terms_version?: string | null;
  terms_accepted_at?: string | null;
  /** Gestor da plataforma (vê todas as instituições). */
  platform_admin?: boolean;
  /** Professor aceita aparecer na busca das instituições. */
  discoverable?: boolean;
  /** Mesmo conteúdo em formato de metadados (usado pelas telas). */
  user_metadata: { full_name: string; ra: string | null; account_type: string };
}

export interface AppSession {
  user: AppUser;
}

interface MePayload {
  user: Omit<AppUser, 'user_metadata'> | null;
  tenants: Tenant[];
  enrolledClassIds: string[];
}

interface AuthContextValue {
  session: AppSession | null;
  user: AppUser | null;
  /** Sessão ainda sendo restaurada ou vínculos ainda carregando. */
  loading: boolean;
  tenants: Tenant[];
  tenant: Tenant | null;
  tenantsError: string | null;
  enrolledClassIds: string[];
  role: AppRole;
  /** Aceita e-mail (professor) ou RA (aluno). */
  signIn: (login: string, password: string) => Promise<void>;
  /** Cadastro de aluno: nome completo, RA e senha. Já entra logado. */
  signUpStudent: (fullName: string, ra: string, password: string) => Promise<boolean>;
  /** RA do aluno logado (vem do cadastro). */
  studentRa: string | null;
  signOut: () => Promise<void>;
  /** Aceita a versão atual dos termos. */
  acceptTerms: () => Promise<void>;
  /** Recarrega usuário e vínculos depois de mudar o perfil. */
  applyMe: (me: any) => void;
  selectTenant: (tenantId: string) => void;
  clearTenant: () => void;
  refreshMemberships: () => Promise<void>;
}

const TENANT_STORAGE_KEY = 'classone.tenantId';

const AuthContext = createContext<AuthContextValue | null>(null);

const toUser = (u: MePayload['user']): AppUser | null =>
  u ? { ...u, user_metadata: { full_name: u.full_name, ra: u.ra, account_type: u.account_type } } : null;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [enrolledClassIds, setEnrolledClassIds] = useState<string[]>([]);
  const [tenantsError, setTenantsError] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(() => localStorage.getItem(TENANT_STORAGE_KEY));

  const apply = useCallback((me: MePayload) => {
    setUser(toUser(me.user));
    const list = [...(me.tenants || [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    setTenants(list);
    setEnrolledClassIds(me.enrolledClassIds || []);
    setTenantsError(null);
    if (list.length === 1) {
      setTenantId(list[0].id);
      localStorage.setItem(TENANT_STORAGE_KEY, list[0].id);
    }
  }, []);

  const refreshMemberships = useCallback(async () => {
    try {
      apply(await api.get<MePayload>('/auth/me'));
    } catch {
      setTenantsError('Não foi possível carregar suas instituições.');
    }
  }, [apply]);

  useEffect(() => {
    refreshMemberships().finally(() => setLoading(false));
  }, [refreshMemberships]);

  const signIn = useCallback(async (login: string, password: string) => {
    apply(await api.post<MePayload>('/auth/login', { login: login.trim(), password }));
  }, [apply]);

  const signUpStudent = useCallback(async (fullName: string, ra: string, password: string) => {
    apply(await api.post<MePayload>('/auth/signup-student', { full_name: fullName.trim(), ra: normalizeRa(ra), password, accept_terms: true }));
    return true;
  }, [apply]);

  const acceptTerms = useCallback(async () => {
    apply(await api.post<MePayload>('/me/accept-terms'));
  }, [apply]);

  const clearTenant = useCallback(() => {
    setTenantId(null);
    localStorage.removeItem(TENANT_STORAGE_KEY);
  }, []);

  const signOut = useCallback(async () => {
    await api.post('/auth/logout').catch(() => {});
    setUser(null);
    setTenants([]);
    setEnrolledClassIds([]);
    clearTenant();
  }, [clearTenant]);

  const selectTenant = useCallback((id: string) => {
    setTenantId(id);
    localStorage.setItem(TENANT_STORAGE_KEY, id);
  }, []);

  const tenant = useMemo(() => tenants.find(t => t.id === tenantId) ?? null, [tenants, tenantId]);
  const session = useMemo(() => (user ? { user } : null), [user]);
  const isStudentAccount = user?.account_type === 'student';
  const role: AppRole =
    tenants.length > 0 ? 'teacher' : enrolledClassIds.length > 0 || isStudentAccount ? 'student' : 'none';

  const value: AuthContextValue = {
    session,
    user,
    loading,
    tenants,
    tenant,
    tenantsError,
    enrolledClassIds,
    role,
    signIn,
    signUpStudent,
    studentRa: user?.ra ?? null,
    signOut,
    acceptTerms,
    applyMe: apply,
    selectTenant,
    clearTenant,
    refreshMemberships,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
};
