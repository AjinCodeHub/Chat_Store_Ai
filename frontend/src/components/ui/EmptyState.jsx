import React from 'react';
import Card from './Card';

export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <Card className="text-center py-12 flex flex-col items-center gap-3">
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-primary-tint text-primary flex items-center justify-center">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>
      )}
      <h3 className="font-heading text-xl text-ink">{title}</h3>
      {description && (
        <p className="text-sm text-muted max-w-md">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}

