import React from 'react';

export default function Chip({
  children,
  selected = false,
  onClick,
  className = '',
  ...props
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full text-sm font-medium border transition-colors duration-150 cursor-pointer ${
        selected
          ? 'bg-primary-tint text-primary border-primary font-semibold'
          : 'bg-surface text-ink border-border hover:bg-bg'
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

