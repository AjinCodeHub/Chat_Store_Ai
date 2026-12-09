import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  CreditCard,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import Logo from '../components/ui/Logo';
import Button from '../components/ui/Button';
import Chip from '../components/ui/Chip';
import IconButton from '../components/ui/IconButton';
import ProductCard from '../components/ui/ProductCard';
import { Badge, StatusPill } from '../components/ui/Badge';

const VOICE_LANGS = [
  { code: 'en-IN', label: 'EN' },
  { code: 'ta-IN', label: 'TA' },
  { code: 'ml-IN', label: 'ML' },
];

const ORDER_STEPS = [
  { key: 'placed', label: 'Placed' },
  { key: 'packed', label: 'Packed' },
  { key: 'out_for_delivery', label: 'Out for delivery' },
  { key: 'delivered', label: 'Delivered' },
];

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function detectMissingHint(text) {
  const lower = (text || '').toLowerCase();
  if (lower.startsWith('how much ')) return 'Quantity needed';
  if (lower.includes('10-digit')) return 'Valid phone needed';
  if (lower.includes('delivery address')) return 'Address needed';
  if (lower.includes('cash on delivery or digital')) return 'Payment method needed';
  return null;
}

export default function ChatPage() {
  const { store } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessionId, setSessionId] = useState(
    () => localStorage.getItem('chatstore_session_id') || ''
  );
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState(() => searchParams.get('prefill') || '');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState('en-IN');
  const [failedText, setFailedText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);

  const SpeechRecognition =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    if (searchParams.get('prefill')) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const query = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : '';
    apiRequest(`/chat/history/${query}`)
      .then((data) => {
        if (data?.session_id) {
          setSessionId(data.session_id);
          localStorage.setItem('chatstore_session_id', data.session_id);
        }
        setMessages(data?.messages || []);
      })
      .catch(() => {
        setMessages([
          {
            id: 'welcome-fallback',
            sender: 'bot',
            text: store.welcome_message,
            metadata: {},
            created_at: new Date().toISOString(),
          },
        ]);
      });
  }, [sessionId, store.welcome_message]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [input]);

  const sendMessage = async (textToSend, isRetry = false) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || sending) return;
    setErrorMsg('');
    setFailedText('');
    if (!isRetry) {
      setInput('');
      setMessages((prev) => [
        ...prev,
        {
          id: `tmp-${Date.now()}`,
          sender: 'customer',
          text: clean,
          metadata: {},
          created_at: new Date().toISOString(),
        },
      ]);
    }
    setSending(true);
    try {
      const res = await apiRequest('/chat/message/', {
        method: 'POST',
        body: { session_id: sessionId, message: clean },
      });
      if (res.session_id && res.session_id !== sessionId) {
        setSessionId(res.session_id);
        localStorage.setItem('chatstore_session_id', res.session_id);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: res.reply,
          metadata: res.metadata || {},
          created_at: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setErrorMsg(err.message || 'Could not reach the store. Please try again.');
      setFailedText(clean);
    } finally {
      setSending(false);
    }
  };

  const handleRazorpayPay = async (orderCode) => {
    setErrorMsg('');
    try {
      const data = await apiRequest('/payments/create/', {
        method: 'POST',
        body: { order_code: orderCode },
      });
      if (data.mode === 'mock' || !window.Razorpay) {
        const verifyRes = await apiRequest('/payments/verify/', {
          method: 'POST',
          body: {
            order_code: orderCode,
            razorpay_order_id: data.razorpay_order_id,
            razorpay_payment_id: `pay_test_${Date.now()}`,
            razorpay_signature: 'test_signature',
          },
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `pay-${Date.now()}`,
            sender: 'bot',
            text: verifyRes.message || `Payment received! Order #${orderCode} confirmed.`,
            metadata: { type: 'order_confirmed', order_code: orderCode },
            created_at: new Date().toISOString(),
          },
        ]);
        return;
      }

      const options = {
        key: data.key_id,
        amount: data.amount_paise,
        currency: 'INR',
        name: store.store_name,
        description: `Order #${orderCode}`,
        order_id: data.razorpay_order_id,
        handler: async (response) => {
          const verifyRes = await apiRequest('/payments/verify/', {
            method: 'POST',
            body: {
              order_code: orderCode,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            },
          });
          setMessages((prev) => [
            ...prev,
            {
              id: `pay-${Date.now()}`,
              sender: 'bot',
              text: verifyRes.message,
              metadata: { type: 'order_confirmed', order_code: orderCode },
              created_at: new Date().toISOString(),
            },
          ]);
        },
      };
      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      setErrorMsg(err.message || 'Payment failed to start.');
    }
  };

  const handleToggleMic = () => {
    if (!SpeechRecognition) {
      setErrorMsg('Voice input is not supported in this browser.');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    setErrorMsg('');
    const rec = new SpeechRecognition();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (spoken) setInput(spoken);
    };
    recognitionRef.current = rec;
    rec.start();
  };

  const handleNewChat = () => {
    localStorage.removeItem('chatstore_session_id');
    setSessionId('');
    setMessages([]);
    setErrorMsg('');
    setFailedText('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const lastBotMeta = [...messages].reverse().find((m) => m.sender === 'bot')?.metadata || {};
  const quickReplies =
    lastBotMeta.type === 'order_confirmed'
      ? ['Where is my order?', "What's available?", 'Cancel my order']
      : ["What's available?", 'Where is my order?', 'Cash on Delivery', 'Digital Payment'];

  const isOnlyWelcome = messages.length <= 1;

  return (
    <div className="h-screen bg-bg md:py-6 md:px-4 flex flex-col items-center justify-center">
      <div className="w-full max-w-[720px] h-full md:h-[calc(100vh-3rem)] bg-surface md:border md:border-border md:rounded-[24px] md:shadow-[var(--shadow-popover)] flex flex-col overflow-hidden">
        {/* Header */}
        <header className="px-4 py-3 border-b border-border bg-surface flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/"
              aria-label="Back to store"
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[12px] text-ink hover:bg-bg"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Logo storeName={store.store_name} logoUrl={store.logo} size="sm" />
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  online
                </span>
              </div>
              <p className="text-xs text-muted truncate mt-0.5">
                Order by typing, we understand Tamil, Malayalam and English
              </p>
            </div>
          </div>

          <IconButton ariaLabel="Start new chat" onClick={handleNewChat} variant="surface">
            <RotateCcw className="w-4 h-4" />
          </IconButton>
        </header>

        {/* Messages */}
        <div
          className="flex-1 overflow-y-auto px-4 py-5 space-y-4 bg-bg/50"
          aria-live="polite"
        >
          {isOnlyWelcome && (
            <div className="bg-surface border border-border rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-muted">
                <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span>
                  Try an example: &quot;2kg rice and 1kg tomato in cash on delivery, address
                  KSR college 5121212121&quot;
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setInput(
                    '2kg rice and 1kg tomato in cash on delivery and address is KSR college 5121212121'
                  )
                }
                className="shrink-0"
              >
                Try it
              </Button>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isUser = msg.sender === 'customer';
            const meta = msg.metadata || {};
            const missingHint = !isUser ? detectMissingHint(msg.text) : null;

            return (
              <div
                key={msg.id || idx}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1.5`}
              >
                <div
                  className={`flex items-end gap-2 max-w-[88%] sm:max-w-[78%] ${
                    isUser ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  {!isUser && (
                    <div
                      className="w-7 h-7 rounded-full bg-primary-tint text-primary flex items-center justify-center shrink-0 mb-1"
                      aria-hidden="true"
                    >
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`rounded-[18px] px-4 py-3 text-sm sm:text-[15px] leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-primary text-white rounded-br-[4px]'
                        : 'bg-surface border border-border text-ink rounded-bl-[4px] shadow-[var(--shadow-card)]'
                    }`}
                  >
                    {missingHint && (
                      <div className="inline-flex items-center gap-1 bg-amber-tint text-[#9A6700] rounded-full px-2.5 py-0.5 text-xs font-semibold mb-2">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {missingHint}
                      </div>
                    )}

                    {meta.type === 'order_confirmed' ? (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-1.5 text-primary font-semibold text-xs uppercase tracking-wide">
                          <CheckCircle2 className="w-4 h-4" />
                          Order placed · #{meta.order_code}
                        </div>
                        <p className="text-ink">{msg.text}</p>
                        {meta.items && (
                          <div className="bg-bg border border-border rounded-[12px] p-3 text-xs space-y-1">
                            <div>
                              <span className="text-muted">Items:</span>{' '}
                              <span className="font-medium text-ink">{meta.items}</span>
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1">
                              <span>
                                <span className="text-muted">Total:</span>{' '}
                                <span className="font-semibold text-accent">
                                  {meta.currency} {meta.total}
                                </span>
                              </span>
                              <span>
                                <span className="text-muted">Payment:</span>{' '}
                                <span className="font-medium">{meta.payment_method}</span>
                              </span>
                            </div>
                            {meta.address && (
                              <div>
                                <span className="text-muted">Address:</span>{' '}
                                <span className="font-medium">{meta.address}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p>{msg.text}</p>
                    )}

                    {/* Digital Payment Card */}
                    {meta.type === 'payment_pending' && meta.order_code && (
                      <div className="mt-3 pt-3 border-t border-border flex items-center justify-between gap-3">
                        <div className="text-xs text-muted">
                          <div className="font-semibold text-ink">
                            Order #{meta.order_code}
                          </div>
                          <div>
                            {meta.currency} {meta.total} due
                          </div>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => handleRazorpayPay(meta.order_code)}
                        >
                          <CreditCard className="w-4 h-4" />
                          Pay now
                        </Button>
                      </div>
                    )}

                    {/* Order Status Stepper Card */}
                    {meta.type === 'order_status' && meta.order_code && (
                      <div className="mt-3 pt-3 border-t border-border space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-muted">
                            Order #{meta.order_code}
                          </span>
                          <StatusPill status={meta.status} />
                        </div>

                        {meta.status !== 'cancelled' && (
                          <div className="grid grid-cols-4 gap-1.5">
                            {ORDER_STEPS.map((step, sIdx) => {
                              const currentIdx = ORDER_STEPS.findIndex(
                                (s) => s.key === meta.status
                              );
                              const active = currentIdx >= sIdx;
                              return (
                                <div key={step.key} className="space-y-1">
                                  <div
                                    className={`h-1.5 rounded-full ${
                                      active ? 'bg-primary' : 'bg-border'
                                    }`}
                                  />
                                  <div
                                    className={`text-[10px] leading-tight ${
                                      active ? 'font-semibold text-primary' : 'text-muted'
                                    }`}
                                  >
                                    {step.label}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {meta.status === 'placed' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => sendMessage(`cancel order #${meta.order_code}`)}
                            className="text-danger hover:bg-danger-tint hover:text-danger px-2.5"
                          >
                            Cancel order
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Product List Horizontal Cards */}
                {meta.type === 'product_list' && Array.isArray(meta.products) && (
                  <div className="pl-9 w-full flex gap-2.5 overflow-x-auto pb-1">
                    {meta.products.map((prod, pIdx) => (
                      <ProductCard
                        key={prod.id}
                        product={prod}
                        currency={prod.currency || store.currency_symbol}
                        compact
                        index={pIdx}
                        onOrderInChat={(p) =>
                          sendMessage(`1 ${p.unit} ${p.name.toLowerCase()}`)
                        }
                      />
                    ))}
                  </div>
                )}

                {msg.created_at && (
                  <span
                    className={`text-[11px] text-muted ${isUser ? 'pr-1' : 'pl-9'}`}
                  >
                    {formatTime(msg.created_at)}
                  </span>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-primary-tint text-primary flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-surface border border-border rounded-[16px] px-4 py-3 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-muted animate-typing-dot" />
                <span
                  className="w-2 h-2 rounded-full bg-muted animate-typing-dot"
                  style={{ animationDelay: '0.15s' }}
                />
                <span
                  className="w-2 h-2 rounded-full bg-muted animate-typing-dot"
                  style={{ animationDelay: '0.3s' }}
                />
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Error with Retry */}
        {errorMsg && (
          <div
            role="alert"
            className="mx-4 mb-2 bg-danger-tint border border-danger/30 rounded-[12px] px-3.5 py-2 flex items-center justify-between gap-3 text-xs font-medium text-danger"
          >
            <span>{errorMsg}</span>
            {failedText && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => sendMessage(failedText, true)}
                className="min-h-[30px] px-3 text-xs"
              >
                Retry
              </Button>
            )}
          </div>
        )}

        {/* Quick-reply chips + Sticky Input */}
        <div className="border-t border-border bg-surface px-4 py-3 space-y-2.5 shrink-0">
          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {quickReplies.map((qr) => (
              <Chip
                key={qr}
                onClick={() => sendMessage(qr)}
                className="min-h-[32px] px-3 py-1 text-xs whitespace-nowrap"
              >
                {qr}
              </Chip>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-end gap-2"
          >
            <select
              aria-label="Voice language"
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value)}
              className="min-h-[44px] bg-bg border border-border rounded-[12px] px-2.5 text-xs font-semibold text-ink shrink-0"
            >
              {VOICE_LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>

            <IconButton
              ariaLabel={listening ? 'Stop voice input' : 'Start voice input'}
              variant="surface"
              onClick={handleToggleMic}
              className={
                listening
                  ? 'border-danger bg-danger-tint text-danger ring-2 ring-danger/40 animate-pulse'
                  : ''
              }
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </IconButton>

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your order (e.g. 2kg rice and 1kg tomato)..."
              aria-label="Chat message"
              className="flex-1 min-h-[44px] max-h-[112px] resize-none bg-bg border border-border rounded-[14px] px-3.5 py-2.5 text-sm sm:text-base text-ink placeholder:text-muted/70"
            />

            <Button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="min-w-[44px] px-4 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
