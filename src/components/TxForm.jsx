import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useT } from '../i18n.js';
import { api } from '../lib/api.js';
import { todayStr, TYPE_META } from '../lib/format.js';
import { Field, inputCls, TYPE_ICON } from './ui.jsx';

const TYPES = ['sale', 'expense', 'credit', 'payment'];

/** Client-side validation mirroring the server rules. Returns { field: errorCode }. */
export function validateTx(tx) {
  const e = {};
  if (!TYPES.includes(tx.type)) e.type = 'invalid_type';
  const a = Number(tx.amount);
  if (!tx.amount || !Number.isFinite(a) || a <= 0) e.amount = 'amount_positive';
  else if (a > 10_000_000) e.amount = 'amount_too_large';
  if ((tx.type === 'credit' || tx.type === 'payment') && !String(tx.customerName || '').trim()) e.customer = 'customer_required';
  if (!tx.date) e.date = 'invalid_date';
  else if (tx.date > todayStr()) e.date = 'future_date';
  return e;
}

let customerCache = null;
export function useCustomerNames(refreshKey) {
  const [names, setNames] = useState(customerCache || []);
  useEffect(() => {
    api.customers().then((c) => { customerCache = c; setNames(c); }).catch(() => {});
  }, [refreshKey]);
  return names;
}

export default function TxForm({ value, onChange, errors = {}, idPrefix = 'tx', compact }) {
  const { t } = useT();
  const customers = useCustomerNames();
  const set = (k, v) => onChange({ ...value, [k]: v });
  const needsCustomer = value.type === 'credit' || value.type === 'payment';
  const isNew = needsCustomer && value.customerName?.trim() &&
    !customers.some((c) => c.name.toLowerCase() === value.customerName.trim().toLowerCase());
  const err = (k) => (errors[k] ? t(`err_${errors[k]}`) : null);

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label={t('type')} className="grid grid-cols-2 gap-2">
        {TYPES.map((ty) => {
          const Icon = TYPE_ICON[ty];
          const m = TYPE_META[ty];
          const on = value.type === ty;
          return (
            <button
              key={ty} type="button" role="radio" aria-checked={on}
              onClick={() => set('type', ty)}
              className={`flex items-center gap-2 rounded-2xl px-3 ${compact ? 'min-h-11 text-sm' : 'min-h-13 text-base'} font-semibold ring-1 transition ${on ? `${m.bg} ${m.color} ring-2 ${m.ring.replace('200', '500')}` : 'bg-white ring-stone-200 text-stone-600 hover:bg-stone-50'}`}
            >
              <Icon size={20} /> {t(`type_${ty}`)}
            </button>
          );
        })}
      </div>

      <Field label={t('amount')} error={err('amount')}>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-stone-400">₹</span>
          <input
            id={`${idPrefix}-amount`} inputMode="decimal" type="number" min="0" step="0.01"
            className={`${inputCls(errors.amount)} pl-9 text-2xl font-bold num`}
            value={value.amount ?? ''} onChange={(e) => set('amount', e.target.value)} placeholder="0"
          />
        </div>
      </Field>

      {needsCustomer && (
        <Field label={t('customer')} error={err('customer')}>
          <input
            list={`${idPrefix}-customers`} className={inputCls(errors.customer)}
            value={value.customerName ?? ''} onChange={(e) => onChange({ ...value, customerName: e.target.value, customerId: null })}
            placeholder="Ramesh Kumar" autoComplete="off"
          />
          <datalist id={`${idPrefix}-customers`}>
            {customers.map((c) => <option key={c.id} value={c.name} />)}
          </datalist>
          {isNew && !errors.customer && (
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <UserPlus size={14} /> {t('new_customer')}
            </span>
          )}
        </Field>
      )}

      <Field label={t('description')}>
        <input className={inputCls(false)} value={value.description ?? ''} maxLength={200}
          onChange={(e) => set('description', e.target.value)} placeholder="Chawal 5 kg" />
      </Field>

      <Field label={t('date')} error={err('date')}>
        <input type="date" max={todayStr()} className={inputCls(errors.date)} value={value.date ?? ''} onChange={(e) => set('date', e.target.value)} />
      </Field>
    </div>
  );
}
