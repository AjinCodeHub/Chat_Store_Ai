import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Edit2,
  Mic,
  MicOff,
  PackageOpen,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Select from '../ui/Select';
import Switch from '../ui/Switch';
import { Badge } from '../ui/Badge';
import Drawer from '../ui/Drawer';
import Modal from '../ui/Modal';
import Toast from '../ui/Toast';
import IconButton from '../ui/IconButton';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';

const UNITS = ['kg', 'g', 'litre', 'ml', 'piece', 'dozen', 'packet'];
const VOICE_LANGS = [
  { code: 'en-IN', label: 'English' },
  { code: 'ta-IN', label: 'Tamil' },
  { code: 'ml-IN', label: 'Malayalam' },
];

export default function ProductsTab({
  currency = 'INR',
  autoSaveVoice = true,
  onAuthError,
}) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Voice state
  const [voiceLang, setVoiceLang] = useState('en-IN');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [toast, setToast] = useState(null); // { message, tone, undo }
  const [confirmRemoveVoice, setConfirmRemoveVoice] = useState(null);
  const recognitionRef = useRef(null);

  // Drawer Add/Edit state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: '',
    price: '',
    unit: 'kg',
    stock: '0',
    is_available: true,
    aliasesText: '',
  });

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState(null);

  const SpeechRecognition =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  const loadProducts = useCallback(async () => {
    try {
      const [prods, cats] = await Promise.all([
        apiRequest('/admin/products/', { auth: true }),
        apiRequest('/admin/categories/', { auth: true }),
      ]);
      setProducts(Array.isArray(prods) ? prods : []);
      setCategories(Array.isArray(cats) ? cats : []);
    } catch (err) {
      if (onAuthError) onAuthError(err);
    } finally {
      setLoading(false);
    }
  }, [onAuthError]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const runVoiceCommand = async (textToRun, confirm = false) => {
    const clean = (textToRun || '').trim();
    if (!clean) return;
    setVoiceBusy(true);
    setVoiceError('');
    setConfirmRemoveVoice(null);
    try {
      const res = await apiRequest('/admin/products/voice/', {
        method: 'POST',
        body: { text: clean, confirm },
        auth: true,
      });
      if (res.status === 'confirm_required') {
        setConfirmRemoveVoice({ text: clean, message: res.message });
      } else if (res.status === 'saved') {
        setToast({ message: res.message, tone: 'success', undo: res.undo });
        setTranscript('');
        await loadProducts();
      }
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        if (onAuthError) onAuthError(err);
      } else {
        setVoiceError(err.message || 'Could not process voice command.');
      }
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleToggleMic = () => {
    if (!SpeechRecognition) {
      setVoiceError('Speech recognition is not supported in this browser. Type your command below.');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    setVoiceError('');
    const rec = new SpeechRecognition();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = (e) => {
      setListening(false);
      setVoiceError(`Microphone error: ${e.error}`);
    };
    rec.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      setTranscript(spoken);
      const isRemove = /^(remove|delete|drop)\s+/i.test(spoken.trim());
      if (autoSaveVoice && !isRemove) {
        runVoiceCommand(spoken, false);
      }
    };
    recognitionRef.current = rec;
    rec.start();
  };

  const handleUndoVoice = async () => {
    if (!toast?.undo) return;
    setVoiceBusy(true);
    try {
      const res = await apiRequest('/admin/products/voice/undo/', {
        method: 'POST',
        body: { undo: toast.undo },
        auth: true,
      });
      setToast({ message: res.message, tone: 'info', undo: null });
      await loadProducts();
    } catch (err) {
      setVoiceError(err.message || 'Undo failed.');
    } finally {
      setVoiceBusy(false);
    }
  };

  const openAddDrawer = () => {
    setEditingId(null);
    setFormError('');
    setForm({
      name: '',
      category: '',
      price: '',
      unit: 'kg',
      stock: '0',
      is_available: true,
      aliasesText: '',
    });
    setDrawerOpen(true);
  };

  const openEditDrawer = (p) => {
    setEditingId(p.id);
    setFormError('');
    setForm({
      name: p.name,
      category: p.category || '',
      price: p.price ?? '',
      unit: p.unit,
      stock: String(p.stock),
      is_available: p.is_available,
      aliasesText: (p.aliases || []).map((a) => `${a.text}:${a.language}`).join(', '),
    });
    setDrawerOpen(true);
  };

  const parseAliasesInput = (text) =>
    text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((part) => {
        const [alias, lang] = part.split(':').map((x) => x.trim());
        return {
          text: alias,
          language: ['en', 'ta', 'ml'].includes(lang) ? lang : 'en',
        };
      });

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      category: form.category ? Number(form.category) : null,
      price: form.price === '' ? null : form.price,
      unit: form.unit,
      stock: form.stock || '0',
      is_available: form.is_available,
      aliases: parseAliasesInput(form.aliasesText),
    };
    try {
      if (editingId) {
        await apiRequest(`/admin/products/${editingId}/`, {
          method: 'PUT',
          body: payload,
          auth: true,
        });
        setToast({ message: `Updated ${payload.name}`, tone: 'success' });
      } else {
        await apiRequest('/admin/products/', {
          method: 'POST',
          body: payload,
          auth: true,
        });
        setToast({ message: `Added ${payload.name}`, tone: 'success' });
      }
      setDrawerOpen(false);
      await loadProducts();
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        if (onAuthError) onAuthError(err);
      } else {
        setFormError(err.message || 'Could not save product.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailable = async (p) => {
    try {
      await apiRequest(`/admin/products/${p.id}/`, {
        method: 'PATCH',
        body: { is_available: !p.is_available },
        auth: true,
      });
      await loadProducts();
    } catch (err) {
      if (onAuthError) onAuthError(err);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/admin/products/${deleteTarget.id}/`, {
        method: 'DELETE',
        auth: true,
      });
      setToast({ message: `Deleted ${deleteTarget.name}`, tone: 'info' });
      setDeleteTarget(null);
      await loadProducts();
    } catch (err) {
      if (onAuthError) onAuthError(err);
    }
  };

  const filtered = products.filter((p) => {
    const matchesSearch =
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.aliases || []).some((a) => a.text.toLowerCase().includes(search.toLowerCase()));
    const matchesCat = !categoryFilter || String(p.category) === String(categoryFilter);
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      {/* Voice Add Banner */}
      <Card className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-xl text-ink">Voice Add Product</h2>
            <p className="text-sm text-muted">
              Speak &quot;tomato 500 kg&quot;, &quot;tomato price 40&quot;, or &quot;remove
              onion&quot;.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Voice language"
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value)}
              className="min-h-[44px] bg-bg border border-border rounded-[12px] px-3 text-sm font-medium text-ink"
            >
              {VOICE_LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>

            <Button
              size="lg"
              variant={listening ? 'danger' : 'primary'}
              onClick={handleToggleMic}
              className={listening ? 'ring-4 ring-danger/30 animate-pulse' : ''}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              {listening ? 'Listening...' : 'Voice Add'}
            </Button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runVoiceCommand(transcript, false);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder='Recognized text appears here (or type e.g. "tomato 500 kg")'
            aria-label="Recognized voice command"
            className="flex-1 min-h-[44px] bg-bg border border-border rounded-[12px] px-3.5 text-sm text-ink"
          />
          <Button
            type="submit"
            variant="secondary"
            loading={voiceBusy}
            disabled={!transcript.trim()}
          >
            Run command
          </Button>
        </form>

        {voiceError && (
          <Toast
            message={voiceError}
            tone="danger"
            onDismiss={() => setVoiceError('')}
          />
        )}

        {toast && (
          <Toast
            message={toast.message}
            tone={toast.tone}
            actionLabel={toast.undo ? 'UNDO' : undefined}
            onAction={toast.undo ? handleUndoVoice : undefined}
            onDismiss={() => setToast(null)}
          />
        )}
      </Card>

      {/* Product List Card */}
      <Card padding="p-4 sm:p-6" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products or aliases..."
                aria-label="Search products"
                className="w-full min-h-[42px] bg-bg border border-border rounded-[12px] pl-9 pr-3 text-sm"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[42px] bg-bg border border-border rounded-[12px] px-3 text-sm"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <Button onClick={openAddDrawer}>
            <Plus className="w-4 h-4" />
            Add product
          </Button>
        </div>

        {loading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title="No products found"
            description="Add your first product manually or using Voice Add above."
            action={<Button onClick={openAddDrawer}>Add product</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted uppercase tracking-wider">
                  <th className="py-3 pr-3">Product</th>
                  <th className="py-3 pr-3">Price</th>
                  <th className="py-3 pr-3">Stock</th>
                  <th className="py-3 pr-3">Available</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const stockNum = Number(p.stock || 0);
                  return (
                    <tr key={p.id} className="border-b border-border/60">
                      <td className="py-3.5 pr-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-[10px] bg-primary-tint text-primary font-heading flex items-center justify-center shrink-0">
                            {p.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-ink">{p.name}</div>
                            <div className="text-xs text-muted">
                              {p.category_name || 'Uncategorized'}
                            </div>
                            {p.aliases?.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {p.aliases.slice(0, 4).map((a) => (
                                  <span
                                    key={a.id || a.text}
                                    className="bg-bg border border-border rounded-full px-2 py-0.5 text-[11px] text-muted"
                                  >
                                    {a.text}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        {p.needs_price || p.price === null ? (
                          <Badge tone="amber">Needs price</Badge>
                        ) : (
                          <span className="font-semibold text-ink">
                            {currency} {p.price} / {p.unit}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        {stockNum <= 0 ? (
                          <Badge tone="danger">0 {p.unit}</Badge>
                        ) : stockNum <= 5 ? (
                          <Badge tone="amber">
                            {stockNum} {p.unit} (Low)
                          </Badge>
                        ) : (
                          <span className="font-medium text-ink">
                            {stockNum} {p.unit}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-3">
                        <Switch
                          checked={p.is_available}
                          onChange={() => handleToggleAvailable(p)}
                          id={`avail-${p.id}`}
                        />
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <IconButton
                            ariaLabel={`Edit ${p.name}`}
                            onClick={() => openEditDrawer(p)}
                          >
                            <Edit2 className="w-4 h-4" />
                          </IconButton>
                          <IconButton
                            ariaLabel={`Delete ${p.name}`}
                            onClick={() => setDeleteTarget(p)}
                            className="text-danger hover:bg-danger-tint hover:text-danger"
                          >
                            <Trash2 className="w-4 h-4" />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add / Edit Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Edit product' : 'Add product'}
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          {formError && <Toast message={formError} tone="danger" />}

          <Input
            label="Product name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Tomato"
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              label="Unit"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={`Price (${currency})`}
              type="number"
              step="0.01"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              placeholder="40.00"
            />
            <Input
              label="Stock quantity"
              type="number"
              step="0.001"
              value={form.stock}
              onChange={(e) => setForm({ ...form, stock: e.target.value })}
            />
          </div>

          <Input
            label="Aliases (e.g. thakkali:ta, തക്കാളി:ml)"
            value={form.aliasesText}
            onChange={(e) => setForm({ ...form, aliasesText: e.target.value })}
            placeholder="thakkali:ta, തക്കാളി:ml"
          />

          <Switch
            label="Available for sale"
            checked={form.is_available}
            onChange={(val) => setForm({ ...form, is_available: val })}
          />

          <div className="pt-4 flex gap-2">
            <Button type="submit" loading={saving} className="flex-1">
              {editingId ? 'Save changes' : 'Create product'}
            </Button>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Voice Remove Confirm Modal */}
      <Modal
        open={Boolean(confirmRemoveVoice)}
        onClose={() => setConfirmRemoveVoice(null)}
        title="Confirm voice removal"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRemoveVoice(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={voiceBusy}
              onClick={() => runVoiceCommand(confirmRemoveVoice.text, true)}
            >
              Remove product
            </Button>
          </>
        }
      >
        <p className="text-muted">{confirmRemoveVoice?.message}</p>
      </Modal>

      {/* Delete Product Confirm Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete product?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-muted">
          Are you sure you want to delete <strong>{deleteTarget?.name}</strong>?
        </p>
      </Modal>
    </div>
  );
}

