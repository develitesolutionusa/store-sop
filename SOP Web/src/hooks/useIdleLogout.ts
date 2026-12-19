import { useEffect, useRef } from 'react';
import type { Role } from '@/src/types/domain';

const EMPLOYEE_IDLE_MS = 10 * 60 * 1000;
const MANAGER_IDLE_MS = 30 * 60 * 1000;

export function useIdleLogout(
  enabled: boolean,
  role: Role | undefined,
  onIdleTimeout: () => void
) {
  const timerRef = useRef<number | null>(null);
  const callbackRef = useRef(onIdleTimeout);
  callbackRef.current = onIdleTimeout;

  useEffect(() => {
    if (!enabled || !role) return;

    const timeoutMs = role === 'employee' ? EMPLOYEE_IDLE_MS : MANAGER_IDLE_MS;

    const resetTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        callbackRef.current();
      }, timeoutMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'scroll',
      'touchstart',
    ];

    resetTimer();
    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [enabled, role]);
}
