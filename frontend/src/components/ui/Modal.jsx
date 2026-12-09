import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import IconButton from './IconButton';

export default function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="w-full max-w-md bg-surface border border-border rounded-[20px] shadow-[var(--shadow-popover)] p-6 animate-slide-in">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="modal-title" className="font-heading text-xl text-ink">
            {title}
          </h2>
          <IconButton ariaLabel="Close modal" onClick={onClose}>
            <X className="w-5 h-5" />
          </IconButton>
        </div>
        <div className="text-sm text-ink">{children}</div>
        {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

