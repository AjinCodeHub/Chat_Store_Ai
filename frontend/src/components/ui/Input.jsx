import React from 'react';

export default function Input({
  label,
  error,
  id,
  className = '',
  containerClass = '',
  ...props
}) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={containerClass}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-ink mb-1.5"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full min-h-[44px] bg-surface border rounded-[12px] px-3.5 py-2 text-base text-ink placeholder:text-muted/70 transition-colors ${
          error ? 'border-danger' : 'border-border focus:border-primary'
        } ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

