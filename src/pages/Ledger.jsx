import { useEffect, useMemo, useState } from 'react';
import { Search, UserPlus, Users, ChevronRight, Loader2 } from 'lucide-react';
import { useT } from '../i18n.js';
import { api, ApiError } from '../lib/api.js';
import { money, initials, prettyDate } from '../lib/format.js';
import { Card, Empty, Skeleton, Sheet, Button, Field, inputCls, useToast } from '../components/ui.jsx';
import { useApp, go } from '../App.jsx';

export default function Ledger() {
  const { t, lang } = useT();
  const { version, refresh } = useApp();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('due');
  const [rows, setRows] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => api.customers(q).then(setRows).catch(() => setRows([])), 150);
    return () => clearTimeout(id);
  }, [q, version]);

  const list = useMemo(() => (rows || []).filter((c) =>
    filter === 'all' ? true : filter === 'due' ? c.balance > 0.001 : c.balance <= 0.001), [rows, filter]);
  const total = (rows || []).reduce((s, c) => s + Math.max(0, c.balance), 0);

  return (
    <div className="space-y-4">
      <Card className="flex items-center justify-between bg-amber-50 p-5 ring-amber-200">
        <div>
          <p className="text-sm font-semibold text-amber-800">{t('udhaar_out')}</p>
          <p className="num text-3xl font-extrabold text-amber-700">{money(total)}</p>
          <p className="text-sm text-amber-800/80">{(rows || []).filter((c) => c.balance > 0).length} {t('customers')}</p>
        </div>
        <Button variant="primary" onClick={() => setAdding(true)}><UserPlus size={20} /> {t('add_customer')}</Button>
      </Card>

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={20} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search_customers')} className={`${inputCls(false)} pl-11`} aria-label={t('search_customers')} />
      </div>

      <div className="flex gap-2" role="tablist">
        {[['due', t('due')], ['settled', t('settled')], ['all', t('all')]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ${filter === k ? 'bg-green-700 text-white ring-green-700' : 'bg-white text-stone-700 ring-stone-200'}`}>{l}</button>
        ))}
      </div>

      <Card>
        {!rows ? <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div> :
          list.length === 0 ? <Empty icon={Users} text={t('no_customers')} /> : (
            <ul className="divide-y divide-stone-100">
              {list.map((c) => (
                <li key={c.id}>
                  <a href={`#/udhaar/${c.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-stone-50">
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-base font-bold ${c.balance > 0 ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}>{initials(c.name)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-lg font-semibold">{c.name}</p>
                      <p className="truncate text-sm text-stone-500">
                        {c.phone || '—'} {c.last_date && <>· {t('last_entry')}: {prettyDate(c.last_date, lang)}</>}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`num text-lg font-bold ${c.balance > 0 ? 'text-amber-700' : c.balance < 0 ? 'text-sky-700' : 'text-green-700'}`}>{money(Math.abs(c.balance))}</p>
                      <p className="text-xs text-stone-500">{c.balance > 0 ? t('due') : c.balance < 0 ? t('advance') : t('settled')}</p>
                    </div>
                    <ChevronRight size={18} className="text-stone-400" />
                  </a>
                </li>
              ))}
            </ul>
          )}
      </Card>

      <CustomerSheet open={adding} onClose={() => setAdding(false)} onSaved={(c) => { refresh(); go(`/udhaar/${c.id}`); }} />
    </div>
  );
}

export function CustomerSheet({ open, onClose, onSaved, customer }) {
  const { t } = useT();
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setName(customer?.name || ''); setPhone(customer?.phone || ''); setErrors({}); } }, [open, customer]);

  async function submit(e) {
    e.preventDefault();
    const errs = {};
    if (name.trim().length < 2) errs.name = 'name_required';
    const p = phone.replace(/[^\d+]/g, '');
    if (p && !/^(\+91)?[6-9]\d{9}$/.test(p)) errs.phone = 'invalid_phone';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const c = customer ? await api.updateCustomer(customer.id, { name: name.trim(), phone: p }) : await api.createCustomer({ name: name.trim(), phone: p });
      toast(t('saved')); onSaved?.(c); onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields); else toast(t('err_generic'), 'err');
    } finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={onClose} title={customer ? t('edit') : t('add_customer')}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label={t('name')} error={errors.name && t(`err_${errors.name}`)}>
          <input autoFocus className={inputCls(errors.name)} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ramesh Kumar" />
        </Field>
        <Field label={t('phone')} error={errors.phone && t(`err_${errors.phone}`)}>
          <input inputMode="tel" className={inputCls(errors.phone)} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={14} placeholder="98765 43210" />
        </Field>
        <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />} {t('save')}</Button>
      </form>
    </Sheet>
  );
}
