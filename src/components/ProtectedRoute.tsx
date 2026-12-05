import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export const FullScreenLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <Loader2 className="w-7 h-7 text-primary animate-spin" />
  </div>
);

/** Área do professor: exige login e uma instituição escolhida. */
const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { session, tenant, role, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullScreenLoader />;
  if (session && role === 'student') return <Navigate to="/aluno" replace />;
  if (!session || !tenant) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
};

/** Área do aluno: exige login. */
export const StudentRoute = ({ children }: { children: ReactNode }) => {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullScreenLoader />;
  if (!session) return <Navigate to="/aluno/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
};

export default ProtectedRoute;
