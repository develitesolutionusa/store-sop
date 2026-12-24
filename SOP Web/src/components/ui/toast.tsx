import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Toaster, toast as sonnerToast } from 'sonner';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

function useIsDarkClass(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const isDark = useIsDarkClass();

  const pushToast = useCallback((item: Omit<ToastItem, 'id'>) => {
    const duration = item.tone === 'error' ? 7000 : 4000;
    const options = {
      duration,
      action: item.onRetry
        ? {
            label: item.retryLabel || 'Retry',
            onClick: () => item.onRetry?.(),
          }
        : undefined,
    };

    if (item.tone === 'success') {
      sonnerToast.success(item.message, options);
    } else if (item.tone === 'error') {
      sonnerToast.error(item.message, options);
    } else {
      sonnerToast.info(item.message, options);
    }
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        theme={isDark ? 'dark' : 'light'}
        toastOptions={{
          style: {
            borderRadius: '14px',
            fontFamily: 'inherit',
          },
        }}
      />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider.');
  return ctx;
}
