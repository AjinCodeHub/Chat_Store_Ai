import React from 'react';

export default function Logo({ storeName = 'ChatStore', logoUrl = null, size = 'md', light = false }) {
  const initial = (storeName || 'C').trim().charAt(0).toUpperCase();
  const dim = size === 'sm' ? 'w-8 h-8 text-sm' : 'w-10 h-10 text-base';

  return (
    <span className="inline-flex items-center gap-2.5">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={storeName}
          className={`${dim} rounded-full object-cover border border-border bg-surface`}
        />
      ) : (
        <span
          className={`${dim} rounded-full bg-primary text-white font-heading font-semibold flex items-center justify-center shrink-0`}
        >
          {initial}
        </span>
      )}
      <span
        className={`font-heading font-semibold tracking-tight ${
          size === 'sm' ? 'text-lg' : 'text-xl'
        } ${light ? 'text-white' : 'text-ink'}`}
      >
        {storeName}
      </span>
    </span>
  );
}

