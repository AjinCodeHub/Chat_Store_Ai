import React from 'react';

export default function Skeleton({ className = 'h-4 w-full' }) {
  return (
    <div
      className={`animate-pulse bg-border/60 rounded-[12px] ${className}`}
      aria-hidden="true"
    />
  );
}

