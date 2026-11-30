import { useEffect, useMemo, useState } from 'react';
import { Search, Inbox, X } from 'lucide-react';
import { useT } from '../i18n.js';
import { api } from '../lib/api.js';
import { money, prettyDate, todayStr, TYPE_META } from '../lib/format.js';
import { Card, Empty, Skeleton, inputCls } from '../components/ui.jsx';
import { TxRow } from '../components/TxRow.jsx';
import { useApp } from '../App.jsx';

const TYPES = ['sale', 'expense', 'credit', 'payment'];

export default function History() {
  const { t, lang } = useT();
  const { version, openEdit } = useApp();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState(null);

  useEffect(() => {
    const id = setTimeout(() => api.transactions({ q, type, from, to }).then(setRows).catch(() => setRows([])), 150);
    return () => clearTimeout(id);
  }, [q, type, from, to, version]);

  const groups = useMemo(() => {
    const g = new Map();
    for (const r of rows || []) { if (!g.has(r.date)) g.set(r.date, []); g.get(r.date).push(r); }
    return [...g.entries()];
  }, [rows]);
  const sums = useMemo(() => {
    const s = { sale: 0, expense: 0, credit: 0, payment: 0 };
    for (const r of rows || []) s[r.type] += r.amount;
    return s;
  }, [rows]);
  const filtered = q || type || from || to;

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={20} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search_tx')} className={`${inputCls(false)} pl-11`} aria-label={t('search_tx')} />
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist">
        {['', ...TYPES].map((k) => (
          <button key={k || 'all'} role="tab" aria-selected={type === k} onClick={() => setType(k)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ring-1 ${type === k ? 'bg-green-700 text-white ring-green-700' : 'bg-white text-stone-700 ring-stone-200'}`}>
            {k ? t(`type_${k}_s`) : t('all')}
          </button>
        ))}
      </div>

      <div className="flex items-end gap-2">
        <label className="flex-1 text-sm font-semibold text-stone-600">{t('from')}
          <input type="date" max={todayStr()} value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputCls(false)} mt-1 text-base`} />
        </label>
        <label className="flex-1 text-sm font-semibold text-stone-600">{t('to')}
          <input type="date" max={todayStr()} value={to} onChange={(e) => setTo(e.target.value)} className={`${inputCls(false)} mt-1 text-base`} />
        </label>
        {filtered && (
          <button onClick={() => { setQ(''); setType(''); setFrom(''); setTo(''); }} className="inline-flex min-h-12 items-center gap-1 rounded-2xl px-3 text-sm font-semibold text-stone-600 hover:bg-stone-100">
            <X size={16} /> {t('clear')}
          </button>
        )}
      </div>

      {rows && rows.length > 0 && (
        <div className="grid grid-cols-4 gap-2 text-center">
          {TYPES.map((k) => (
            <div key={k} className={`rounded-2xl px-1 py-2 ${TYPE_META[k].bg}`}>
              <p className="text-[11px] font-semibold text-stone-600">{t(`type_${k}_s`)}</p>
              <p className={`num text-sm font-bold ${TYPE_META[k].color}`}>{money(sums[k])}</p>
            </div>
          ))}
        </div>
      )}

      {!rows ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div> :
        rows.length === 0 ? <Card><Empty icon={Inbox} text={t('no_tx')} /></Card> :
          groups.map(([date, list]) => (
            <section key={date}>
              <h2 className="mb-1.5 px-1 text-sm font-bold text-stone-500">{prettyDate(date, lang)} · {new Date(date + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long' })}</h2>
              <Card className="divide-y divide-stone-100 overflow-hidden">
                {list.map((tx) => <TxRow key={tx.id} tx={tx} onClick={() => openEdit(tx)} />)}
              </Card>
            </section>
          ))}
    </div>
  );
}
