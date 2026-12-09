import React from 'react';

const BADGE_STYLES = {
  primary: 'bg-primary-tint text-primary',
  accent: 'bg-accent-tint text-accent',
  amber: 'bg-amber-tint text-[#9A6700]',
  danger: 'bg-danger-tint text-danger',
  neutral: 'bg-bg text-muted border border-border',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        BADGE_STYLES[tone] || BADGE_STYLES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}

const ORDER_STATUS_META = {
  placed: {
    label: 'Placed',
    classes: 'bg-status-placed-tint text-status-placed',
  },
  packed: {
    label: 'Packed',
    classes: 'bg-amber-tint text-[#9A6700]',
  },
  out_for_delivery: {
    label: 'Out for delivery',
    classes: 'bg-status-delivery-tint text-status-delivery',
  },
  delivered: {
    label: 'Delivered',
    classes: 'bg-primary-tint text-primary',
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'bg-danger-tint text-danger',
  },
};

export function StatusPill({ status, className = '' }) {
  const meta = ORDER_STATUS_META[status] || {
    label: status || 'Unknown',
    classes: 'bg-bg text-muted border border-border',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${meta.classes} ${className}`}
    >
      {meta.label}
    </span>
  );
}

