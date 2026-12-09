import React from 'react';

export default function Select({
  label,
  error,
  id,
  children,
  className = '',
  containerClass = '',
  ...props
}) {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={containerClass}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-ink mb-1.5"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full min-h-[44px] bg-surface border rounded-[12px] px-3.5 py-2 text-base text-ink transition-colors ${
          error ? 'border-danger' : 'border-border focus:border-primary'
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

