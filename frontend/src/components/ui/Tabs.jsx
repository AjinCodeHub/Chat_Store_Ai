import React from 'react';

export default function Tabs({ tabs, active, onChange, className = '' }) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-1 bg-bg border border-border rounded-[14px] p-1 ${className}`}
    >
      {tabs.map((tab) => {
        const isSelected = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-[10px] text-sm font-semibold transition-colors cursor-pointer ${
              isSelected
                ? 'bg-surface text-ink shadow-[var(--shadow-card)]'
                : 'text-muted hover:text-ink'
            }`}
          >
            {tab.label}
            {tab.badge > 0 && (
              <span className="bg-accent text-white rounded-full px-2 py-0.5 text-xs font-bold leading-none">
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

