import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { X, CheckCircle2, AlertCircle, ShoppingBag, Receipt, HandCoins, Wallet } from 'lucide-react';
import { TYPE_META, money } from '../lib/format.js';
import { useT } from '../i18n.js';

// ---------- Toasts ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((msg, kind = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed top-3 inset-x-0 z-[70] flex flex-col items-center gap-2 pointer-events-none px-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`sheet-in pointer-events-auto flex items-center gap-2 rounded-2xl px-4 py-3 shadow-lg text-base font-medium ${t.kind === 'err' ? 'bg-rose-600 text-white' : 'bg-green-700 text-white'}`}>
            {t.kind === 'err' ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />} {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Sheet / modal ----------
export function Sheet({ open, onClose, title, children, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className={`sheet-in relative w-full ${wide ? 'sm:max-w-xl' : 'sm:max-w-md'} max-h-[92vh] overflow-y-auto bg-paper rounded-t-3xl sm:rounded-3xl shadow-2xl`}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-paper/95 backdrop-blur px-5 pt-4 pb-3 border-b border-stone-200/70">
          <h2 className="text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-full p-2 hover:bg-stone-100" aria-label="Close"><X size={24} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export const TYPE_ICON = { sale: ShoppingBag, expense: Receipt, credit: HandCoins, payment: Wallet };

export function TypeIcon({ type, size = 20 }) {
  const Icon = TYPE_ICON[type];
  const m = TYPE_META[type];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-2xl ${m.bg} ${m.color} w-11 h-11`}>
      <Icon size={size} />
    </span>
  );
}

export function TypeBadge({ type }) {
  const { t } = useT();
  const m = TYPE_META[type];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${m.bg} ${m.color} ${m.ring}`}>{t(`type_${type}_s`)}</span>;
}

export function Amount({ type, value, className = '' }) {
  const m = TYPE_META[type];
  return <span className={`num font-bold ${m.color} ${className}`}>{m.sign}{money(value)}</span>;
}

export function Card({ className = '', children, ...rest }) {
  return <div className={`rounded-3xl bg-paper ring-1 ring-stone-200/80 shadow-[0_1px_2px_rgba(0,0,0,.04)] ${className}`} {...rest}>{children}</div>;
}

export function Button({ variant = 'primary', className = '', children, ...rest }) {
  const v = {
    primary: 'bg-green-700 text-white hover:bg-green-800 active:bg-green-900 disabled:bg-green-700/50',
    soft: 'bg-green-50 text-green-800 ring-1 ring-green-200 hover:bg-green-100',
    ghost: 'text-stone-700 hover:bg-stone-100',
    danger: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100',
  }[variant];
  return (
    <button className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 min-h-12 text-base font-semibold transition-colors disabled:cursor-not-allowed ${v} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Field({ label, error, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-stone-600">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-sm font-medium text-rose-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-stone-500">{hint}</span> : null}
    </label>
  );
}

export const inputCls = (err) =>
  `w-full rounded-2xl bg-white px-4 min-h-12 text-lg ring-1 outline-none focus:ring-2 ${err ? 'ring-rose-400 focus:ring-rose-500' : 'ring-stone-300 focus:ring-green-600'}`;

export function Empty({ icon: Icon, text, action }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center text-stone-500">
      {Icon && <Icon size={40} className="text-stone-300" />}
      <p className="text-base">{text}</p>
      {action}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-2xl bg-stone-200/70 ${className}`} />;
}
