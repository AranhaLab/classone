import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { ClassRoom, fetchClasses, friendlyError } from '@/lib/classService';

/** Turmas da instituição atual. */
export function useClasses() {
  const { tenant } = useAuth();
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    setLoading(true);
    fetchClasses(tenant.id)
      .then(setClasses)
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar as turmas.')))
      .finally(() => setLoading(false));
  }, [tenant?.id]);

  return { classes, loading, error };
}
