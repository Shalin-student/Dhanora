import { useCallback, useEffect, useRef, useState } from 'react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: string;
  message: string;
  undo?: () => void;
  onFinalize?: () => void;
  action?: ToastAction;
}

export function useToastQueue() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const toastFinalizeRef = useRef<Map<string, () => void>>(new Map());

  const dismissToast = useCallback((id: string, runFinalize = true) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    const finalize = toastFinalizeRef.current.get(id);
    toastFinalizeRef.current.delete(id);
    if (runFinalize) {
      finalize?.();
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, undo?: () => void, onFinalize?: () => void, action?: ToastAction) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (onFinalize) {
        toastFinalizeRef.current.set(id, onFinalize);
      }
      setToasts((prev) => {
        const preservedUndo = undo
          ? prev.slice(-1)
          : prev.filter((item) => Boolean(item.undo)).slice(-1);
        return [...preservedUndo, { id, message, undo, onFinalize, action }];
      });
      const timer = window.setTimeout(() => {
        dismissToast(id, true);
      }, 10000);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  return {
    toasts,
    pushToast,
    dismissToast,
  };
}
