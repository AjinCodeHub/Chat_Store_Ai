import React from 'react';

export default function Card({ children, className = '', padding = 'p-6', ...props }) {
  return (
    <div
      className={`bg-surface border border-border rounded-[16px] shadow-[var(--shadow-card)] ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

