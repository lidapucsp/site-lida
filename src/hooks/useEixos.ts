import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

type Eixo = Database['public']['Tables']['eixos']['Row'];

export function useEixos({ includeInactive = false }: { includeInactive?: boolean } = {}) {
  const [eixos, setEixos] = useState<Eixo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchEixos = useCallback(async () => {
    try {
      setLoading(true);
      let query = supabase
        .from('eixos')
        .select('*')
        .order('ordem', { ascending: true });

      if (!includeInactive) query = query.eq('ativo', true);

      const { data, error } = await query;

      if (error) throw error;
      setEixos(data || []);
    } catch (err) {
      setError(err as Error);
      console.error('Erro ao buscar eixos:', err);
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    fetchEixos();
  }, [fetchEixos]);

  return { eixos, loading, error, refetch: fetchEixos };
}
