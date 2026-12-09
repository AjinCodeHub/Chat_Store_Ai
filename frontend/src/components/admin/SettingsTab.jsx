import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import Card from '../ui/Card';
import Input from '../ui/Input';
import Textarea from '../ui/Textarea';
import Switch from '../ui/Switch';
import Button from '../ui/Button';
import Toast from '../ui/Toast';
import Skeleton from '../ui/Skeleton';

export default function SettingsTab({ onStoreUpdated, onAuthError }) {
  const [form, setForm] = useState(null);
  const [initial, setInitial] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    apiRequest('/admin/settings/', { auth: true })
      .then((data) => {
        setForm(data);
        setInitial(JSON.stringify(data));
      })
      .catch((err) => {
        if (onAuthError) onAuthError(err);
      });
  }, [onAuthError]);

  if (!form) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  const isDirty = JSON.stringify(form) !== initial;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const updated = await apiRequest('/admin/settings/', {
        method: 'PUT',
        body: form,
        auth: true,
      });
      setForm(updated);
      setInitial(JSON.stringify(updated));
      if (onStoreUpdated) await onStoreUpdated();
      setToast({ message: 'Store settings saved successfully.', tone: 'success' });
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        if (onAuthError) onAuthError(err);
      } else {
        setToast({ message: err.message || 'Could not save settings.', tone: 'danger' });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 pb-24 max-w-3xl">
      {toast && (
        <Toast
          message={toast.message}
          tone={toast.tone}
          onDismiss={() => setToast(null)}
        />
      )}

      {/* Store Identity */}
      <Card className="space-y-4">
        <div>
          <h2 className="font-heading text-xl text-ink">Store identity</h2>
          <p className="text-sm text-muted">
            Shown on the landing page, navigation bar, and chat header.
          </p>
        </div>

        <Input
          label="Store name"
          required
          value={form.store_name || ''}
          onChange={(e) => setForm({ ...form, store_name: e.target.value })}
        />

        <Input
          label="Tagline"
          value={form.tagline || ''}
          onChange={(e) => setForm({ ...form, tagline: e.target.value })}
        />

        <Textarea
          label="Chat welcome message"
          rows={2}
          value={form.welcome_message || ''}
          onChange={(e) => setForm({ ...form, welcome_message: e.target.value })}
        />
      </Card>

      {/* Delivery */}
      <Card className="space-y-4">
        <div>
          <h2 className="font-heading text-xl text-ink">Delivery &amp; Currency</h2>
          <p className="text-sm text-muted">
            Used in order confirmation replies: &quot;Order done! It will reach you ...&quot;
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Delivery message"
            required
            value={form.delivery_message || ''}
            onChange={(e) => setForm({ ...form, delivery_message: e.target.value })}
          />
          <Input
            label="Currency symbol"
            required
            value={form.currency_symbol || ''}
            onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
          />
        </div>
      </Card>

      {/* Payments & Voice */}
      <Card className="space-y-4">
        <div>
          <h2 className="font-heading text-xl text-ink">Payments &amp; Voice</h2>
          <p className="text-sm text-muted">
            Enable or disable checkout methods and voice auto-save.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <Switch
            label="Cash on Delivery (COD)"
            checked={Boolean(form.cod_enabled)}
            onChange={(val) => setForm({ ...form, cod_enabled: val })}
          />
          <Switch
            label="Digital Payment (UPI & cards via Razorpay)"
            checked={Boolean(form.digital_payment_enabled)}
            onChange={(val) => setForm({ ...form, digital_payment_enabled: val })}
          />
          <Switch
            label="Auto-save voice stock commands"
            checked={Boolean(form.auto_save_voice)}
            onChange={(val) => setForm({ ...form, auto_save_voice: val })}
          />
        </div>
      </Card>

      {/* Sticky Save Bar */}
      {isDirty && (
        <div className="sticky bottom-20 md:bottom-6 z-30 bg-surface border border-border rounded-[16px] px-5 py-3.5 shadow-[var(--shadow-popover)] flex items-center justify-between gap-4 animate-slide-in">
          <span className="text-sm font-medium text-ink">You have unsaved changes</span>
          <Button type="submit" loading={saving}>
            Save changes
          </Button>
        </div>
      )}
    </form>
  );
}

