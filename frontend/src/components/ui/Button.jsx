import React from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-primary text-white hover:bg-primary-dark border border-transparent',
  secondary:
    'bg-surface text-ink border border-border hover:bg-bg',
  ghost:
    'bg-transparent text-ink border border-transparent hover:bg-primary-tint hover:text-primary',
  danger:
    'bg-danger text-white hover:opacity-90 border border-transparent',
};

const SIZES = {
  sm: 'min-h-[36px] px-3.5 py-1.5 text-sm rounded-[12px]',
  md: 'min-h-[44px] px-5 py-2.5 text-sm rounded-[12px]',
  lg: 'min-h-[48px] px-6 py-3 text-base rounded-[14px]',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  to,
  type = 'button',
  className = '',
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
  const classes = `${base} ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`;

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={classes}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

