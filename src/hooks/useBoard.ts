import { useCallback, useEffect, useState } from 'react';
import { fetchBoardData, type BoardData } from '@/src/api/board';
import { supabase } from '@/src/lib/supabase';
import { storeNow } from '@/src/lib/time';
import type { Company } from '@/src/types/domain';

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
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('connecting');

  const reload = useCallback(
    async (silent = false) => {
      if (!company || !activeStoreDate) return;
      if (!silent) setLoading(true);
      try {
        const result = await fetchBoardData(company.id, activeStoreDate, includeInactive);
        setData(result);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load checklist board.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [company, activeStoreDate, includeInactive]
  );

  useEffect(() => {
    reload(false);
  }, [reload]);

  // Keep local wall clock fresh every 20 seconds so Pending->Missed & Undo windows update cleanly
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 20_000);
    return () => window.clearInterval(id);
  }, []);

  // Realtime subscription on task_completions + 15-second polling fallback
  useEffect(() => {
    if (!company) return;

    setRealtimeStatus('connecting');
    const channel = supabase
      .channel(`board-completions-${company.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'task_completions',
          filter: `company_id=eq.${company.id}`,
        },
        () => {
          reload(true);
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

    const pollId = window.setInterval(() => {
      reload(true);
    }, 15_000);

    return () => {
      window.clearInterval(pollId);
      supabase.removeChannel(channel);
    };
  }, [company, reload]);

  return {
    ...data,
    storeDate: activeStoreDate,
    now,
    loading,
    error,
    realtimeStatus,
    reload: () => reload(false),
    reloadSilent: () => reload(true),
  };
}
