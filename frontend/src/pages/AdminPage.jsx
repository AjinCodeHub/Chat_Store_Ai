import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Eye,
  EyeOff,
  LogOut,
  Package,
  Settings,
  ShoppingBag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  apiRequest,
  clearAdminTokens,
  getAdminToken,
  setAdminTokens,
} from '../lib/api';
import { useStore } from '../context/StoreContext';
import Logo from '../components/ui/Logo';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import IconButton from '../components/ui/IconButton';
import Toast from '../components/ui/Toast';
import Skeleton from '../components/ui/Skeleton';
import OrdersTab from '../components/admin/OrdersTab';
import ProductsTab from '../components/admin/ProductsTab';
import SettingsTab from '../components/admin/SettingsTab';

function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // ignore autoplay restrictions
  }
}

const NAV_ITEMS = [
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function AdminPage() {
  const { store, refreshStore } = useStore();
  const [authState, setAuthState] = useState('checking'); // checking | unauthenticated | authenticated
  const [tab, setTab] = useState('orders');

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Alerts state
  const [unreadCount, setUnreadCount] = useState(0);
  const [alertToast, setAlertToast] = useState(null);
  const [highlightedOrderCode, setHighlightedOrderCode] = useState('');
  const [muted, setMuted] = useState(false);
  const [orderRefreshSignal, setOrderRefreshSignal] = useState(0);
  const prevUnreadRef = useRef(0);

  const handleAuthError = useCallback((err) => {
    if (err?.status === 401 || err?.status === 403) {
      clearAdminTokens();
      setAuthState('unauthenticated');
    }
  }, []);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      setAuthState('unauthenticated');
      return;
    }
    apiRequest('/auth/me/', { auth: true })
      .then(() => setAuthState('authenticated'))
      .catch(() => {
        clearAdminTokens();
        setAuthState('unauthenticated');
      });
  }, []);

  // Poll new order alerts every 5 seconds while authenticated
  useEffect(() => {
    if (authState !== 'authenticated') return;
    let active = true;

    const pollAlerts = async () => {
      try {
        const res = await apiRequest('/admin/orders/alerts/', { auth: true });
        if (!active || !res) return;
        const count = res.unread_count || 0;
        setUnreadCount(count);
        if (count > prevUnreadRef.current && res.alerts?.[0]) {
          const newest = res.alerts[0];
          setOrderRefreshSignal((n) => n + 1);
          setAlertToast(newest.message);
          setHighlightedOrderCode(newest.order_code || '');
          setTimeout(() => setHighlightedOrderCode(''), 5000);
          if (!muted) playAlertChime();
          if (
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            new Notification(`${store.store_name} New Order`, {
              body: newest.message,
            });
          }
        }
        prevUnreadRef.current = count;
      } catch (err) {
        handleAuthError(err);
      }
    };

    pollAlerts();
    const timer = setInterval(pollAlerts, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [authState, muted, store.store_name, handleAuthError]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const data = await apiRequest('/auth/login/', {
        method: 'POST',
        body: { username, password },
      });
      setAdminTokens({ access: data.access, refresh: data.refresh });
      setPassword('');
      setAuthState('authenticated');
    } catch (err) {
      setLoginError(err.message || 'Invalid username or password.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout/', { method: 'POST', auth: true });
    } catch {
      // ignore
    }
    clearAdminTokens();
    setAuthState('unauthenticated');
  };

  const handleMarkAlertsRead = async () => {
    try {
      await apiRequest('/admin/orders/alerts/read/', { method: 'POST', auth: true });
      setUnreadCount(0);
      setAlertToast(null);
      prevUnreadRef.current = 0;
    } catch {
      // ignore
    }
  };

  if (authState === 'checking') {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <Card className="w-full max-w-sm space-y-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </Card>
      </div>
    );
  }

  if (authState === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md space-y-6">
          <div className="flex justify-center">
            <Link to="/">
              <Logo storeName={store.store_name} logoUrl={store.logo} />
            </Link>
          </div>

          <Card className="space-y-5">
            <div>
              <h1 className="font-heading text-2xl text-ink">Admin sign in</h1>
              <p className="text-sm text-muted mt-1">
                Sign in to manage orders, products, and store settings.
              </p>
            </div>

            {loginError && <Toast message={loginError} tone="danger" />}

            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="Username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                autoComplete="username"
              />

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-sm font-medium text-ink mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="w-full min-h-[44px] bg-surface border border-border rounded-[12px] pl-3.5 pr-11 py-2 text-base text-ink focus:border-primary"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-muted hover:text-ink cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" loading={loginLoading} className="w-full">
                Sign in
              </Button>
            </form>
          </Card>
        </div>
      </div>
    );
  }

  const currentTitle =
    NAV_ITEMS.find((n) => n.id === tab)?.label || 'Orders';

  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-surface border-r border-border p-5 justify-between">
        <div className="space-y-8">
          <Link to="/" className="block">
            <Logo storeName={store.store_name} logoUrl={store.logo} />
          </Link>

          <nav aria-label="Admin navigation" className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-[12px] text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary-tint text-primary'
                      : 'text-muted hover:bg-bg hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-5 h-5" />
                    {item.label}
                  </span>
                  {item.id === 'orders' && unreadCount > 0 && (
                    <span className="bg-accent text-white rounded-full px-2 py-0.5 text-xs font-bold">
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-border">
          <button
            type="button"
            onClick={() => {
              if (
                typeof Notification !== 'undefined' &&
                Notification.permission === 'default'
              ) {
                Notification.requestPermission();
              }
              setMuted((m) => !m);
            }}
            className="w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2 rounded-[12px] text-sm font-medium text-muted hover:bg-bg hover:text-ink cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            {muted ? 'Sound muted' : 'Sound alerts on'}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2 rounded-[12px] text-sm font-medium text-danger hover:bg-danger-tint cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8">
        <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur-xs border-b border-border px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl text-ink">{currentTitle}</h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="md:hidden">
              <IconButton
                ariaLabel={muted ? 'Unmute alert sound' : 'Mute alert sound'}
                onClick={() => setMuted((m) => !m)}
              >
                {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </IconButton>
            </div>

            <div className="relative">
              <IconButton
                ariaLabel="View new order alerts"
                variant="surface"
                onClick={() => {
                  setTab('orders');
                  if (unreadCount > 0) handleMarkAlertsRead();
                }}
              >
                <Bell className="w-5 h-5" />
              </IconButton>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-accent text-white rounded-full min-w-[20px] h-5 px-1 text-[11px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-8 py-6 space-y-5">
          {alertToast && (
            <Toast
              message={alertToast}
              tone="warning"
              actionLabel="View Orders"
              onAction={() => {
                setTab('orders');
                handleMarkAlertsRead();
              }}
              onDismiss={handleMarkAlertsRead}
            />
          )}

          {tab === 'orders' && (
            <OrdersTab
              currency={store.currency_symbol}
              onAuthError={handleAuthError}
              refreshSignal={orderRefreshSignal}
              highlightedOrderCode={highlightedOrderCode}
            />
          )}

          {tab === 'products' && (
            <ProductsTab
              currency={store.currency_symbol}
              autoSaveVoice={store.auto_save_voice}
              onAuthError={handleAuthError}
            />
          )}

          {tab === 'settings' && (
            <SettingsTab
              onStoreUpdated={refreshStore}
              onAuthError={handleAuthError}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile admin navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-border px-2 py-1.5 flex items-center justify-around"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center min-w-[64px] min-h-[44px] rounded-[12px] text-xs font-semibold cursor-pointer ${
                active ? 'text-primary bg-primary-tint' : 'text-muted'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={handleLogout}
          className="flex flex-col items-center justify-center min-w-[64px] min-h-[44px] rounded-[12px] text-xs font-semibold text-danger cursor-pointer"
        >
          <LogOut className="w-5 h-5" />
          <span>Logout</span>
        </button>
      </nav>
    </div>
  );
}

