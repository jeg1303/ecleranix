/**
 * Lightweight toast notification system.
 * Usage:
 *   import { useToast } from './Toast.jsx';
 *   const toast = useToast();
 *   toast.success('Saved!');
 *   toast.error('Something went wrong');
 *   toast.info('Syncing...');
 */
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const Ctx = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const counter = useRef(0);

  const push = useCallback((msg, type = 'info', duration = 3500) => {
    const id = ++counter.current;
    setToasts((prev) => [...prev, { id, msg, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration);
  }, []);

  // Stable identity across renders. Pages memoise effects/callbacks on this
  // context value; rebuilding the object on every toast state change made
  // those effects re-run (TeamFeed reloaded in a loop: skeleton + toast
  // forever). useMemo keeps the same api object until unmount.
  const api = useMemo(() => ({
    success: (msg, d) => push(msg, 'success', d),
    error:   (msg, d) => push(msg, 'error',   d ?? 5000),
    info:    (msg, d) => push(msg, 'info',     d),
  }), [push]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {/* Fixed bottom-right stack */}
      <div className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 items-end pointer-events-none">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto max-w-xs px-4 py-3 rounded-xl shadow-lg text-sm font-semibold text-white animate-slide-in
            ${t.type === 'success' ? 'bg-emerald-600' : t.type === 'error' ? 'bg-red-600' : 'bg-slate-700'}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useToast must be inside <ToastProvider>');
  return ctx;
}
