import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { fetchMyContext, isRecoveryFlowActive, signOut as apiSignOut } from '../api/auth';
import { supabase } from '../lib/supabase';
import type { UserContext } from '../types/domain';

interface SessionContextValue {
  context: UserContext | null;
  loading: boolean;
  forcedMessage: string | null;
  clearForcedMessage: () => void;
  setContext: (ctx: UserContext | null) => void;
  refreshContext: () => Promise<UserContext | null>;
  logout: (message?: string) => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [context, setContext] = useState<UserContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [forcedMessage, setForcedMessage] = useState<string | null>(null);
  const backgroundAtRef = useRef<number | null>(null);
  const contextRef = useRef<UserContext | null>(null);
  contextRef.current = context;

  const logout = useCallback(async (message?: string) => {
    await apiSignOut();
    setContext(null);
    if (message) setForcedMessage(message);
  }, []);

  const refreshContext = useCallback(async (): Promise<UserContext | null> => {
    if (isRecoveryFlowActive()) {
      setContext(null);
      return null;
    }
    const { context: nextCtx, error } = await fetchMyContext();
    if (error) {
      return contextRef.current;
    }
    if (!nextCtx) {
      await apiSignOut();
      setContext(null);
      return null;
    }
    if (!nextCtx.is_active) {
      await logout('This account is turned off. Please contact your manager.');
      return null;
    }
    if (nextCtx.company && nextCtx.company.status === 'paused') {
      await logout("This company's subscription is paused.");
      return null;
    }
    setContext(nextCtx);
    return nextCtx;
  }, [logout]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (isRecoveryFlowActive()) {
          if (active) setContext(null);
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          if (active) setContext(null);
          return;
        }
        const { context: nextCtx, error } = await fetchMyContext();
        if (!active) return;
        if (error) {
          if (active) setContext(null);
          return;
        }
        if (!nextCtx) {
          await apiSignOut();
          if (active) setContext(null);
          return;
        }
        if (!nextCtx.is_active) {
          await apiSignOut();
          if (active) {
            setContext(null);
            setForcedMessage('This account is turned off. Please contact your manager.');
          }
          return;
        }
        if (nextCtx.company?.status === 'paused') {
          await apiSignOut();
          if (active) {
            setContext(null);
            setForcedMessage("This company's subscription is paused.");
          }
          return;
        }
        setContext(nextCtx);
      } catch {
        if (active) setContext(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setContext(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Idle auto sign-out when returning from background (10 min employee, 30 min admin/super)
  useEffect(() => {
    const handleState = (state: AppStateStatus) => {
      if (state === 'background' || state === 'inactive') {
        backgroundAtRef.current = Date.now();
      } else if (state === 'active' && backgroundAtRef.current && contextRef.current) {
        const elapsedMs = Date.now() - backgroundAtRef.current;
        backgroundAtRef.current = null;
        const limitMin = contextRef.current.role === 'employee' ? 10 : 30;
        if (elapsedMs > limitMin * 60_000) {
          logout('Signed out due to inactivity.');
        } else {
          refreshContext().catch(() => {});
        }
      }
    };
    const subscription = AppState.addEventListener('change', handleState);
    return () => subscription.remove();
  }, [logout, refreshContext]);

  return (
    <SessionContext.Provider
      value={{
        context,
        loading,
        forcedMessage,
        clearForcedMessage: () => setForcedMessage(null),
        setContext,
        refreshContext,
        logout,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
