import React from 'react';
import { MessageSquarePlus } from 'lucide-react';
import Card from './Card';
import { Badge } from './Badge';
import Button from './Button';

const PLACEHOLDER_BG = [
  'bg-primary-tint text-primary',
  'bg-accent-tint text-accent',
  'bg-amber-tint text-[#9A6700]',
];

export default function ProductCard({
  product,
  currency = 'INR',
  onOrderInChat,
  compact = false,
  index = 0,
}) {
  const stockNum = Number(product.stock || 0);
  const isFinished = !product.is_available || stockNum <= 0;
  const isLowStock = !isFinished && stockNum <= 5;
  const initial = (product.name || 'P').trim().charAt(0).toUpperCase();
  const placeholderClass = PLACEHOLDER_BG[index % PLACEHOLDER_BG.length];

  const stockBadge = isFinished ? (
    <Badge tone="danger">Finished</Badge>
  ) : isLowStock ? (
    <Badge tone="amber">Low stock</Badge>
  ) : (
    <Badge tone="primary">In stock</Badge>
  );

  if (compact) {
    return (
      <div className="min-w-[180px] bg-surface border border-border rounded-[12px] p-3 flex flex-col justify-between gap-2 shadow-[var(--shadow-card)]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-sm text-ink">{product.name}</div>
            <div className="text-xs font-medium text-accent mt-0.5">
              {product.price !== null
                ? `${currency} ${product.price} / ${product.unit}`
                : 'Price TBD'}
            </div>
          </div>
          {stockBadge}
        </div>
        {!isFinished && onOrderInChat && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onOrderInChat(product)}
            className="w-full text-xs"
          >
            + Add
          </Button>
        )}
      </div>
    );
  }

  return (
    <Card padding="p-4" className="flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          {product.image ? (
            <img
              src={product.image}
              alt={product.name}
              className="w-12 h-12 rounded-[12px] object-cover border border-border"
            />
          ) : (
            <div
              className={`w-12 h-12 rounded-[12px] flex items-center justify-center font-heading text-xl ${placeholderClass}`}
              aria-hidden="true"
            >
              {initial}
            </div>
          )}
          {stockBadge}
        </div>

        <div>
          {product.category_name && (
            <p className="text-xs font-medium text-muted mb-0.5">
              {product.category_name}
            </p>
          )}
          <h3 className="font-sans font-semibold text-lg text-ink leading-snug">
            {product.name}
          </h3>
          <p className="text-sm font-bold text-accent mt-1">
            {product.price !== null
              ? `${currency} ${product.price} / ${product.unit}`
              : 'Price TBD'}
          </p>
        </div>
      </div>

      <Button
        variant={isFinished ? 'secondary' : 'primary'}
        size="sm"
        disabled={isFinished}
        onClick={() => onOrderInChat && onOrderInChat(product)}
        className="w-full"
      >
        <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
        {isFinished ? 'Out of stock' : 'Order in chat'}
      </Button>
    </Card>
  );
}

