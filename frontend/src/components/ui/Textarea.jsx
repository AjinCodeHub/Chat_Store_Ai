import React from 'react';

export default function Textarea({
  label,
  error,
  id,
  className = '',
  containerClass = '',
  ...props
}) {
  const textareaId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={containerClass}>
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-sm font-medium text-ink mb-1.5"
        >
          {label}
        </label>
      )}
      <textarea
        id={textareaId}
        className={`w-full bg-surface border rounded-[12px] px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70 transition-colors ${
          error ? 'border-danger' : 'border-border focus:border-primary'
        } ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

