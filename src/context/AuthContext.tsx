import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { isStudentEmail, loginToEmail, normalizeRa, raFromEmail, raToEmail } from '@/lib/studentAuth';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  role: string;
}

/** teacher = membro de alguma instituição; student = só matriculado em turmas. */
export type AppRole = 'teacher' | 'student' | 'none';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  /** Sessão ainda sendo restaurada ou vínculos ainda carregando. */
  loading: boolean;
  tenants: Tenant[];
  tenant: Tenant | null;
  tenantsError: string | null;
  enrolledClassIds: string[];
  role: AppRole;
  /** Aceita e-mail (professor) ou RA (aluno). */
  signIn: (login: string, password: string) => Promise<void>;
  /** Retorna true se já entrou logado (sem confirmação de e-mail pendente). */
  signUp: (fullName: string, email: string, password: string, extra?: Record<string, string>) => Promise<boolean>;
  /** Cadastro de aluno: nome completo, RA e senha. Retorna true se já entrou logado. */
  signUpStudent: (fullName: string, ra: string, password: string) => Promise<boolean>;
  /** RA do aluno logado (vem do cadastro). */
  studentRa: string | null;
  signOut: () => Promise<void>;
  selectTenant: (tenantId: string) => void;
  clearTenant: () => void;
  refreshMemberships: () => Promise<void>;
}

const TENANT_STORAGE_KEY = 'classone.tenantId';

const AuthContext = createContext<AuthContextValue | null>(null);

async function loadTenants(userId: string): Promise<Tenant[]> {
  const { data, error } = await (supabase as any)
    .from('tenant_members')
    .select('role, tenants ( id, name, slug )')
    .eq('user_id', userId);

  if (error) throw error;
  return (data || [])
    .filter((row: any) => row.tenants)
    .map((row: any) => ({ ...row.tenants, role: row.role }))
    .sort((a: Tenant, b: Tenant) => a.name.localeCompare(b.name, 'pt-BR'));
}

async function loadEnrollments(userId: string): Promise<string[]> {
  const { data, error } = await (supabase as any)
    .from('class_students')
    .select('class_id')
    .eq('user_id', userId);
  // Tabela pode ainda não existir no banco: trata como "sem turmas".
  if (error) return [];
  return (data || []).map((r: any) => r.class_id as string);
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [enrolledClassIds, setEnrolledClassIds] = useState<string[]>([]);
  const [membershipsLoading, setMembershipsLoading] = useState(false);
  const [tenantsError, setTenantsError] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(() => localStorage.getItem(TENANT_STORAGE_KEY));

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  const loadMemberships = useCallback(async (uid: string, isCancelled: () => boolean = () => false) => {
    setMembershipsLoading(true);
    setTenantsError(null);
    try {
      const [list, enrollments] = await Promise.all([
        loadTenants(uid).catch(() => {
          if (!isCancelled()) setTenantsError('Não foi possível carregar suas instituições.');
          return [] as Tenant[];
        }),
        loadEnrollments(uid),
      ]);
      if (isCancelled()) return;
      setTenants(list);
      setEnrolledClassIds(enrollments);
      if (list.length === 1) {
        setTenantId(list[0].id);
        localStorage.setItem(TENANT_STORAGE_KEY, list[0].id);
      }
    } finally {
      if (!isCancelled()) setMembershipsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userId) {
      setTenants([]);
      setEnrolledClassIds([]);
      setTenantsError(null);
      return;
    }
    let cancelled = false;
    loadMemberships(userId, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [userId, loadMemberships]);

  const refreshMemberships = useCallback(async () => {
    if (userId) await loadMemberships(userId);
  }, [userId, loadMemberships]);

  const signIn = useCallback(async (login: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: loginToEmail(login), password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (fullName: string, email: string, password: string, extra?: Record<string, string>) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { ...extra, full_name: fullName.trim() },
        emailRedirectTo: window.location.href,
      },
    });
    if (error) throw error;
    return Boolean(data.session);
  }, []);

  const signUpStudent = useCallback(async (fullName: string, ra: string, password: string) => {
    const cleanRa = normalizeRa(ra);
    const { data, error } = await supabase.auth.signUp({
      email: raToEmail(cleanRa),
      password,
      options: { data: { full_name: fullName.trim(), ra: cleanRa, account_type: 'student' } },
    });
    if (error) throw error;
    return Boolean(data.session);
  }, []);

  const clearTenant = useCallback(() => {
    setTenantId(null);
    localStorage.removeItem(TENANT_STORAGE_KEY);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    clearTenant();
  }, [clearTenant]);

  const selectTenant = useCallback((id: string) => {
    setTenantId(id);
    localStorage.setItem(TENANT_STORAGE_KEY, id);
  }, []);

  const tenant = useMemo(() => tenants.find(t => t.id === tenantId) ?? null, [tenants, tenantId]);
  const sessionUser = session?.user ?? null;
  const isStudentAccount =
    sessionUser?.user_metadata?.account_type === 'student' || isStudentEmail(sessionUser?.email);
  const studentRa = (sessionUser?.user_metadata?.ra as string | undefined) || raFromEmail(sessionUser?.email);
  const role: AppRole =
    tenants.length > 0 ? 'teacher' : enrolledClassIds.length > 0 || isStudentAccount ? 'student' : 'none';

  const value: AuthContextValue = {
    session,
    user: session?.user ?? null,
    loading: sessionLoading || membershipsLoading,
    tenants,
    tenant,
    tenantsError,
    enrolledClassIds,
    role,
    signIn,
    signUp,
    signUpStudent,
    studentRa,
    signOut,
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
