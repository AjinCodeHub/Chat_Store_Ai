import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Menu,
  MessageCircle,
  PackageCheck,
  ShoppingBasket,
  Smartphone,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import Logo from '../components/ui/Logo';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Chip from '../components/ui/Chip';
import { Badge } from '../components/ui/Badge';
import ProductCard from '../components/ui/ProductCard';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import IconButton from '../components/ui/IconButton';

export default function LandingPage() {
  const { store } = useStore();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest('/products/')
      .then((data) => setProducts(Array.isArray(data) ? data : []))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => {
    const names = Array.from(
      new Set(products.map((p) => p.category_name).filter(Boolean))
    );
    return ['All', ...names];
  }, [products]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'All') return products;
    return products.filter((p) => p.category_name === selectedCategory);
  }, [products, selectedCategory]);

  const handleOrderInChat = (product) => {
    const prefill = `1 ${product.unit} ${product.name.toLowerCase()}`;
    navigate(`/chat?prefill=${encodeURIComponent(prefill)}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink">
      {/* Sticky Top Nav */}
      <header className="sticky top-0 z-40 bg-bg/95 backdrop-blur-xs border-b border-border">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" aria-label={`${store.store_name} home`}>
            <Logo storeName={store.store_name} logoUrl={store.logo} />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-muted"
          >
            <a href="#how-it-works" className="hover:text-primary transition-colors">
              How it works
            </a>
            <a href="#products" className="hover:text-primary transition-colors">
              Products
            </a>
            <a href="#payments" className="hover:text-primary transition-colors">
              Payments
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button to="/chat" size="sm" className="hidden sm:inline-flex">
              Start chatting
            </Button>
            <div className="md:hidden">
              <IconButton
                ariaLabel={mobileMenuOpen ? 'Close menu' : 'Open menu'}
                onClick={() => setMobileMenuOpen((o) => !o)}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </IconButton>
            </div>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-border bg-surface px-4 py-4 flex flex-col gap-3">
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2 text-sm font-medium text-ink"
            >
              How it works
            </a>
            <a
              href="#products"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2 text-sm font-medium text-ink"
            >
              Products
            </a>
            <a
              href="#payments"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2 text-sm font-medium text-ink"
            >
              Payments
            </a>
            <Button
              to="/chat"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full"
            >
              Start chatting
            </Button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* HERO */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <Badge tone="primary" className="px-3.5 py-1 text-xs">
                Order by chat
              </Badge>

              <h1 className="font-heading text-[36px] sm:text-[44px] lg:text-[60px] text-ink">
                Order groceries by just saying it.
              </h1>

              <p className="text-base sm:text-lg text-muted max-w-xl">
                {store.tagline ||
                  "Type what you need, like '2kg rice and 1kg tomato', and we bring it to your door."}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button to="/chat" size="lg">
                  <MessageCircle className="w-5 h-5" aria-hidden="true" />
                  Start chatting
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() =>
                    document
                      .getElementById('products')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  See what&apos;s fresh
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-sm font-medium text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Banknote className="w-4 h-4 text-primary" aria-hidden="true" />
                  Cash on Delivery
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-primary" aria-hidden="true" />
                  UPI and cards
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-primary" aria-hidden="true" />
                  Delivery {store.delivery_message || 'within a minute'}
                </span>
              </div>
            </div>

            {/* Right: Realistic Chat Mockup Card */}
            <div className="lg:col-span-5 relative">
              {/* Floating product chips */}
              <div
                className="hidden sm:inline-flex items-center gap-1.5 bg-surface border border-border rounded-full px-3 py-1.5 text-xs font-semibold text-ink shadow-[var(--shadow-card)] absolute -top-4 -left-3 -rotate-3 z-10"
                aria-hidden="true"
              >
                <span className="w-2 h-2 rounded-full bg-accent" />
                Tomato · {store.currency_symbol} 40/kg
              </div>
              <div
                className="hidden sm:inline-flex items-center gap-1.5 bg-surface border border-border rounded-full px-3 py-1.5 text-xs font-semibold text-ink shadow-[var(--shadow-card)] absolute -bottom-4 -right-2 rotate-3 z-10"
                aria-hidden="true"
              >
                <span className="w-2 h-2 rounded-full bg-primary" />
                Rice · {store.currency_symbol} 65/kg
              </div>

              <div className="bg-surface border border-border rounded-[24px] p-5 sm:p-6 shadow-[var(--shadow-popover)] space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <Logo storeName={store.store_name} logoUrl={store.logo} size="sm" />
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <span className="w-2 h-2 rounded-full bg-primary" />
                    Online
                  </span>
                </div>

                <div className="space-y-3 text-sm">
                  <div className="flex justify-end">
                    <div className="bg-primary text-white rounded-[16px] rounded-br-[4px] px-4 py-2.5 max-w-[85%]">
                      2kg rice and tomato in cash on delivery, address KSR college 5121212121
                    </div>
                  </div>
                  <div className="flex justify-start">
                    <div className="bg-bg border border-border text-ink rounded-[16px] rounded-bl-[4px] px-4 py-2.5 max-w-[85%]">
                      How much tomato do you need?
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <div className="bg-primary text-white rounded-[16px] rounded-br-[4px] px-4 py-2.5">
                      1 kg
                    </div>
                  </div>
                  <div className="flex justify-start">
                    <div className="bg-primary-tint border border-primary/20 text-ink rounded-[16px] rounded-bl-[4px] px-4 py-3 max-w-[90%] space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-primary text-xs">
                        <CheckCircle2 className="w-4 h-4" />
                        Order #1042 placed
                      </div>
                      <p>
                        Order done! It will reach you{' '}
                        {store.delivery_message || 'within a minute'}.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-16">
          <div className="mb-8">
            <h2 className="font-heading text-[28px] sm:text-[32px] text-ink">
              How it works
            </h2>
            <p className="text-muted mt-1">Three simple steps from message to doorstep.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="space-y-3">
              <div className="w-10 h-10 rounded-[12px] bg-primary-tint text-primary flex items-center justify-center font-heading text-lg">
                1
              </div>
              <div className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-primary" aria-hidden="true" />
                <h3 className="font-sans font-semibold text-lg text-ink">
                  Type your order in one sentence
                </h3>
              </div>
              <p className="text-sm text-muted">
                Write naturally in English, Tamil, or Malayalam. We only ask if something is
                missing.
              </p>
            </Card>

            <Card className="space-y-3">
              <div className="w-10 h-10 rounded-[12px] bg-accent-tint text-accent flex items-center justify-center font-heading text-lg">
                2
              </div>
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-accent" aria-hidden="true" />
                <h3 className="font-sans font-semibold text-lg text-ink">
                  Choose Cash on Delivery or digital payment
                </h3>
              </div>
              <p className="text-sm text-muted">
                Pay with cash at your door or finish instantly using UPI and cards in chat.
              </p>
            </Card>

            <Card className="space-y-3">
              <div className="w-10 h-10 rounded-[12px] bg-amber-tint text-[#9A6700] flex items-center justify-center font-heading text-lg">
                3
              </div>
              <div className="flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-[#9A6700]" aria-hidden="true" />
                <h3 className="font-sans font-semibold text-lg text-ink">
                  Track it right in the chat
                </h3>
              </div>
              <p className="text-sm text-muted">
                Watch live progress from Placed to Packed to Out for delivery without leaving the
                conversation.
              </p>
            </Card>
          </div>
        </section>

        {/* PRODUCTS */}
        <section id="products" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-heading text-[28px] sm:text-[32px] text-ink">
                Available today
              </h2>
              <p className="text-muted mt-1">
                Live stock from {store.store_name}. Tap any item to order it in chat.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Filter by category">
            {categories.map((cat) => (
              <Chip
                key={cat}
                selected={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </Chip>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <Card key={i} padding="p-4" className="space-y-3">
                  <Skeleton className="h-12 w-12" />
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-9 w-full" />
                </Card>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              icon={ShoppingBasket}
              title="No products in this category"
              description="Try another category or ask our chat assistant what's fresh today."
              action={
                <Button to="/chat" size="sm">
                  Ask in chat
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredProducts.map((product, idx) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currency={store.currency_symbol}
                  onOrderInChat={handleOrderInChat}
                  index={idx}
                />
              ))}
            </div>
          )}
        </section>

        {/* PAYMENTS STRIP */}
        <section id="payments" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-[12px] bg-primary-tint text-primary flex items-center justify-center shrink-0">
                <Banknote className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-sans font-semibold text-lg text-ink">Cash on Delivery</h3>
                <p className="text-sm text-muted mt-1">
                  Pay comfortably in cash when your groceries arrive{' '}
                  {store.delivery_message || 'within a minute'}.
                </p>
              </div>
            </Card>

            <Card className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-[12px] bg-accent-tint text-accent flex items-center justify-center shrink-0">
                <Smartphone className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-sans font-semibold text-lg text-ink">
                  Digital Payment (UPI, cards)
                </h3>
                <p className="text-sm text-muted mt-1">
                  Instant checkout powered by Razorpay right inside the chat window.
                </p>
              </div>
            </Card>
          </div>
        </section>

        {/* FINAL CTA BAND */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-16">
          <div className="bg-primary text-white rounded-[24px] px-6 py-10 sm:px-12 sm:py-14 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-heading text-[28px] sm:text-[36px] text-white">
                Ready to skip the aisles?
              </h2>
              <p className="text-white/85 text-base">
                Tell {store.store_name} what you need in one message and we&apos;ll handle the
                rest.
              </p>
            </div>
            <Button
              to="/chat"
              size="lg"
              className="bg-surface text-primary hover:bg-primary-tint shrink-0"
            >
              Start chatting
            </Button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-surface">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Logo storeName={store.store_name} logoUrl={store.logo} size="sm" />
            <p className="text-sm text-muted">
              {store.tagline || 'Fresh groceries ordered by chat.'}
            </p>
          </div>

          <div className="flex items-center gap-5 text-sm font-medium">
            <Link to="/chat" className="text-primary hover:underline">
              Open Chat
            </Link>
            <Link to="/admin" className="text-muted hover:text-ink">
              Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
