import React, { useEffect } from 'react';
import { CheckCircle2, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message?: string;
}

interface SuccessToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const SuccessToast: React.FC<SuccessToastProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
};

const ToastItem: React.FC<{ toast: ToastMessage; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const borderClass =
    toast.type === 'error'
      ? 'border-red-200 bg-red-50 text-red-900'
      : toast.type === 'warning'
      ? 'border-amber-200 bg-amber-50 text-amber-900'
      : toast.type === 'info'
      ? 'border-[#ECE4F3] bg-white text-[#1C1726]'
      : 'border-emerald-200 bg-emerald-50 text-emerald-950';

  const iconColor =
    toast.type === 'error'
      ? 'text-red-600'
      : toast.type === 'warning'
      ? 'text-amber-600'
      : toast.type === 'info'
      ? 'text-[#530093]'
      : 'text-emerald-600';

  return (
    <div
      className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border shadow-lg transition-all ${borderClass}`}
      role="alert"
    >
      <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold">{toast.title}</p>
        {toast.message && (
          <p className="text-xs opacity-85 mt-0.5">{toast.message}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="p-1 rounded-md text-inherit opacity-70 hover:opacity-100 transition-opacity"
        aria-label="Dismiss toast"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
