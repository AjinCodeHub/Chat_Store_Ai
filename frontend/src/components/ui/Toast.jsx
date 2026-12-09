import React from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const TONES = {
  success: {
    wrap: 'bg-surface border-primary text-ink',
    icon: <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />,
  },
  warning: {
    wrap: 'bg-amber-tint border-amber text-ink',
    icon: <AlertTriangle className="w-5 h-5 text-[#9A6700] shrink-0" />,
  },
  danger: {
    wrap: 'bg-danger-tint border-danger text-danger',
    icon: <AlertTriangle className="w-5 h-5 text-danger shrink-0" />,
  },
  info: {
    wrap: 'bg-surface border-border text-ink',
    icon: <Info className="w-5 h-5 text-primary shrink-0" />,
  },
};

export default function Toast({
  message,
  tone = 'success',
  actionLabel,
  onAction,
  onDismiss,
  className = '',
}) {
  if (!message) return null;
  const style = TONES[tone] || TONES.info;

  return (
    <div
      role="status"
      className={`flex items-center justify-between gap-3 border rounded-[14px] px-4 py-3 shadow-[var(--shadow-popover)] animate-slide-in ${style.wrap} ${className}`}
    >
      <div className="flex items-center gap-2.5 text-sm font-medium">
        {style.icon}
        <span>{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="text-xs font-bold uppercase tracking-wide text-primary hover:underline px-2 py-1 cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="text-muted hover:text-ink p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

