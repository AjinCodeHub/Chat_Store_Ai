import React from 'react';

export default function IconButton({
  children,
  ariaLabel,
  onClick,
  variant = 'ghost',
  className = '',
  ...props
}) {
  const styles =
    variant === 'surface'
      ? 'bg-surface border border-border text-ink hover:bg-bg'
      : variant === 'primary'
        ? 'bg-primary text-white hover:bg-primary-dark'
        : 'bg-transparent text-ink hover:bg-primary-tint hover:text-primary';

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[12px] transition-colors duration-150 cursor-pointer ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

