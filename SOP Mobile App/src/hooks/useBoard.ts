import { useCallback, useEffect, useState } from 'react';
import { fetchBoardData, type BoardData } from '../api/board';
import { supabase } from '../lib/supabase';
import { storeNow } from '../lib/time';
import type { Company } from '../types/domain';

export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting';

export function useBoard(
  company: Company | null | undefined,
  options?: { includeInactiveChecklists?: boolean; overrideDate?: string }
) {
  const includeInactive = options?.includeInactiveChecklists ?? false;
  const [now, setNow] = useState<Date>(() => new Date());

  const activeStoreDate = company
    ? options?.overrideDate || storeNow(company, now).storeDate
    : '';

  const [data, setData] = useState<BoardData>({
    checklists: [],
    tasks: [],
    completions: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('connecting');

  const reload = useCallback(
    async (mode: 'full' | 'silent' | 'pull' = 'full') => {
      if (!company || !activeStoreDate) return;
      if (mode === 'full') setLoading(true);
      if (mode === 'pull') setRefreshing(true);
      try {
        const result = await fetchBoardData(company.id, activeStoreDate, includeInactive);
        setData(result);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load checklist board.');
      } finally {
        if (mode === 'full') setLoading(false);
        if (mode === 'pull') setRefreshing(false);
      }
    },
    [company, activeStoreDate, includeInactive]
  );

  useEffect(() => {
    reload('full');
  }, [reload]);

  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, 20_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!company) return;

    setRealtimeStatus('connecting');
    const channel = supabase
      .channel(`mobile-board-completions-${company.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'task_completions',
          filter: `company_id=eq.${company.id}`,
        },
        () => {
          reload('silent');
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('live');
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          setRealtimeStatus('reconnecting');
        }
      });

    const pollId = setInterval(() => {
      reload('silent');
    }, 15_000);

    return () => {
      clearInterval(pollId);
      supabase.removeChannel(channel);
    };
  }, [company, reload]);

  return {
    ...data,
    storeDate: activeStoreDate,
    now,
    loading,
    refreshing,
    error,
    realtimeStatus,
    reload: () => reload('full'),
    reloadPull: () => reload('pull'),
    reloadSilent: () => reload('silent'),
  };
}
