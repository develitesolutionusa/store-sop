import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchMyContext, signOut as apiSignOut } from '@/src/api/auth';
import { supabase } from '@/src/lib/supabase';
import type { UserContext } from '@/src/types/domain';

interface SessionContextValue {
  context: UserContext | null;
  loading: boolean;
  forcedSignOutMessage: string | null;
  clearForcedMessage: () => void;
  setContext: (ctx: UserContext | null) => void;
  refreshContext: () => Promise<UserContext | null>;
  logout: (reason?: string) => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [context, setContext] = useState<UserContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [forcedSignOutMessage, setForcedSignOutMessage] = useState<string | null>(null);

  const logout = useCallback(async (reason?: string) => {
    await apiSignOut();
    setContext(null);
    if (reason) {
      setForcedSignOutMessage(reason);
    }
  }, []);

  const refreshContext = useCallback(async (): Promise<UserContext | null> => {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) {
      console.warn('[session] Failed to read auth session:', sessionError.message);
      setContext(null);
      return null;
    }

    if (!sessionData.session) {
      setContext(null);
      return null;
    }

    const { context: fetched, error } = await fetchMyContext();
    if (error) {
      console.warn('[session] Temporary error refreshing context:', error);
      return null;
    }
    if (!fetched) {
      console.warn('[session] No profile context returned for active session.');
      await apiSignOut();
      setContext(null);
      return null;
    }

    if (!fetched.is_active) {
      console.warn('[session] Signed-in account is inactive; signing out.');
      await apiSignOut();
      setContext(null);
      setForcedSignOutMessage('This account is turned off. Please contact your manager.');
      return null;
    }

    if (fetched.company && fetched.company.status === 'paused') {
      console.warn('[session] Company subscription is paused; signing out.');
      await apiSignOut();
      setContext(null);
      setForcedSignOutMessage("This company's subscription is paused.");
      return null;
    }

    setContext(fetched);
    return fetched;
  }, []);

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        await refreshContext();
      } catch (err) {
        console.error('[session] Unexpected error during session initialization:', err);
        if (active) setContext(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setContext(null);
      } else if (event === 'TOKEN_REFRESHED') {
        refreshContext().catch((err) => {
          console.error('[session] Failed to refresh context after token refresh:', err);
        });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [refreshContext]);

  return (
    <SessionContext.Provider
      value={{
        context,
        loading,
        forcedSignOutMessage,
        clearForcedMessage: () => setForcedSignOutMessage(null),
        setContext,
        refreshContext,
        logout,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider.');
  }
  return ctx;
}
